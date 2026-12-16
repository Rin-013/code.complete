import { confirmCorrection } from './preview';
import { signatures } from './imports';
import * as vscode from 'vscode';
import { Config, endpoint, keyName, review, ReviewError } from './providers';
import { applyWithApproval, validate } from './suggestions';
import { canSchedule, delayUntilReview, maxLength, reviewRange } from './policy';

import { Findings, Snapshot } from './sidebar';
import { Preferences, Style } from './memory';
import { registerCompletion } from './completion';
type Document = vscode.TextDocument;
const settings = () => vscode.workspace.getConfiguration('codeComplete');
const active = () => vscode.window.activeTextEditor?.document;
const supported = (doc: Document) =>
  ['file', 'untitled'].includes(doc.uri.scheme) && vscode.workspace.isTrusted;

function configuration(automatic: boolean): Config {
  const c = settings();
  return {
    base: c.get('endpoint', ''),
    model: c.get('model', ''),
    provider: c.get('provider', 'ollama'),
    remote: !automatic && c.get('allowRemote', false),
  };
}

async function importContext(doc: Document, code: string, config: Config, signal: AbortSignal, first = 0) {
  if (!settings().get('includeSignatures', false) || code.length > maxLength) return [];
  try {
    endpoint(config.base, false, config.provider);
  } catch {
    return [];
  }
  return signatures(code, doc.languageId, signal, async (offset) => {
    const help = await vscode.commands.executeCommand<vscode.SignatureHelp>(
      'vscode.executeSignatureHelpProvider',
      doc.uri,
      doc.positionAt(doc.offsetAt(new vscode.Position(first, 0)) + offset),
    );
    return help?.signatures[help.activeSignature ?? 0]?.label;
  });
}

export function activate(context: vscode.ExtensionContext) {
  const diagnostics = vscode.languages.createDiagnosticCollection('Code.Complete');
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 10);
  const snapshots = new Map<Document, Snapshot>();
  const messages = new Map<Document, string>();
  const memoryEnabled = () => settings().get<boolean>('memory', false);
  const preferences = new Preferences(context.workspaceState, memoryEnabled);
  const stopCompletion = registerCompletion(context, () => configuration(true));
  const findings = new Findings(() => {
    const doc = active();
    const snap = doc && snapshots.get(doc);
    return doc && snap?.version === doc.version ? snap : undefined;
  });
  const tree = vscode.window.createTreeView('codeComplete.findings', { treeDataProvider: findings });
  let nextId = 0;
  let pending: { doc: Document; controller: AbortController; automatic: boolean } | undefined;
  let queued: { doc: Document; timer: NodeJS.Timeout } | undefined;
  let lastAuto = -Infinity;

  function refresh() {
    const doc = active();
    findings.refresh();
    tree.message =
      !doc || !supported(doc)
        ? 'Open a file in a trusted window.'
        : pending?.doc === doc
          ? 'Reviewing…'
          : queued?.doc === doc
            ? 'Waiting for edits to pause…'
            : (messages.get(doc) ?? 'Review the active file to see suggestions.');
    if (!doc || !supported(doc)) return status.hide();
    const busy = pending?.doc === doc;
    const label = busy
      ? '$(sync~spin) Reviewing'
      : queued?.doc === doc
        ? '$(clock) Waiting'
        : (messages.get(doc) ?? '$(checklist) Review');
    status.text = 'Code.Complete: ' + label;
    status.command = busy || queued?.doc === doc ? 'codeComplete.cancel' : 'codeComplete.review';
    status.tooltip = status.command === 'codeComplete.cancel' ? 'Cancel review' : 'Review active document';
    status.show();
  }

  function cancel(doc?: Document) {
    if (queued && (!doc || queued.doc === doc)) {
      clearTimeout(queued.timer);
      queued = undefined;
    }
    if (pending && (!doc || pending.doc === doc)) {
      pending.controller.abort();
      pending = undefined;
    }
    refresh();
  }

  function invalidate(doc: Document) {
    snapshots.delete(doc);
    diagnostics.delete(doc.uri);
    messages.delete(doc);
    cancel(doc);
  }

  function eligible(doc: Document) {
    if (
      !supported(doc) ||
      doc !== active() ||
      doc.isClosed ||
      !settings().get('autoReview', false) ||
      !canSchedule(doc.uri.scheme, doc.uri.path)
    )
      return false;
    const config = configuration(true);
    try {
      endpoint(config.base, false, config.provider);
    } catch {
      return false;
    }
    return !!config.model.trim();
  }

  function schedule(doc: Document, line: number) {
    if (!eligible(doc) || (pending && !pending.automatic)) return;
    cancel();
    const delay = delayUntilReview(settings().get('delayMs', 1500), lastAuto, Date.now());
    queued = {
      doc,
      timer: setTimeout(() => {
        queued = undefined;
        refresh();
        if (eligible(doc)) void run(doc, line);
      }, delay),
    };
    refresh();
  }

  async function run(doc: Document, line?: number) {
    const automatic = line !== undefined;
    if (!supported(doc)) return;
    stopCompletion();
    cancel();
    invalidate(doc);
    const version = doc.version;
    const controller = new AbortController();
    pending = { doc, controller, automatic };
    refresh();
    const timer = setTimeout(() => {
      if (pending?.controller !== controller) return;
      messages.set(doc, 'Timed out');
      cancel(doc);
      if (!automatic) void vscode.window.showWarningMessage('Code.Complete timed out after 60 seconds.');
    }, 60000);
    try {
      const { first, last } = reviewRange(doc.lineCount, line);
      const partial = first > 0 || last < doc.lineCount - 1;
      const range = new vscode.Range(doc.lineAt(first).range.start, doc.lineAt(last).range.end);
      if (doc.offsetAt(range.end) - doc.offsetAt(range.start) > maxLength)
        throw new ReviewError('Review exceeds the 20,000 UTF-16 unit limit.');
      const code = doc.getText(range);
      if (!code.trim()) {
        messages.set(doc, 'Empty document');
        return;
      }
      const config = configuration(automatic);
      if (config.provider === 'openai') config.key = await context.secrets.get(keyName(config));
      if (controller.signal.aborted) return;
      const imports = await importContext(doc, code, config, controller.signal, first);
      if (controller.signal.aborted || doc.isClosed || doc.version !== version) return;
      if (automatic) lastAuto = Date.now();
      const raw = await review(
        config,
        code,
        doc.languageId,
        controller.signal,
        imports,
        preferences.instruction(doc.languageId),
      );
      if (controller.signal.aborted || doc.isClosed || doc.version !== version) return;
      const suggestions = validate(raw, code.split(/\r\n|\n|\r/)).map((s) => ({
        ...s,
        line: s.line + first,
      }));
      if (raw.length && !suggestions.length)
        throw new ReviewError('No proposed fixes matched this document. Try another model.');
      snapshots.set(doc, { id: ++nextId, version, suggestions });
      messages.set(
        doc,
        (partial ? 'Lines ' + (first + 1) + '–' + (last + 1) + ' · ' : '') +
          (suggestions.length
            ? suggestions.length + ' suggestion' + (suggestions.length === 1 ? '' : 's')
            : 'No issues reported'),
      );
      diagnostics.set(
        doc.uri,
        suggestions.map((s) => {
          const d = new vscode.Diagnostic(
            doc.lineAt(s.line).range,
            s.explanation,
            vscode.DiagnosticSeverity.Warning,
          );
          d.source = 'Code.Complete';
          return d;
        }),
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      messages.set(doc, 'Review failed');
      if (!automatic) {
        const reason =
          error instanceof ReviewError
            ? error.message
            : 'Could not reach the provider. Check that the server is running.';
        void vscode.window.showWarningMessage('Code.Complete: ' + reason);
      }
    } finally {
      clearTimeout(timer);
      if (pending?.controller === controller) pending = undefined;
      refresh();
    }
  }

  context.subscriptions.push(
    { dispose: () => cancel() },
    diagnostics,
    status,
    tree,
    findings,
    vscode.commands.registerCommand('codeComplete.preferences', async () => {
      const language = active()?.languageId;
      if (!language) return;
      if (!memoryEnabled())
        return vscode.window.showInformationMessage(
          'Enable Code.Complete › Memory to save preferences for this workspace.',
        );
      const p = preferences.read(language);
      const choices: { label: string; style: Style }[] = [
        { label: 'Standard', style: 'standard' },
        { label: 'Concise explanations', style: 'concise' },
        { label: 'Teach with examples', style: 'teaching' },
        { label: 'Smallest correct edits', style: 'minimal' },
      ];
      const choice = await vscode.window.showQuickPick(choices, {
        title: language + ' · ' + p.style + ' · ' + p.accepted + ' accepted · ' + p.dismissed + ' dismissed',
        placeHolder: preferences.instruction(language) || 'Choose a review preference for this language',
      });
      if (choice) await preferences.choose(language, choice.style);
    }),
    vscode.commands.registerCommand('codeComplete.resetMemory', async () => {
      if (
        (await vscode.window.showWarningMessage(
          'Clear all Code.Complete preferences and feedback in this workspace?',
          { modal: true },
          'Clear',
        )) === 'Clear'
      )
        await preferences.reset();
    }),
    vscode.commands.registerCommand(
      'codeComplete.dismiss',
      async (source: number | vscode.TreeItem, line?: number) => {
        const doc = active();
        if (!doc) return;
        const snapshot = snapshots.get(doc);
        const [id, target] = typeof source === 'number' ? [source, line] : (source?.command?.arguments ?? []);
        if (
          !snapshot ||
          snapshot.id !== id ||
          snapshot.version !== doc.version ||
          !snapshot.suggestions.some((s) => s.line === target)
        )
          return;
        const suggestions = snapshot.suggestions.filter((s) => s.line !== target);
        snapshots.set(doc, { ...snapshot, suggestions });
        diagnostics.set(
          doc.uri,
          (diagnostics.get(doc.uri) ?? []).filter((d) => d.range.start.line !== target),
        );
        messages.set(
          doc,
          suggestions.length ? suggestions.length + ' remaining' : 'All suggestions dismissed',
        );
        refresh();
        await preferences.record(doc.languageId, 'dismissed');
      },
    ),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (!contentChanges.length) return;
      invalidate(document);
      schedule(document, contentChanges[0].range.start.line);
    }),
    vscode.workspace.onDidCloseTextDocument(invalidate),
    vscode.window.onDidChangeActiveTextEditor(() => {
      if (queued || pending?.automatic) cancel();
      refresh();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('codeComplete')) return;
      messages.clear();
      snapshots.clear();
      diagnostics.clear();
      cancel();
    }),
    vscode.commands.registerCommand('codeComplete.cancel', () => {
      stopCompletion();
      cancel();
    }),
    vscode.commands.registerCommand('codeComplete.clear', () => {
      const doc = active();
      if (doc) invalidate(doc);
    }),
    vscode.commands.registerCommand('codeComplete.inspect', async () => {
      const doc = active();
      if (!doc || !supported(doc)) return;
      const c = configuration(false);
      let destination = 'Invalid or blocked endpoint';
      try {
        destination = endpoint(c.base, c.remote, c.provider).origin;
      } catch {}
      const version = doc.version;
      const length = doc.offsetAt(doc.lineAt(doc.lineCount - 1).range.end);
      const imports =
        length > maxLength ? [] : await importContext(doc, doc.getText(), c, new AbortController().signal);
      if (doc !== active() || version !== doc.version) return;
      return vscode.window.showInformationMessage('Code.Complete review context', {
        modal: true,
        detail: [
          'Entire active buffer including unsaved text and comments, plus language (' + doc.languageId + ').',
          length + ' / ' + maxLength + ' UTF-16 units' + (length > maxLength ? ' — too large' : ''),
          'No file paths or other file bodies added.',
          imports.length
            ? 'Local signature preview (resolved again at review):\n' + imports.join('\n')
            : 'No imported signatures available or enabled.',
          'Destination: ' + destination,
          'Model: ' + (c.model || 'not set'),
          'Automatic review: ' +
            (eligible(doc) ? 'up to 40 lines on either side of an edit' : 'off or unavailable'),
          'Review preference: ' + (preferences.instruction(doc.languageId) || 'default'),
          'Check the buffer for secrets before reviewing.',
        ].join('\n'),
      });
    }),
    vscode.commands.registerCommand('codeComplete.setKey', async () => {
      const config = configuration(false);
      let name: string;
      try {
        name = keyName(config);
      } catch {
        return vscode.window.showWarningMessage('Configure a permitted endpoint before setting its key.');
      }
      const key = await vscode.window.showInputBox({
        password: true,
        prompt:
          'OpenAI-compatible key for ' +
          endpoint(config.base, config.remote, 'openai').href +
          ' (empty to remove)',
        ignoreFocusOut: true,
      });
      if (key === undefined) return;
      if (key) await context.secrets.store(name, key);
      else await context.secrets.delete(name);
      await context.secrets.delete('providerKey');
    }),
    vscode.commands.registerCommand('codeComplete.review', () => {
      const doc = active();
      if (doc && supported(doc)) return run(doc);
      return vscode.window.showWarningMessage('Open a file or untitled document in a trusted window.');
    }),
    vscode.languages.registerCodeActionsProvider(
      [{ scheme: 'file' }, { scheme: 'untitled' }],
      {
        provideCodeActions(doc, range) {
          const snapshot = snapshots.get(doc);
          if (!snapshot || snapshot.version !== doc.version) return [];
          return snapshot.suggestions
            .filter((s) => s.line >= range.start.line && s.line <= range.end.line)
            .flatMap((s) => {
              const action = new vscode.CodeAction(
                'Code.Complete: Preview correction',
                vscode.CodeActionKind.QuickFix,
              );
              action.command = {
                command: 'codeComplete.apply',
                title: 'Review correction',
                arguments: [snapshot.id, s.line],
              };
              const dismiss = new vscode.CodeAction(
                'Code.Complete: Dismiss suggestion',
                vscode.CodeActionKind.QuickFix,
              );
              dismiss.command = {
                command: 'codeComplete.dismiss',
                title: 'Dismiss suggestion',
                arguments: [snapshot.id, s.line],
              };
              return [action, dismiss];
            });
        },
      },
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
    ),
    vscode.commands.registerCommand('codeComplete.apply', async (id: number, line: number) => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const doc = editor.document,
        snapshot = snapshots.get(doc);
      if (!snapshot || snapshot.id !== id) return;
      const s = snapshot.suggestions.find((item) => item.line === line);
      if (!s) return;
      const current = () =>
        vscode.window.activeTextEditor === editor &&
        snapshots.get(doc) === snapshot &&
        doc.version === snapshot.version &&
        doc.lineAt(line).text === s.original;
      const applied = await applyWithApproval(
        current,
        () => confirmCorrection(s),
        () => editor.edit((edit) => edit.replace(doc.lineAt(line).range, s.replacement)),
      );
      if (applied) await preferences.record(doc.languageId, 'accepted');
      if (applied === false) {
        void vscode.window.showWarningMessage('Correction could not be applied. Review the file again.');
      }
    }),
  );
  refresh();
}
