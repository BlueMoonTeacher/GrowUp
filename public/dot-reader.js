// 링크의 # 뒤에 있는 비밀값은 페이지 주소 요청이나 Cloud Run 요청 로그에 포함되지 않는다.
async function loadBrief() {
  const output = document.getElementById('brief');
  const token = location.hash.slice(1);
  const invalid = '이 링크로 일정을 열 수 없습니다. 일정관리 설정에서 발급한 전체 링크를 확인해 주세요.';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    output.textContent = invalid;
    return;
  }
  output.textContent = '일정을 불러오는 중입니다.';
  try {
    const response = await fetch('/api/dot/brief', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store', credentials: 'omit', redirect: 'error',
    });
    if (token !== location.hash.slice(1)) return;
    if (response.status === 401) {
      output.textContent = invalid;
      return;
    }
    if (!response.ok || !response.headers.get('content-type')?.startsWith('text/plain')) {
      throw new Error('brief unavailable');
    }
    const brief = await response.text();
    if (token === location.hash.slice(1)) output.textContent = brief;
  } catch {
    if (token === location.hash.slice(1)) output.textContent = '일정을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.';
  }
}

window.addEventListener('pageshow', loadBrief);
window.addEventListener('hashchange', loadBrief);
