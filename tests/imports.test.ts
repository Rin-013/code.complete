import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calls, signatures } from '../src/imports';
import { reviewRange } from '../src/policy';
import { validate } from '../src/suggestions';

test('identifies only imported direct call sites, including aliases', () => {
  const text = 'import first, {b as second, c} from "./a";\nlocal(); obj.c(); second(3); first(); second(4);';
  const sites = calls(text, 'typescript');
  assert.deepEqual(
    sites.map((c) => c.name),
    ['second', 'first'],
  );
  assert.equal(text.slice(sites[0].offset, sites[0].offset + 1), '3');
  assert.deepEqual(calls(text, 'plaintext'), []);
  assert.equal(calls("import test from 'x'; test()", 'javascript')[0].name, 'test');
  assert.deepEqual(
    calls('from abc import a as x, b\nx(); b()', 'python').map((c) => c.name),
    ['x', 'b'],
  );
});

test('limits lookups and rejects paths, literal defaults and excessive labels', async () => {
  const code = 'from abc import a,b,c,d,e\na(); b(); c(); d(); e()';
  const labels = ['a(x: int)', "b(key='private')", 'c(/path)', 'd(' + 'x'.repeat(250) + ')', 'e()'];
  assert.deepEqual(
    await signatures(code, 'python', new AbortController().signal, async () => labels.shift()),
    ['a(x: int)'],
  );
  assert.equal(labels.length, 1);
});

test('returns without waiting for unavailable or canceled language services', async () => {
  const code = 'from abc import a\na()';
  const cancel = new AbortController();
  assert.deepEqual(await signatures(code, 'python', cancel.signal, () => new Promise(() => {}), 5), []);
  const result = signatures(code, 'python', cancel.signal, () => new Promise(() => {}));
  cancel.abort();
  assert.deepEqual(await result, []);
  assert.deepEqual(await signatures(code, 'python', cancel.signal, async () => assert.fail()), []);
});

test('limits automatic review to 81 lines while retaining manual scope', () => {
  assert.deepEqual(reviewRange(200), { first: 0, last: 199 });
  assert.deepEqual(reviewRange(200, 100), { first: 60, last: 140 });
  assert.deepEqual(reviewRange(200, 0), { first: 0, last: 40 });
  assert.deepEqual(reviewRange(200, 199), { first: 159, last: 199 });
});

test('excludes formatting-only and misleading control character edits', () => {
  const original = '  return n';
  for (const replacement of ['return n', 'return m\u202e', 'return m\0']) {
    assert.deepEqual(validate([{ line: 0, original, replacement, explanation: 'test' }], [original]), []);
  }
});
