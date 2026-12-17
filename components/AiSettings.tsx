import React, { useEffect, useState } from 'react';
import type { AppSettings } from '../App';
import { OPENAI_MODELS, aiModelLabel, estimateTaskCost, formatWon, isOpenAIModel } from '../constants/aiModels';
import { DEFAULT_GEMINI_MODEL, GEMINI_MODELS, isGeminiModelId } from '../constants/geminiModels';
import { aiTasks, hasModelKey, recommendedModels, resolveTaskModel, taskKeys, type TaskModels } from '../utils/aiSettings';
import { generateAIContent, getAiUsage, type AiProvider, type UsageSummary } from '../services/secureGeminiApi';
import { GeminiModelSelect } from './GeminiModelSelect';
import { AiComparison } from './AiComparison';
import { OptionSelect } from './SubjectSelect';

export type KeyDrafts = Record<AiProvider, string>;
interface Props {
  page: number;
  current: AppSettings;
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  drafts: KeyDrafts;
  setDrafts: React.Dispatch<React.SetStateAction<KeyDrafts>>;
  onDelete: (provider: AiProvider) => Promise<void>;
  busy: boolean;
}

const providers = { openai: 'OpenAI', gemini: 'Gemini' };
const initialCatalog = GEMINI_MODELS.map(m => m.value);

function KeyField({ provider, current, drafts, setDrafts, onDelete, busy }: Props & {provider: AiProvider}) {
  const name = providers[provider];
  const saved = current[`${provider}KeyConfigured`];
  const tail = current[`${provider}KeyLastFour`];
  const pending = drafts[provider];
  return <>
    <div className="ai-key-title">
      <label htmlFor={provider + 'ApiKey'}>{name} API 키</label>
      {saved && <span>등록됨 · ••••{tail}</span>}
      {saved && <button type="button" className="ai-delete" onClick={() => onDelete(provider)}
        disabled={busy || !!pending} aria-label={name + ' 키 삭제'}>키 삭제</button>}
    </div>
    <input type="password" autoComplete="off" id={provider + 'ApiKey'} value={pending} spellCheck={false}
      placeholder={saved ? '새 키를 입력하면 기존 키가 교체됩니다' : name + ' API 키 입력'}
      onChange={e => { const value = e.target.value; setDrafts(prev => ({ ...prev, [provider]: value })); }} disabled={busy}/>
  </>;
}

function OpenAIProbe({ model, busy }: {model: string; busy: boolean}) {
  const [result, setResult] = useState('');
  const [testing, setTesting] = useState(false);
  async function test() {
    setTesting(true);
    setResult('');
    try {
      const response = await generateAIContent({ model, exactModel: true, contents: { parts: [{text: 'Reply with OK.'}] } });
      setResult('연결 성공 · ' + (response.modelVersion || model));
    } catch (error) {
      setResult(error instanceof Error ? error.message : '연결을 확인하지 못했습니다.');
    } finally { setTesting(false); }
  }
  return <>
    <button className="work-button" type="button" onClick={test} disabled={busy || testing}>
      {testing ? '연결 확인 중…' : aiModelLabel(model) + ' 연결 확인'}
    </button>
    {result && <p role="status">{result}</p>}
  </>;
}

const allTerra = Object.fromEntries(taskKeys.map(task => [task, 'gpt-6.1-terra']));
const presets: [string, TaskModels][] = [['추천 조합', recommendedModels], ['모두 Gemini 기본', {}], ['모두 Terra', allTerra]];

export function AiSettings(props: Props) {
  const { page, settings, current, setSettings, drafts, busy } = props;
  const [catalog, setCatalog] = useState(initialCatalog);
  const base = settings.geminiModel || DEFAULT_GEMINI_MODEL;
  const overrides = settings.aiTaskModels || {};
  const activeModels = taskKeys.map(task => resolveTaskModel(settings, task));
  const testModel = activeModels.find(isOpenAIModel) || 'gpt-6.1-terra';
  const geminiIds = [...new Set([...catalog, base, ...activeModels.filter(isGeminiModelId)])];
  const setModels = (aiTaskModels: TaskModels) => setSettings(prev => ({...prev, aiTaskModels}));
  const modelOptions = [
    ...OPENAI_MODELS.map(({ value, label }) => ({ value, text: label, group: 'OpenAI' })),
    ...geminiIds.map(value => ({ value, text: aiModelLabel(value), group: 'Gemini' })),
  ];
  const savedForTest = (id: string) => hasModelKey(current, id) && !drafts[isOpenAIModel(id) ? 'openai' : 'gemini'].trim();
  return <>
    <div hidden={page !== 1}>
      <div className="ai-layout">
        <section className="ai-credentials">
          <h3>서비스 연결</h3>
          <div className="ai-key-field">
            <KeyField {...props} provider="openai"/>
            <p>ChatGPT 구독과 API 사용료는 별도입니다. <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">키 발급</a></p>
            {savedForTest(testModel) && <OpenAIProbe key={testModel} model={testModel} busy={busy}/>}
          </div>
          <div className="ai-key-field">
            <KeyField {...props} provider="gemini"/>
            <GeminiModelSelect model={base} savedModel={current.geminiModel}
              onChange={geminiModel => setSettings(prev => ({ ...prev, geminiModel }))}
              hasKey={!!current.geminiKeyConfigured} pendingKey={!!drafts.gemini.trim()} busy={busy} onListed={setCatalog}/>
          </div>
          <p className="ai-note">키는 서버에서 계정별로 암호화해 보관합니다. 연결 확인 시 소량의 API 사용료가 발생합니다.</p>
        </section>
        <section className="ai-tasks">
          <h3>작업별 모델</h3>
          <div className="ai-presets">
            {presets.map(([name, choices]) => <button key={name} type="button" disabled={busy}
              aria-pressed={taskKeys.every(t => (choices[t] || '') === (overrides[t] || ''))}
              onClick={() => setModels(choices)}>{name}</button>)}
          </div>
          {taskKeys.map(task => {
            const id = resolveTaskModel(settings, task);
            const provider = isOpenAIModel(id) ? 'openai' : 'gemini';
            const unsupported = id === 'unsupported';
            const missing = !hasModelKey(current, id) && !drafts[provider].trim();
            const estimate = task === 'subject' ? estimateTaskCost(task, id, 1, 6) : estimateTaskCost(task, id);
            const unit = task === 'subject' ? '자료실 1요소' : task === 'assessment' ? '요청당' : task === 'schedule' || task === 'roster' ? '파일당' : '학생당';
            return <div key={task} className="ai-task">
              <div>
                <label htmlFor={'model-' + task}>{aiTasks[task]}</label>
                <small className={unsupported || missing ? 'ai-missing' : ''}>{unsupported ? '모델 재선택 필요'
                  : missing ? providers[provider] + ' 키 필요' : estimate == null ? '단가 미확인' : unit + ' 약 ' + formatWon(estimate)}</small>
              </div>
              <OptionSelect id={'model-' + task} label={aiTasks[task]} className="settings-select"
                value={unsupported ? id : overrides[task] || ''} disabled={busy}
                onChange={value => setModels({...overrides, [task]: value})}
                options={[
                  ...(unsupported ? [{ value: id, text: aiModelLabel(id), disabled: true }] : []),
                  { value: '', text: '기본 · ' + aiModelLabel(base) },
                  ...modelOptions,
                ]} />
            </div>;
          })}
          <p className="ai-note">1달러 1,400원 기준 예상액입니다. 교과평어는 자료실에서 수준별 2문장씩 만드는 비용입니다. 학생별 자동 조합에는 AI 비용이 들지 않습니다.</p>
        </section>
      </div>
      <p className="ai-privacy">입력한 자료는 작업별로 선택한 서비스에 전송됩니다. 학교의 자료 처리 기준을 확인하고 식별 정보와 민감정보를 제거해 주세요. 무료 Gemini 키에는 학생 자료를 보내지 마세요.{' '}
        <a target="_blank" rel="noreferrer" href="https://developers.openai.com/api/docs/guides/your-data">OpenAI 데이터 처리</a>{' · '}
        <a target="_blank" rel="noreferrer" href="https://ai.google.dev/gemini-api/terms">Gemini 약관</a>{' · '}
        <a target="_blank" rel="noreferrer" href="https://ai.google.dev/gemini-api/docs/billing">결제 설정</a>
      </p>
    </div>
    <div hidden={page !== 2}>
      <AiComparison options={modelOptions} ready={savedForTest} defaultGemini={base} busy={busy}/>
    </div>
    {page === 3 && <UsagePanel/>}
  </>;
}

function UsagePanel() {
  const [rows, setRows] = useState<UsageSummary[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState('사용량을 불러오는 중입니다.');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setStatus('사용량을 불러오는 중입니다.');
    getAiUsage(signal).then(result => {
      if (signal.aborted) return;
      setRows(result.models);
      setStatus(result.models.length ? '' : '아직 집계한 요청이 없습니다.');
    }).catch(() => { if (!signal.aborted) setStatus('사용량을 불러오지 못했습니다. 다시 시도해 주세요.'); });
    return () => controller.abort();
  }, [refresh]);
  const cost = rows.reduce((sum, row) => sum + row.costUsd, 0);
  const unknown = rows.reduce((sum, row) => sum + row.unpriced, 0);
  const count = (n: number) => n.toLocaleString('ko-KR');
  return <section className="ai-usage">
    <div className="ai-key-title">
      <h3>누적 사용량</h3>
      <button className="work-button" type="button" onClick={() => setRefresh(v => v + 1)}>새로고침</button>
    </div>
    {status ? <p role="status">{status}</p> : <>
      <div className="ai-total"><span>예상 누적 비용</span>{rows.every(r => r.unpriced === r.calls) ? <b>단가 미확인</b> : <><b>{formatWon(cost)}</b><span>${cost.toFixed(4)}</span></>}</div>
      <table>
        <thead><tr><th>모델</th><th>호출</th><th>입력 토큰</th><th>출력 토큰</th><th>예상 비용</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.model}>
          <th scope="row">{aiModelLabel(row.model)}</th>
          <td data-label="호출">{count(row.calls)}회</td><td data-label="입력 토큰">{count(row.inputTokens)}</td><td data-label="출력 토큰">{count(row.outputTokens)}</td>
          <td data-label="예상 비용">{row.unpriced === row.calls ? '단가 미확인' : formatWon(row.costUsd)}</td>
        </tr>)}</tbody>
      </table>
      {!!unknown && <p className="ai-missing">단가를 확인하지 못한 {unknown}회는 비용 합계에서 제외했습니다.</p>}
    </>}
    <p className="ai-note">집계 기능 적용 후 이 계정으로 GrowUp에서 사용한 요청 중 토큰 수가 제공된 건만 표시합니다. 연결 확인과 결과 비교를 포함하며, 출력 토큰에 추론 토큰도 포함됩니다.</p>
    <p className="ai-note">표준 단가와 1달러 1,400원을 적용한 추정치입니다. 세금, 무료 사용량, 할인에 따라 실제 청구액은 다릅니다.{' '}
      <a href="https://developers.openai.com/api/docs/pricing/" target="_blank" rel="noreferrer">OpenAI 단가</a>{' · '}
      <a href="https://aistudio.google.com/docs/pricing" target="_blank" rel="noreferrer">Gemini 단가</a>
    </p>
  </section>;
}
