import type { Memento } from 'vscode';

export type Style = 'standard' | 'concise' | 'teaching' | 'minimal';
type Profile = { style: Style; accepted: number; dismissed: number };
const prefix = 'proofreader.profile.';
const empty = (): Profile => ({ style: 'standard', accepted: 0, dismissed: 0 });

export class Preferences {
  constructor(
    private store: Memento,
    private enabled: () => boolean,
  ) {}

  read(language: string): Profile {
    return this.enabled() ? this.store.get<Profile>(prefix + language, empty()) : empty();
  }

  async record(language: string, action: 'accepted' | 'dismissed') {
    if (!this.enabled()) return;
    const profile = this.read(language);
    await this.store.update(prefix + language, { ...profile, [action]: profile[action] + 1 });
  }

  async choose(language: string, style: Style) {
    if (this.enabled()) await this.store.update(prefix + language, { ...this.read(language), style });
  }

  async reset() {
    for (const key of this.store.keys()) if (key.startsWith(prefix)) await this.store.update(key, undefined);
  }

  instruction(language: string) {
    const p = this.read(language);
    const style = {
      standard: '',
      concise: 'Keep each explanation to one short sentence.',
      teaching: 'Explain each bug with a concrete failing input and expected outcome where possible.',
      minimal: 'Prefer the smallest correct change and preserve surrounding syntax and idioms.',
    }[p.style];
    const careful = p.dismissed >= 3 && p.dismissed > p.accepted;
    return [
      style,
      careful ? 'Only report defects with a concrete counterexample. Skip speculative findings.' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
}
