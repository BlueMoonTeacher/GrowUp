import React, { useState } from 'react';
import { aiModelLabel, estimateTaskCost, formatWon } from '../constants/aiModels';
import { generateAIContent, type GenerationResult } from '../services/secureGeminiApi';
import { OptionSelect, type SelectOption } from './SubjectSelect';

const samples = {
  subject: {
    title: '교과평어',
    notes: '국어 면담 활동에서 학교 도서관 이용 실태를 주제로 질문을 준비함. 답변에 따라 추가 질문을 하고 녹음한 내용을 정리해 모둠에 공유함.',
    instruction: '국어 교과평어를 두 문장으로 작성해 주세요.',
  },
  behavior: {
    title: '행동특성 및 종합의견',
    notes: '모둠 토의에서 말수가 적은 친구의 의견을 먼저 묻고 발표 기회를 나눔. 학기 초에는 준비물을 종종 잊었으나, 스스로 점검표를 만든 뒤 한 달 동안 빠짐없이 챙김.',
    instruction: '행동특성 및 종합의견을 구체적인 성장 과정이 드러나도록 세 문장으로 작성해 주세요.',
  },
};

type Task = keyof typeof samples;
interface Props {
  options: SelectOption[];
  ready: (id: string) => boolean;
  defaultGemini: string;
  busy: boolean;
}

type Result = Partial<GenerationResult> & { error?: string };

export function AiComparison({ options, ready, defaultGemini, busy }: Props) {
  const [task, setTask] = useState<Task>('subject');
  const [models, setModels] = useState(() => ready('gpt-6.1-terra') && !ready(defaultGemini)
    ? ['gpt-6.1-terra', 'gpt-6.2-sol'] : [defaultGemini, 'gpt-6.1-terra']);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [running, setRunning] = useState(false);
  const sample = samples[task];
  const [a, b] = models.map(id => estimateTaskCost(task, id));
  const cost = a == null || b == null ? '단가 미확인' : '약 ' + formatWon(a + b);
  const warning = models[0] === models[1] ? '서로 다른 두 모델을 선택해 주세요.'
    : !models.every(ready) ? 'AI 설정에서 선택한 서비스의 키를 저장한 뒤 설정을 다시 열어 주세요.' : '';

  async function compare() {
    if (running || busy || warning) return;
    setRunning(true);
    setResults({});
    const text = ['초등학교 담임교사로서 다음 관찰 기록에 근거해 ' + sample.instruction,
      '제공된 사실만 사용하고 학생 이름 없이 명사형 어미로 끝내세요. 다른 설명 없이 완성된 문단만 출력하세요.', sample.notes].join('\n');
    try {
      await Promise.all(models.map(async (model, index) => {
        let result: Result;
        try {
          result = await generateAIContent({ model, exactModel: true, contents: { parts: [{text}] } });
          if (!result.text?.trim()) result = { error: '작성된 문장이 없습니다.' };
        } catch (error) {
          result = { error: error instanceof Error ? error.message : '이 모델에서 응답을 받지 못했습니다.' };
        }
        setResults(prev => ({ ...prev, [index]: result }));
      }));
    } finally {
      setRunning(false);
    }
  }

  return <section className="ai-comparison">
    <div className="ai-key-title">
      <h3>가상 학생으로 비교하기</h3>
      <div className="ai-presets">
        {(Object.keys(samples) as Task[]).map(t =>
          <button type="button" key={t} aria-pressed={task === t} disabled={running || busy}
            onClick={() => { if (t !== task) { setTask(t); setResults({}); } }}>{samples[t].title}</button>)}
      </div>
    </div>
    <div className="ai-example">
      <b>관찰 기록</b>
      <p>{sample.notes}</p>
    </div>
    <div className="ai-pair">
      {models.map((id, i) => {
        const result = results[i];
        const label = i === 0 ? '모델 A' : '모델 B';
        const choices = id.startsWith('gemini-') && !options.some(item => item.value === id)
          ? [...options, { value: id, text: aiModelLabel(id), group: 'Gemini' }] : options;
        return <div key={i}>
          <label htmlFor={'compare-' + i}>{label}</label>
          <OptionSelect id={'compare-' + i} label={label} className="settings-select"
            value={id} disabled={running || busy} options={choices}
            onChange={value => { const next = [...models]; next[i] = value; setModels(next); setResults({}); }} />
          <div className="ai-output" role="status">
            {result?.error ? <span className="ai-missing">{result.error}</span>
              : result?.text ? <><p>{result.text}</p><small>{result.modelVersion || aiModelLabel(id)}</small>
                {result.usage && <small>입력 {result.usage.inputTokens.toLocaleString()} · 출력 {result.usage.outputTokens.toLocaleString()} 토큰 · 추정 비용 {formatWon(result.usage.costUsd)}</small>}</>
                : <span>{running ? '문장을 작성하고 있습니다…' : '비교를 실행하면 여기에 문장이 표시됩니다.'}</span>}
          </div>
        </div>;
      })}
    </div>
    <div className="ai-run">
      <div>
        <b>모델당 1회 호출 · 합계 {cost}</b>
        <p className="ai-note">두 모델에 같은 가상 기록과 지시문을 보냅니다. 위 금액은 예상 분량 기준이며, 실행 후 각 결과에 사용 토큰 기준 비용이 표시됩니다.</p>
        {warning && <p className="ai-missing">{warning}</p>}
      </div>
      <button className="work-primary" type="button" onClick={compare} disabled={running || busy || !!warning}>
        {running ? '비교 중…' : '두 모델 비교하기'}
      </button>
    </div>
  </section>;
}
