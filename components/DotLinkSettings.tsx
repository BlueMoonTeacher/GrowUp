import React, { useEffect, useState } from 'react';
import { auth } from '../firebase';

async function linkRequest(method: 'GET' | 'POST' | 'DELETE') {
  const user = auth.currentUser;
  if (!user) throw new Error('로그인이 필요합니다.');
  const response = await fetch('/api/dot/link', {
    method, cache: 'no-store',
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
  });
  if (!response.ok) throw new Error('연결 상태를 확인하지 못했습니다.');
  return response;
}

export default function DotLinkSettings() {
  const [active, setActive] = useState<boolean | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    linkRequest('GET').then(response => response.json()).then(data => {
      if (typeof data.active !== 'boolean') throw new Error();
      if (current) setActive(data.active);
    }).catch(() => {
      if (current) setMessage('링크 상태를 확인하지 못했습니다.');
    });
    return () => { current = false; };
  }, [attempt]);

  async function changeLink(method: 'POST' | 'DELETE') {
    if (active && !window.confirm(method === 'DELETE'
      ? 'Dot의 일정 읽기 링크를 해제할까요?'
      : '기존 링크를 해제하고 새 링크를 만들까요? Dot에도 새 링크를 알려 주세요.')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await linkRequest(method);
      if (method === 'POST') {
        const { token } = await response.json();
        setUrl(`${window.location.origin}/dot.html#${token}`);
        setActive(true);
      } else {
        setUrl('');
        setActive(false);
        setMessage('링크를 해제했습니다.');
      }
    } catch {
      setUrl('');
      setActive(null);
      setMessage('요청 결과를 확인하지 못했습니다. 연결 상태를 다시 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('링크를 복사했습니다.');
    } catch {
      setMessage('아래 주소를 길게 누르거나 선택해 복사해 주세요.');
    }
  }

  const button = 'rounded border border-base-300 bg-white px-3 py-1.5 text-sm font-bold text-gray-700 hover:bg-base-100 disabled:opacity-50';
  return (
    <section className="mb-6 border-b border-base-200 pb-5" onKeyDown={event => { if (event.key === 'Enter') event.stopPropagation(); }}>
      <h4 className="text-sm font-bold text-gray-700">Dot 일정 알림</h4>
      <p className="my-2 text-sm text-gray-600">링크를 가진 사람은 앞으로 7일간의 일정과 일일·주간·월간 미완료 할 일을 읽을 수 있어요.</p>
      <div className="flex flex-wrap gap-2">
        {active !== null && <button type="button" className={button} disabled={busy} onClick={() => changeLink('POST')}>
          {active ? '새 링크로 교체' : '읽기 전용 링크 만들기'}
        </button>}
        {active && <button type="button" className={button} disabled={busy} onClick={() => changeLink('DELETE')}>링크 해제</button>}
        {active === null && message && <button type="button" className={button} onClick={() => { setMessage(''); setAttempt(attempt + 1); }}>다시 확인</button>}
      </div>
      {url && <div className="mt-3">
        <p className="mb-2 text-sm text-gray-700">Dot 대화에 이 링크를 붙여넣고 원하는 요일과 알림 시간을 알려 주세요.</p>
        <div className="flex gap-2">
          <input readOnly aria-label="Dot 읽기 전용 링크" value={url} onFocus={event => event.target.select()}
            className="min-w-0 flex-1 rounded border border-base-300 px-2 text-sm" />
          <button type="button" className={button} onClick={copy}>링크 복사</button>
        </div>
      </div>}
      <p role="status" className="mt-1 text-xs text-gray-600">{message || (active === null ? '링크 상태 확인 중…' : '')}</p>
    </section>
  );
}
