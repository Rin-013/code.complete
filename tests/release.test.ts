import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Memento } from 'vscode';
import { Preferences } from '../src/memory';
import { complete, review, suffix, ReviewError } from '../src/providers';

test('preference memory is opt-in, per-language and erasable even after disabling', async () => {
  const entries = new Map<string, unknown>([['other', 42]]);
  const store = {
    get: (key: string, fallback?: unknown) => entries.get(key) ?? fallback,
    keys: () => [...entries.keys()],
    update: async (key: string, value: unknown) => {
      if (value === undefined) entries.delete(key);
      else entries.set(key, value);
    },
  } as Memento;
  let enabled = false;
  const p = new Preferences(store, () => enabled);
  await p.record('python', 'accepted');
  await p.choose('python', 'minimal');
  assert.equal(entries.size, 1);
  enabled = true;
  await p.choose('python', 'teaching');
  await p.record('python', 'accepted');
  for (let i = 0; i < 3; i++) await p.record('python', 'dismissed');
  assert.deepEqual(p.read('python'), { style: 'teaching', accepted: 1, dismissed: 3 });
  assert.match(p.instruction('python'), /failing input.*counterexample/);
  assert.equal(p.instruction('typescript'), '');
  enabled = false;
  assert.equal(p.instruction('python'), '');
  await p.reset();
  assert.deepEqual([...entries], [['other', 42]]);
});

const c = { provider: 'ollama', model: 'fixture', remote: true, base: 'http://127.0.0.1:11434' };
test('completions refuse remote destinations and oversized input before fetching', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', () => assert.fail());
  const signal = new AbortController().signal;
  await assert.rejects(complete({ ...c, base: 'https://example.org' }, 'python', 'x=', signal), ReviewError);
  assert.equal(await complete(c, 'python', 'x'.repeat(2001), signal), undefined);
  assert.equal(mock.mock.callCount(), 0);
});
test('single-line completion rejects multiline, echoed, invisible, oversized or fenced text', () => {
  for (const text of [undefined, {}, '', 'x = 1', 'a\nb', 'a\rb', 'x\u202ey', '```python', 'a'.repeat(241)])
    assert.equal(suffix(text, 'x = '), undefined);
  assert.equal(suffix('42', 'x = '), '42');
});
test('completion supports both providers and supplies no document path', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.deepEqual(JSON.parse(body.messages[1].content), { language: 'python', source: 'x = ' });
    const message = { content: JSON.stringify({ suffix: '42' }) };
    return Response.json(url.pathname === '/api/chat' ? { message } : { choices: [{ message }] });
  });
  for (const provider of ['openai', 'ollama'])
    assert.equal(await complete({ ...c, provider }, 'python', 'x = ', new AbortController().signal), '42');
});
test('selected instruction reaches review without sending feedback counts', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.match(body.messages[0].content, /Keep it brief/);
    assert.doesNotMatch(String(init.body), /dismissed|accepted/);
    return Response.json({ message: { content: '[]' } });
  });
  await review(c, 'x = 1', 'python', new AbortController().signal, [], 'Keep it brief');
});

import { validate } from '../src/suggestions';
test('previews reject forged line breaks and hidden directional controls', () => {
  const issue = { line: 0, original: 'value', replacement: 'other', explanation: 'reason' };
  for (const field of ['explanation', 'original', 'replacement']) {
    for (const text of ['a\nAfter: fake', 'a\u200bb', 'a\u202eb']) {
      const altered = { ...issue, [field]: text };
      assert.deepEqual(validate([altered], [altered.original]), []);
    }
  }
});
