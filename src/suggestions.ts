export interface Suggestion { line: number; original: string; replacement: string; explanation: string }
export function validate(raw: unknown, lines: string[]): Suggestion[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const result: Suggestion[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const {line, original, replacement, explanation} = item;
    if (!Number.isInteger(line) || line < 0 || line >= lines.length || seen.has(line)) continue;
    if (typeof original !== 'string' || original !== lines[line] || !original.trim()) continue;
    if (typeof replacement !== 'string' || /[\r\n]/.test(replacement) || replacement === original || replacement.length > 2000) continue;
    if (typeof explanation !== 'string' || !explanation.trim() || explanation.length > 500) continue;
    seen.add(line); result.push({line, original, replacement, explanation});
  }
  return result;
}
