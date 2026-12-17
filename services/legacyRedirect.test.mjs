import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { after, before, test } from 'node:test';
import { legacyRedirect } from './legacyRedirect.mjs';

const server = createServer(legacyRedirect);
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
after(() => server.close());

async function send(path, method = 'GET', body = '') {
  const headers = { Host: 'untrusted.invalid', 'Content-Length': Buffer.byteLength(body) };
  const req = request({ host: '127.0.0.1', port: server.address().port, path, method, headers });
  req.end(body);
  const [res] = await once(req, 'response');
  assert.equal(res.headers['cache-control'], 'no-store');
  let text = '';
  for await (const chunk of res.setEncoding('utf8')) text += chunk;
  return { status: res.statusCode, location: res.headers.location, text };
}

test('old page links redirect only to Seoul and leave the browser fragment intact', async () => {
  for (const method of ['GET', 'HEAD']) {
    for (const path of ['/', '/dot.html', '/assets/a.js?v=2&next=https%3A%2F%2Funtrusted.invalid']) {
      const response = await send(path, method);
      assert.equal(response.status, 302);
      assert.equal(response.location, 'https://v1-01-30846565412.asia-northeast3.run.app' + path);
      assert.equal(response.text, '');
    }
  }
});

test('APIs, mutations and requests with bodies are never forwarded', async () => {
  for (const args of [
    ['/api'], ['/api/dot/brief'], ['/api/health?x=1', 'HEAD'], ['/foo/../api/test'], ['/%61pi/key'],
    ['/api/gemini/generate', 'POST', 'private'], ['/', 'DELETE'], ['/', 'GET', 'private'], ['/', 'OPTIONS'],
  ]) {
    const { status, location, text } = await send(...args);
    assert.equal(status, 410);
    assert.equal(location, undefined);
    if (args[1] !== 'HEAD') assert.match(JSON.parse(text).error.message, /새로고침/);
  }
});

test('absolute, authority-like and malformed paths fail closed', async () => {
  for (const path of ['https://untrusted.invalid/', '//untrusted.invalid/', '/%5Cuntrusted.invalid', '/%zz']) {
    const response = await send(path);
    assert.equal(response.status, 410);
    assert.equal(response.location, undefined);
  }
});
