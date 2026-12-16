const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');
const folder = mkdtempSync(join(tmpdir(), 'cc-smoke-'));
writeFileSync(join(folder, 'sample.py'), 'x = 1\n# ');
writeFileSync(
  join(folder, 'utils.ts'),
  'export function format(currency: string, amount: number): string { return currency + amount; }',
);
writeFileSync(join(folder, 'sample.ts'), 'import { format } from "./utils";\nformat(42, "USD");');
writeFileSync(join(folder, 'long.py'), '# hidden\n'.repeat(60) + 'x = 1\n' + '#\n'.repeat(90));
const result = spawnSync(
  process.argv[2],
  [
    '--user-data-dir=' + join(folder, 'profile'),
    '--extensions-dir=' + join(folder, 'extensions'),
    '--disable-extensions',
    '--disable-telemetry',
    '--disable-updates',
    '--skip-welcome',
    '--skip-release-notes',
    '--extensionDevelopmentPath=' + resolve(__dirname, '..'),
    '--extensionTestsPath=' + resolve(__dirname, '../out/tests/host.js'),
  ],
  { env: { ...process.env, CC_SMOKE_FOLDER: folder }, stdio: 'inherit', timeout: 60000 },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
