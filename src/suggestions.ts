export interface Suggestion {
  line: number;
  original: string;
  replacement: string;
  explanation: string;
}
export const unsafeText = /[\x00-\x08\x0a-\x1f\x7f-\x9f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;
export function validate(raw: unknown, lines: string[]): Suggestion[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const result: Suggestion[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const { line, original, replacement, explanation } = item;
    if (!Number.isInteger(line) || line < 0 || line >= lines.length || seen.has(line)) continue;
    if (
      typeof original !== 'string' ||
      original !== lines[line] ||
      !original.trim() ||
      unsafeText.test(original)
    )
      continue;
    if (
      typeof replacement !== 'string' ||
      !replacement.trim() ||
      unsafeText.test(replacement) ||
      replacement.trim() === original.trim() ||
      replacement.length > 2000
    )
      continue;
    if (
      typeof explanation !== 'string' ||
      !explanation.trim() ||
      explanation.length > 500 ||
      unsafeText.test(explanation)
    )
      continue;
    seen.add(line);
    result.push({ line, original, replacement, explanation });
  }
  return result;
}

// Re-check after the asynchronous prompt. A new review can replace a snapshot
// even when the document version has stayed the same.
export async function applyWithApproval(
  current: () => boolean,
  confirm: () => PromiseLike<string | undefined>,
  apply: () => PromiseLike<boolean>,
): Promise<boolean | undefined> {
  if (!current() || (await confirm()) !== 'Apply' || !current()) return;
  return apply();
}
