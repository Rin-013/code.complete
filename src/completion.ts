import * as vscode from 'vscode';
import { complete, Config, keyName, ReviewError } from './providers';
import { canSchedule } from './policy';

// Only serve a result requested by the user, and only to its original cursor.
export function registerCompletion(context: vscode.ExtensionContext, config: () => Config) {
  let pending: AbortController | undefined;
  let result:
    { doc: vscode.TextDocument; version: number; position: vscode.Position; text: string } | undefined;
  function cancel() {
    pending?.abort();
    pending = undefined;
    result = undefined;
  }
  context.subscriptions.push(
    { dispose: cancel },
    vscode.window.onDidChangeActiveTextEditor(cancel),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (e.textEditor === vscode.window.activeTextEditor) cancel();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('codeComplete')) cancel();
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.contentChanges.length && e.document === vscode.window.activeTextEditor?.document) cancel();
    }),
    vscode.languages.registerInlineCompletionItemProvider(
      { scheme: 'file' },
      {
        provideInlineCompletionItems(doc, pos) {
          if (
            !result ||
            result.doc !== doc ||
            doc.version !== result.version ||
            !result.position.isEqual(pos)
          )
            return [];
          return [new vscode.InlineCompletionItem(result.text, new vscode.Range(pos, pos))];
        },
      },
    ),
    vscode.commands.registerCommand('codeComplete.complete', async () => {
      cancel();
      const editor = vscode.window.activeTextEditor;
      if (!editor || !vscode.workspace.isTrusted) return;
      if (!vscode.workspace.getConfiguration('codeComplete').get('completion', false))
        return vscode.window.showInformationMessage(
          'Enable Code.Complete › Completion to request local suggestions.',
        );
      const doc = editor.document,
        position = editor.selection.active,
        version = doc.version;
      if (
        !canSchedule(doc.uri.scheme, doc.uri.path) ||
        editor.selections.length !== 1 ||
        !editor.selection.isEmpty ||
        !doc.lineAt(position.line).range.end.isEqual(position)
      )
        return vscode.window.showInformationMessage(
          'Place one cursor at the end of a line in a supported saved file.',
        );
      const start = Math.max(
        doc.offsetAt(new vscode.Position(Math.max(0, position.line - 19), 0)),
        doc.offsetAt(position) - 2000,
      );
      const source = doc.getText(new vscode.Range(doc.positionAt(start), position));
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const c = config();
        if (c.provider === 'openai') c.key = await context.secrets.get(keyName(c));
        if (controller.signal.aborted) return;
        const text = await complete(c, doc.languageId, source, controller.signal);
        if (
          controller.signal.aborted ||
          doc.version !== version ||
          doc.isClosed ||
          editor !== vscode.window.activeTextEditor ||
          !editor.selection.active.isEqual(position)
        )
          return;
        if (!text) {
          vscode.window.setStatusBarMessage('Code.Complete: No completion available', 3000);
          return;
        }
        result = { doc, position, version, text };
        await vscode.commands.executeCommand('editor.action.inlineSuggest.trigger');
      } catch (error) {
        if (pending === controller)
          void vscode.window.showWarningMessage(
            error instanceof ReviewError ? error.message : 'Local completion failed or timed out.',
          );
      } finally {
        clearTimeout(timeout);
        if (pending === controller) pending = undefined;
      }
    }),
  );
  return cancel;
}
