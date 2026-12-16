import * as vscode from 'vscode';
import type { Suggestion } from './suggestions';

export interface Snapshot {
  id: number;
  version: number;
  suggestions: Suggestion[];
}

export class Findings implements vscode.TreeDataProvider<vscode.TreeItem> {
  private updates = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.updates.event;
  constructor(private read: () => Snapshot | undefined) {}
  refresh() {
    this.updates.fire();
  }
  dispose() {
    this.updates.dispose();
  }
  getTreeItem(item: vscode.TreeItem) {
    return item;
  }
  getChildren(parent?: vscode.TreeItem) {
    const snapshot = this.read();
    if (parent || !snapshot) return [];
    return snapshot.suggestions.map((s) => {
      const text = 'Line ' + (s.line + 1) + ' · ' + s.explanation.replace(/\s+/g, ' ');
      const item = new vscode.TreeItem(text);
      item.id = snapshot.id + '-' + s.line;
      item.contextValue = 'codeCompleteFinding';
      item.iconPath = new vscode.ThemeIcon('warning');
      item.tooltip = s.explanation;
      item.accessibilityInformation = { label: text + '. Preview correction' };
      item.command = {
        title: 'Preview correction',
        command: 'codeComplete.apply',
        arguments: [snapshot.id, s.line],
      };
      return item;
    });
  }
}
