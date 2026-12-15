import * as vscode from 'vscode';
import {review} from './providers';
import {validate, Suggestion} from './suggestions';

export function activate(context: vscode.ExtensionContext) {
  const diagnostics = vscode.languages.createDiagnosticCollection('Code.Complete');
  const snapshots = new Map<string,{version:number; suggestions:Suggestion[]}>();
  let pending: AbortController | undefined;
  const invalidate = (doc:vscode.TextDocument) => {
    pending?.abort(); snapshots.delete(doc.uri.toString()); diagnostics.delete(doc.uri);
  };
  context.subscriptions.push(diagnostics, {dispose:()=>pending?.abort()},
    vscode.workspace.onDidChangeTextDocument(e=>invalidate(e.document)),
    vscode.workspace.onDidCloseTextDocument(invalidate),
    vscode.commands.registerCommand('codeComplete.setKey', async()=>{
      const key = await vscode.window.showInputBox({password:true,prompt:'API key (empty to remove)',ignoreFocusOut:true});
      if (key === undefined) return;
      if (key) await context.secrets.store('providerKey',key); else await context.secrets.delete('providerKey');
    }),
    vscode.commands.registerCommand('codeComplete.review',async()=>{
      const doc = vscode.window.activeTextEditor?.document;
      if (!doc || !vscode.workspace.isTrusted || doc.uri.scheme !== 'file') return;
      invalidate(doc);
      const code = doc.getText(), version = doc.version;
      if (code.length > 20000) { void vscode.window.showWarningMessage('Code.Complete: file exceeds prototype context limit'); return; }
      const config = vscode.workspace.getConfiguration('codeComplete');
      const controller = new AbortController(); pending = controller;
      const timeout = setTimeout(()=>controller.abort(), 60000);
      try {
        const provider = config.get<string>('provider','ollama');
        const key = await context.secrets.get('providerKey');
        const raw = await review({base:config.get<string>('endpoint',''),remote:config.get<boolean>('allowRemote',false),provider,model:config.get<string>('model',''),key:provider==='openai'?key:undefined},code,doc.languageId,controller.signal);
        if (controller.signal.aborted || doc.isClosed || doc.version !== version) return;
        const suggestions = validate(raw,code.split(/\r?\n/));
        snapshots.set(doc.uri.toString(),{version,suggestions});
        diagnostics.set(doc.uri,suggestions.map(s=>{
          const d = new vscode.Diagnostic(doc.lineAt(s.line).range,s.explanation,vscode.DiagnosticSeverity.Warning);
          d.source='Code.Complete'; return d;
        }));
      } catch {
        if (!controller.signal.aborted) void vscode.window.showWarningMessage('Code.Complete review failed. Check provider settings and model response.');
      } finally { clearTimeout(timeout); if(pending===controller) pending=undefined; }
    }),
    vscode.languages.registerCodeActionsProvider({scheme:'file'},{
      provideCodeActions(doc,range) {
        const snapshot=snapshots.get(doc.uri.toString());
        if(!snapshot || snapshot.version!==doc.version) return [];
        return snapshot.suggestions.filter(s=>s.line>=range.start.line && s.line<=range.end.line).map(s=>{
          const action=new vscode.CodeAction('Code.Complete: Preview / apply suggestion',vscode.CodeActionKind.QuickFix);
          action.command={command:'codeComplete.apply',title:'Review correction',arguments:[doc.uri,snapshot.version,s]};
          return action;
        });
      }
    },{providedCodeActionKinds:[vscode.CodeActionKind.QuickFix]}),
    vscode.commands.registerCommand('codeComplete.apply',async(uri:vscode.Uri,version:number,s:Suggestion)=>{
      const editor=vscode.window.activeTextEditor;
      if(!editor || editor.document.uri.toString()!==uri.toString()) return;
      const doc=editor.document, snapshot=snapshots.get(uri.toString());
      if(!snapshot || snapshot.version!==version || doc.version!==version || !snapshot.suggestions.includes(s) || doc.lineAt(s.line).text!==s.original) return;
      const choice=await vscode.window.showInformationMessage('Apply this correction?',{modal:true,detail:'Before: '+s.original+'\nAfter: '+s.replacement},'Apply');
      if(choice!=='Apply' || doc.version!==version || vscode.window.activeTextEditor!==editor) return;
      await editor.edit(edit=>edit.replace(doc.lineAt(s.line).range,s.replacement));
    })
  );
}
