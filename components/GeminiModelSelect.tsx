import React, { useEffect, useState } from 'react';
import { GEMINI_MODELS, geminiModelLabel, isRedirectedModel, normalizeGeminiModel, selectableGeminiModels } from '../constants/geminiModels';
import { generateAIContent, getGeminiModels } from '../services/secureGeminiApi';

interface Props {
  model?: string;
  savedModel?: string;
  onChange: React.ChangeEventHandler<HTMLSelectElement>;
  hasKey: boolean;
  pendingKey: boolean;
  busy: boolean;
  onListed: (ids: string[]) => void;
}

const defaults = GEMINI_MODELS.map(m => m.value);

export function GeminiModelSelect({ model, savedModel, onChange, hasKey, pendingKey, busy, onListed }: Props) {
  const [refresh, setRefresh] = useState(0);
  const [listed, setListed] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState('');
  const canQuery = hasKey && !pendingKey;
  const selected = normalizeGeminiModel(model);

  useEffect(() => {
    onListed(listed?.length ? listed : defaults);
  }, [listed, onListed]);

  useEffect(() => {
    setResult('');
    if (!canQuery) {
      setListed(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    getGeminiModels(signal).then(({ models }) => {
      if (!signal.aborted) setListed(selectableGeminiModels(models));
    }).catch(() => {
      if (!signal.aborted) setListed([]);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [canQuery, refresh]);

  const options = new Set(listed?.length ? listed : defaults);
  const missing = Boolean(listed?.length && !options.has(selected));
  if (savedModel) options.add(normalizeGeminiModel(savedModel));
  options.add(selected);

  async function testModel() {
    setTesting(true);
    setResult('');
    try {
      const response = await generateAIContent({
        model: selected, exactModel: true, contents: { parts: [{ text: 'Reply with OK.' }] },
      });
      setResult('연결 성공 · ' + (response.modelVersion || selected));
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'AI 연결을 확인하지 못했습니다.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-semibold text-base-content-secondary" htmlFor="geminiModel">Gemini 기본 모델</label>
        {canQuery && (
          <button type="button" disabled={busy || loading || testing} onClick={() => setRefresh(n => n + 1)}
            className="py-1 text-sm font-semibold text-primary hover:underline disabled:opacity-60">
            {loading ? '목록 확인 중…' : '모델 목록 새로고침'}
          </button>
        )}
      </div>
      <select id="geminiModel" name="geminiModel" value={selected} disabled={busy || testing}
        onChange={e => { setResult(''); onChange(e); }}
        className="block w-full min-w-0 rounded-md border border-base-300 bg-white p-2 text-base font-semibold shadow-sm focus:ring-primary focus:border-primary">
        {[...options].map(id => <option key={id} value={id}>{geminiModelLabel(id)}</option>)}
      </select>
      <p className="mt-1 text-sm leading-relaxed text-base-content-secondary" role="status">
        {!canQuery ? '키를 저장한 뒤 설정을 다시 열면 Google 모델 목록을 불러옵니다.'
          : loading ? '저장한 키로 Google 모델 목록을 확인하고 있습니다.'
          : listed?.length === 0 ? '목록을 확인하지 못해 기본 목록을 표시합니다. 저장한 모델은 유지됩니다.'
          : isRedirectedModel(selected) ? '기존 설정을 유지해도 Google이 후속 모델로 자동 연결합니다.'
          : missing ? 'Google 목록에 없는 모델입니다. 사용 전에 연결을 확인해 주세요.'
          : '저장된 키로 조회한 모델입니다. 사용 한도와 요금은 모델마다 다릅니다.'}
      </p>
      {canQuery && <button type="button" disabled={busy || testing}
        className="mt-3 rounded-md border border-primary px-3 py-2 text-sm font-bold text-primary disabled:opacity-40"
        onClick={testModel}>
        {testing ? '연결 확인 중…' : 'Gemini 연결 확인'}
      </button>}
      {canQuery && result && <p role="status" className="mt-2 text-sm break-words">{result}</p>}
    </div>
  );
}
