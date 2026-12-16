// Only recognize simple direct imports. VS Code resolves the call, not the module path.
interface Call {
  name: string;
  offset: number;
}
export function calls(code: string, language: string): Call[] {
  const python = language === 'python';
  if (!python && !/^(java|type)script(react)?$/.test(language)) return [];
  const names = new Set<string>();
  const pattern = python
    ? /^[ \t]*from\s+[\w.]+\s+import\s+([^#\r\n]+)/gm
    : /^[ \t]*import\s+(?:([\w$]+)(?:\s*,\s*)?)?(?:\{([^}]{1,500})\})?\s*from\s*['"]/gm;
  for (const match of code.matchAll(pattern)) {
    if (!python && match[1]) names.add(match[1]);
    for (const item of (match[python ? 1 : 2] ?? '').split(',')) {
      const alias = item.trim().match(/^(?:[\w$]+\s+as\s+)?([a-zA-Z_$][\w$]*)$/);
      if (alias) names.add(alias[1]);
    }
  }
  const result: Call[] = [];
  for (const match of code.matchAll(/(?<![.\w$])([a-zA-Z_$][\w$]*)[ \t]*\(/g)) {
    if (match[1].length > 64 || !names.delete(match[1])) continue;
    result.push({ name: match[1], offset: match.index! + match[0].length });
    if (result.length === 4) break;
  }
  return result;
}

export async function signatures(
  code: string,
  language: string,
  signal: AbortSignal,
  lookup: (offset: number) => PromiseLike<string | undefined>,
  budget = 1500,
): Promise<string[]> {
  const result: string[] = [];
  if (signal.aborted) return result;
  let timer: NodeJS.Timeout;
  let stop: () => void;
  const timeout = new Promise<undefined>((resolve) => {
    stop = () => resolve(undefined);
    timer = setTimeout(stop, budget);
    signal.addEventListener('abort', stop, { once: true });
  });
  try {
    for (const { name, offset } of calls(code, language)) {
      if (signal.aborted) break;
      let label: string | undefined;
      try {
        const value = await Promise.race([
          Promise.resolve(lookup(offset)).then((label) => ({ label })),
          timeout,
        ]);
        if (!value) break;
        label = value.label;
      } catch {
        continue;
      }
      // Skip defaults, quoted literals, paths, documentation and opaque tokens.
      if (
        typeof label !== 'string' ||
        label.length > 240 ||
        !label.includes('(') ||
        !/^[\w$.,:()[\]<>? |*&-]+$/.test(label) ||
        /[\w$]{32}/.test(label)
      )
        continue;
      result.push(label.startsWith(name + '(') ? label : name + ' — ' + label);
    }
  } finally {
    clearTimeout(timer!);
    signal.removeEventListener('abort', stop!);
  }
  return signal.aborted ? [] : result;
}
