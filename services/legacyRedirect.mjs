import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const seoul = 'https://v1-01-30846565412.asia-northeast3.run.app';

function destination(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return;
  if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) return;
  if (!req.url.startsWith('/') || req.url.includes('#')) return;
  try {
    const url = new URL(seoul + req.url);
    const path = decodeURIComponent(url.pathname);
    if (/^\/\/|\\|^\/api(?:\/|$)/i.test(path)) return;
    // Location에 해시를 붙이지 않아 기존 Dot 링크의 # 뒤 비밀값은 브라우저에서만 이어진다.
    return url.href;
  } catch {
    return;
  }
}

export function legacyRedirect(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const location = destination(req);
  if (location) {
    res.writeHead(302, { Location: location });
    return res.end();
  }
  res.writeHead(410, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    error: { code: 'service-moved', message: '서비스 주소가 변경되었습니다. 페이지를 새로고침한 후 다시 시도해 주세요.' },
  }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  createServer(legacyRedirect).listen(Number(process.env.PORT || 8080), '0.0.0.0');
}
