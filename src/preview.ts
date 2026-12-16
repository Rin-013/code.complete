import * as vscode from 'vscode';
import type { Suggestion } from './suggestions';

export function confirmCorrection(s: Suggestion): Thenable<string | undefined> {
  return vscode.window.showInformationMessage(
    'Apply this correction?',
    {
      modal: true,
      detail: 'Before: ' + s.original + '\nAfter: ' + s.replacement,
    },
    'Apply',
  );
}
