// Run in an isolated, empty VS Code profile via scripts/smoke.cjs.
import preview = require('../src/preview');
import * as vscode from 'vscode';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { join } from 'node:path';

async function until(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await wait(50);
  }
  assert.fail('Timed out waiting for editor event');
}

export async function run() {
  const folder = process.env.CC_SMOKE_FOLDER;
  assert.ok(folder && vscode.workspace.isTrusted);
  const issue = { line: 0, original: 'x = 1', replacement: 'x = 2', explanation: 'Test correction' };
  const requests: string[] = [];
  const contexts: (string[] | undefined)[] = [];
  let delay = 0;
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(JSON.parse(body).messages[1].content);
    if ('source' in payload) {
      res.end(JSON.stringify({ message: { content: JSON.stringify({ suffix: '42' }) } }));
      return;
    }
    requests.push(Object.values(payload.lines).join('\n'));
    contexts.push(payload.signatures);
    await wait(delay);
    res.end(JSON.stringify({ message: { content: JSON.stringify([issue]) } }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const config = vscode.workspace.getConfiguration('codeComplete');
    await config.update('endpoint', 'http://127.0.0.1:' + (server.address() as AddressInfo).port, true);
    await config.update('model', 'fixture', true);
    const execute = vscode.commands.executeCommand;
    const doc = await vscode.workspace.openTextDocument({ content: 'x = 1', language: 'python' });
    const editor = await vscode.window.showTextDocument(doc);
    const count = () =>
      vscode.languages.getDiagnostics(doc.uri).filter((d) => d.source === 'Code.Complete').length;
    await execute('codeComplete.review');
    await until(() => count() === 1);
    const fixes = await execute<vscode.CodeAction[]>(
      'vscode.executeCodeActionProvider',
      doc.uri,
      doc.lineAt(0).range,
    );
    const command = fixes.find((a) => a.command?.command === 'codeComplete.apply')?.command;
    assert.ok(command);
    assert.equal(doc.getText(), 'x = 1');
    await execute('codeComplete.clear');
    await execute(command.command, ...command.arguments!);
    await until(() => count() === 0);
    assert.equal(doc.getText(), 'x = 1');

    delay = 300;
    const slow = execute('codeComplete.review');
    await until(() => requests.length === 2);
    const other = await vscode.workspace.openTextDocument({ content: 'other' });
    const edit = new vscode.WorkspaceEdit();
    edit.insert(other.uri, new vscode.Position(0, 0), '#');
    await vscode.workspace.applyEdit(edit);
    await slow;
    await until(() => count() === 1);
    const stale = execute('codeComplete.review');
    await until(() => requests.length === 3);
    await editor.edit((e) => e.insert(doc.lineAt(0).range.end, '\n'));
    await stale;
    await wait(400);
    assert.equal(count(), 0);
    const canceled = execute('codeComplete.review');
    await until(() => requests.length === 4);
    await execute('codeComplete.cancel');
    await canceled;
    await wait(400);
    assert.equal(count(), 0);

    await config.update('delayMs', 500, true);
    await config.update('autoReview', true, true);
    await editor.edit((e) => e.insert(doc.lineAt(0).range.end, '\n'));
    await wait(700);
    assert.equal(requests.length, 4);
    const file = await vscode.workspace.openTextDocument(vscode.Uri.file(join(folder, 'sample.py')));
    const saved = await vscode.window.showTextDocument(file);
    for (const ch of ['a', 'b', 'c']) {
      await saved.edit((e) => e.insert(file.lineAt(1).range.end, ch));
    }
    await until(() => requests.length === 5);
    assert.equal(requests[4], file.getText());
    await until(() => vscode.languages.getDiagnostics(file.uri).some((d) => d.source === 'Code.Complete'));
    assert.equal(requests.length, 5);
    await saved.edit((e) => e.insert(file.lineAt(1).range.end, 'x'.repeat(20001)));
    await execute('codeComplete.review');
    assert.equal(requests.length, 5);
    assert.equal(contexts[0], undefined);
    await config.update('includeSignatures', true, true);
    const provider = vscode.languages.registerSignatureHelpProvider('python', {
      provideSignatureHelp() {
        const help = new vscode.SignatureHelp();
        help.signatures = [
          new vscode.SignatureInformation('price(amount: int) -> int', 'PRIVATE DOCUMENTATION'),
        ];
        help.activeSignature = 0;
        return help;
      },
    });
    try {
      const sample = await vscode.workspace.openTextDocument({
        language: 'python',
        content: 'x = 1\nfrom billing import price\nprice(42)',
      });
      await vscode.window.showTextDocument(sample);
      await execute('codeComplete.review');
      assert.deepEqual(contexts[5], ['price(amount: int) -> int']);
    } finally {
      provider.dispose();
    }
    const ts = await vscode.workspace.openTextDocument(vscode.Uri.file(join(folder, 'sample.ts')));
    await vscode.window.showTextDocument(ts);
    await vscode.extensions.getExtension('vscode.typescript-language-features')?.activate();
    for (let i = 0; i < 20; i++) {
      const help = await vscode.commands.executeCommand<vscode.SignatureHelp>(
        'vscode.executeSignatureHelpProvider',
        ts.uri,
        new vscode.Position(1, 7),
      );
      if (help?.signatures?.length) {
        console.log('TypeScript service ready', help.signatures[0].label);
        break;
      }
      await wait(200);
    }
    await execute('codeComplete.review');
    assert.match(contexts[6]?.[0] ?? '', /format\(currency: string, amount: number\): string/);
    const long = await vscode.workspace.openTextDocument(vscode.Uri.file(join(folder, 'long.py')));
    const view = await vscode.window.showTextDocument(long);
    await view.edit((e) => e.insert(long.lineAt(100).range.end, '!'));
    await until(() =>
      vscode.languages
        .getDiagnostics(long.uri)
        .some((d) => d.source === 'Code.Complete' && d.range.start.line === 60),
    );
    assert.equal(requests[7].split('\n').length, 81);
    assert.ok(!requests[7].includes('hidden'));
    await config.update('autoReview', false, true);
    await config.update('memory', true, true);
    await vscode.window.showTextDocument(doc);
    await execute('codeComplete.review');
    await until(() => count() === 1);
    const choices = await execute<vscode.CodeAction[]>(
      'vscode.executeCodeActionProvider',
      doc.uri,
      doc.lineAt(0).range,
    );
    const dismiss = choices.find((a) => a.command?.command === 'codeComplete.dismiss')?.command;
    assert.ok(dismiss);
    await execute(dismiss.command, ...dismiss.arguments!);
    await until(() => count() === 0);
    await execute('codeComplete.findings.focus');
    await execute('workbench.action.focusActiveEditorGroup');
    await config.update('completion', true, true);
    const target = await vscode.workspace.openTextDocument(vscode.Uri.file(join(folder, 'completion.py')));
    const targetEditor = await vscode.window.showTextDocument(target);
    const end = target.lineAt(0).range.end;
    targetEditor.selection = new vscode.Selection(end, end);
    await wait(200);
    await execute('codeComplete.complete');
    await wait(300);
    assert.equal(target.getText(), 'x = ');
    await execute('editor.action.inlineSuggest.commit');
    await until(() => target.getText() === 'x = 42');
    console.log('Sidebar, dismiss and inline completion verified');
    if (process.env.CC_TEST_MODEL) {
      await config.update('endpoint', process.env.CC_TEST_URL ?? 'http://127.0.0.1:11434', true);
      await config.update('allowRemote', false, true);
      await config.update('model', process.env.CC_TEST_MODEL, true);
      const code = 'def is_even(n):\n    return n % 2 == 1';
      const example = await vscode.workspace.openTextDocument({ language: 'python', content: code });
      await vscode.window.showTextDocument(example);
      await execute('codeComplete.review');
      await until(() =>
        vscode.languages
          .getDiagnostics(example.uri)
          .some((d) => d.source === 'Code.Complete' && d.range.start.line === 1),
      );
      assert.equal(example.getText(), code);
      const realFixes = await execute<vscode.CodeAction[]>(
        'vscode.executeCodeActionProvider',
        example.uri,
        example.lineAt(1).range,
      );
      const fix = realFixes.find((action) => action.command?.command === 'codeComplete.apply')?.command;
      assert.ok(fix);
      // VS Code disallows native modal dialogs in extension tests. Replace only
      // the prompt for this synthetic document, keeping the real command and edit.
      const original = preview.confirmCorrection;
      const prompts: string[] = [];
      Object.assign(preview, {
        confirmCorrection: async (s: import('../src/suggestions').Suggestion) => {
          assert.equal(vscode.window.activeTextEditor?.document, example);
          assert.equal(s.original, '    return n % 2 == 1');
          assert.equal(s.replacement, '    return n % 2 == 0');
          prompts.push(s.replacement);
          return prompts.length === 2 ? 'Apply' : undefined;
        },
      });
      try {
        await execute(fix.command, ...fix.arguments!);
        assert.equal(example.getText(), code);
        await execute(fix.command, ...fix.arguments!);
        assert.equal(prompts.length, 2);
        assert.equal(example.getText(), 'def is_even(n):\n    return n % 2 == 0');
      } finally {
        Object.assign(preview, { confirmCorrection: original });
      }
      console.log('Real Ollama diagnostic and edit verified with simulated prompt');
    }
    console.log('Code.Complete host smoke passed');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
