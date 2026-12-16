import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/suggestions';
import { endpoint } from '../src/providers';
const issue = { line: 0, original: 'x = 1', replacement: 'x = 2', explanation: 'example' };
test('validates exact original and deduplicates', () =>
  assert.deepEqual(validate([issue, issue], ['x = 1']), [issue]));
test('rejects stale and multiline edits', () =>
  assert.deepEqual(validate([issue, { ...issue, original: 'x = 3', replacement: 'x\ny' }], ['x = 3']), []));
test('blocks remote by default and insecure remote', () => {
  assert.throws(() => endpoint('https://example.com', false, 'openai'));
  assert.throws(() => endpoint('http://example.com', true, 'openai'));
});
test('accepts local and explicit remote HTTPS', () => {
  assert.equal(endpoint('http://127.0.0.1:11434', false, 'ollama').pathname, '/api/chat');
  assert.equal(endpoint('https://example.com/v1', true, 'openai').pathname, '/v1/chat/completions');
});

import { applyWithApproval } from '../src/suggestions';
import { canSchedule, delayUntilReview } from '../src/policy';

test('requires an approved, still-current correction', async () => {
  let edits = 0;
  const apply = async () => {
    edits++;
    return true;
  };
  await applyWithApproval(
    () => false,
    async () => assert.fail(),
    apply,
  );
  await applyWithApproval(
    () => true,
    async () => undefined,
    apply,
  );
  let current = true;
  await applyWithApproval(
    () => current,
    async () => {
      current = false;
      return 'Apply';
    },
    apply,
  );
  assert.equal(edits, 0);
  assert.equal(
    await applyWithApproval(
      () => true,
      async () => 'Apply',
      apply,
    ),
    true,
  );
  assert.equal(edits, 1);
});

test('rejects empty, unchanged, oversized and malformed suggestions', () => {
  const bad = [
    null,
    {},
    ...['', '  ', issue.original, 'x'.repeat(2001), 'a\rb', 'a\u2028b'].map((replacement) => ({
      ...issue,
      replacement,
    })),
    { ...issue, explanation: ' ' },
    { ...issue, explanation: 'x'.repeat(501) },
    ...[-1, 1, 0.5, '0'].map((line) => ({ ...issue, line })),
  ];
  assert.deepEqual(validate(bad, [issue.original]), []);
  assert.deepEqual(validate([...Array(30).fill(null), issue], [issue.original]), []);
  assert.deepEqual(validate({}, []), []);
});

test('automatic review skips untitled buffers and common credential files', () => {
  for (const file of ['.env', '.env.local', 'id_ed25519', 'credentials.json', 'cert.PEM', '.npmrc']) {
    assert.equal(canSchedule('file', '/project/' + file), false);
  }
  assert.equal(canSchedule('untitled', 'sample.py'), false);
  assert.equal(canSchedule('file', '/project/sample.py'), true);
});

test('automatic review enforces delay and request spacing', () => {
  assert.equal(delayUntilReview(10, -Infinity, 0), 500);
  assert.equal(delayUntilReview(1500, 100, 350), 4750);
  assert.equal(delayUntilReview(1500, 100, 8100), 1500);
  assert.equal(delayUntilReview(40000, 100, 8100), 30000);
});
