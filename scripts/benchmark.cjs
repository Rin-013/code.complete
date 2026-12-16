// Only fixed, synthetic examples go to a loopback Ollama endpoint.
const { review } = require('../out/src/providers');
const { validate } = require('../out/src/suggestions');
const config = {
  provider: 'ollama',
  remote: false,
  base: process.argv[3] || 'http://127.0.0.1:11434',
  model: process.argv[2] || 'qwen2.5-coder:3b',
};
const validation = [
  [
    'minutes',
    'python',
    'def minutes_to_seconds(minutes):',
    '    return minutes / 60',
    '    return minutes * 60',
  ],
  ['first', 'python', 'def first(items):', '    return items[1]', '    return items[0]'],
  [
    'discount',
    'python',
    'def apply_discount(price, fraction):',
    '    return price * (1 + fraction)',
    '    return price * (1 - fraction)',
  ],
  ['empty', 'python', 'def is_empty(items):', '    return len(items) > 0', '    return len(items) == 0'],
  ['maximum', 'python', 'def larger(a, b):', '    return min(a, b)', '    return max(a, b)'],
  [
    'average',
    'javascript',
    'function average(a, b) {',
    '  return a + b / 2;',
    '  return (a + b) / 2;',
    '\n}',
  ],
  ['product', 'javascript', 'function multiply(a, b) {', '  return a + b;', '  return a * b;', '\n}'],
  ['boolean', 'javascript', 'function negate(flag) {', '  return flag;', '  return !flag;', '\n}'],
  [
    'length',
    'typescript',
    'function count(items: string[]) {',
    '  return items.length - 1;',
    '  return items.length;',
    '\n}',
  ],
  [
    'sum',
    'typescript',
    'function sum(xs: number[]) {',
    '  return xs.reduce((a,b) => a+b, 1);',
    '  return xs.reduce((a,b) => a+b, 0);',
    '\n}',
  ],
];
const cases =
  process.argv[4] === 'validation'
    ? validation
    : [
        ['parity', 'python', 'def is_even(n):', '    return n % 2 == 1', '    return n % 2 == 0'],
        ['addition', 'javascript', 'function add(a, b) {', '  return a - b;', '  return a + b;', '\n}'],
        ['last item', 'python', 'def last(items):', '    return items[len(items)]', '    return items[-1]'],
        [
          'comparison',
          'typescript',
          'function isPositive(n: number) {',
          '  return n < 0;',
          '  return n > 0;',
          '\n}',
        ],
        [
          'import',
          'typescript',
          'import { format } from "./utils";',
          'format(42, "USD");',
          'format("USD", 42);',
          '',
          ['format(currency: string, amount: number): string'],
        ],
      ];
async function main() {
  const metrics = { correctFixes: 0, cleanWithFindings: 0, invalid: 0, errors: 0 };
  const timings = [];
  for (const [name, language, head, wrong, right, end = '', imports] of cases) {
    for (const clean of [false, true]) {
      const code = head + '\n' + (clean ? right : wrong) + end;
      const start = Date.now();
      try {
        const raw = await review(config, code, language, AbortSignal.timeout(60000), imports);
        const fixes = validate(raw, code.split('\n'));
        const ms = Date.now() - start;
        timings.push(ms);
        if (raw.length && !fixes.length) metrics.invalid++;
        if (clean && fixes.length) metrics.cleanWithFindings++;
        if (!clean && fixes.length === 1 && fixes[0].line === 1 && fixes[0].replacement === right)
          metrics.correctFixes++;
        console.log(
          name,
          clean ? 'clean' : 'bug',
          ms,
          fixes.map((s) => s.replacement),
          raw.length && !fixes.length ? 'invalid' : '',
        );
      } catch (error) {
        metrics.errors++;
        console.log(name, error.name);
      }
    }
  }
  console.log({
    ...metrics,
    cases: cases.length * 2,
    meanMs: Math.round(timings.reduce((a, b) => a + b, 0) / timings.length),
  });
  if (metrics.errors) process.exitCode = 1;
}
main();
