import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Config, endpoint, keyName, review, ReviewError } from '../src/providers';

const config: Config = {
  base: 'http://127.0.0.1:11434',
  provider: 'ollama',
  model: 'fixture',
  remote: false,
  key: 'test',
};
const run = (options = config) => review(options, 'sample', 'python', new AbortController().signal);

test('provider requests send the bounded document and language, with no redirect following', async (t) => {
  for (const provider of ['ollama', 'openai']) {
    await t.test(provider, async (t) => {
      const mock = t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
        const open = provider === 'openai';
        assert.equal(url.pathname, open ? '/chat/completions' : '/api/chat');
        assert.equal(init.redirect, 'error');
        assert.ok(init.signal);
        assert.equal(new Headers(init.headers).get('authorization'), open ? 'Bearer test' : null);
        const body = JSON.parse(String(init.body));
        assert.equal(body.stream, false);
        assert.deepEqual(JSON.parse(body.messages[1].content), {
          lines: { 0: 'sample' },
          language: 'python',
        });
        const payload = { message: { content: '[]' } };
        return Response.json(open ? { choices: [payload] } : payload);
      });
      assert.deepEqual(await run({ ...config, provider }), []);
      assert.equal(mock.mock.callCount(), 1);
    });
  }
});

test('invalid configuration never calls fetch', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', () => assert.fail());
  for (const base of [
    'https://example.org',
    'ftp://localhost',
    'http://user@localhost',
    'http://localhost/?key=test',
    'http://localhost/#hash',
  ]) {
    await assert.rejects(run({ ...config, base }), ReviewError);
  }
  await assert.rejects(run({ ...config, model: ' ' }), ReviewError);
  assert.equal(mock.mock.callCount(), 0);
  assert.equal(endpoint('http://[::1]', false, 'ollama').hostname, '[::1]');
});

test('malformed, excessive and unsuccessful responses fail without echoing content', async (t) => {
  const responses = [
    new Response('private', { status: 401 }),
    new Response('private'),
    Response.json({}),
    Response.json({ message: { content: '{}' } }),
    Response.json({ message: { content: ' '.repeat(100001) + '[]' } }),
    Response.json({ message: { content: '[]' }, extra: 'x'.repeat(512000) }),
  ];
  for (const response of responses) {
    t.mock.method(globalThis, 'fetch', async () => response);
    await assert.rejects(run(), (e) => e instanceof ReviewError && !e.message.includes('private'));
    t.mock.restoreAll();
  }
});

test('key lookup separates servers and base paths', () => {
  const id = keyName(config);
  assert.equal(id, keyName({ ...config, base: config.base + '/' }));
  assert.notEqual(id, keyName({ ...config, base: config.base + '/v1' }));
  assert.notEqual(id, keyName({ ...config, base: 'http://localhost:8000' }));
  assert.throws(() => keyName({ ...config, base: 'https://example.org' }), ReviewError);
});
