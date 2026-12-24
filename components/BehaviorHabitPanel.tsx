import React, { useMemo, useRef, useState } from 'react';
import type { BehaviorRecord } from '../types';
import { getBehaviorRecommendationPages } from '../utils/behaviorRecommendations';
import { prepareBehaviorRecords, type BehaviorDraft } from '../utils/behaviorDrafts';
import type { BehaviorRecordExample } from '../constants/behaviorRecordHelper';

export interface BehaviorHabitPanelProps {
  studentName: string;
  defaultDate: string;
  defaultPeriod: string;
  periodOptions: { value: string; text: string }[];
  existingRecords: BehaviorRecord[];
  saving: boolean;
  onRegister: (records: Omit<BehaviorRecord, 'id'>[]) => Promise<boolean>;
}

type Selection = BehaviorDraft & { id: string; title: string };

const field = 'mt-1 block min-h-10 min-w-0 w-full rounded-lg border border-base-300 bg-white px-2 py-1.5 text-sm font-medium text-base-content';
const label = 'block min-w-0 text-xs font-semibold text-base-content-secondary';

export default function BehaviorHabitPanel({
  studentName, defaultDate, defaultPeriod, periodOptions, existingRecords, saving, onRegister,
}: BehaviorHabitPanelProps) {
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<Selection[]>([]);
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [pageIndex, setPageIndex] = useState(0);
  const resultsStart = useRef<HTMLDivElement>(null);
  const { pages, excludedCount } = useMemo(
    () => getBehaviorRecommendationPages(note, existingRecords),
    [note, existingRecords],
  );
  const page = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const matches = pages[page] ?? [];

  const changePage = (index: number) => {
    resultsStart.current?.scrollIntoView({ block: 'nearest' });
    setPageIndex(index);
  };

  const remove = (id: string) => {
    setSelected(items => items.filter(item => item.id !== id));
    setError('');
    if (selected.length === 1) setReview(false);
  };

  const toggle = (example: BehaviorRecordExample) => {
    if (selected.some(item => item.id === example.id)) return remove(example.id);
    setError('');
    setSelected(items => [...items, {
      id: example.id, title: example.title, content: example.content,
      observationType: example.observationType, date: defaultDate, period: defaultPeriod,
      context: '', followUp: '',
    }]);
  };

  const edit = (id: string, changes: Partial<BehaviorDraft>) => {
    setSelected(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
    setError('');
  };

  const register = async () => {
    if (saving) return;
    const batch = prepareBehaviorRecords(selected, existingRecords);
    if (batch.error) return setError(batch.error);
    setError('');
    if (!await onRegister(batch.records)) {
      setError('저장하지 못했습니다. 입력한 내용은 그대로 있습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.');
    }
  };

  return (
    <>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <section aria-label="태도와 습관 입력" className={`${review ? 'hidden' : 'block'} min-w-0 overflow-y-auto overscroll-contain bg-base-50 px-3 pb-3 lg:block lg:border-r lg:border-base-300 lg:px-5 lg:pb-5`}>
          <label htmlFor="habit-note" className="block break-keep pt-3 text-base font-extrabold text-base-content lg:pt-5">
            {studentName} 학생의 평소 태도나 습관
          </label>
          <textarea
            id="habit-note"
            disabled={saving}
            value={note}
            onChange={event => { setNote(event.target.value); setPageIndex(0); }}
            rows={3}
            maxLength={600}
            placeholder="예) 친구를 잘 도와주고 발표에 적극적이지만 준비물을 자주 잊어요."
            className={`${field} mt-2 resize-y !px-3 !py-2 leading-relaxed placeholder:text-base-content-secondary`}
          />
          <p className="mt-1.5 text-xs text-base-content-secondary">입력한 메모는 추천에만 쓰이며 저장되지 않습니다.</p>

          <div ref={resultsStart} className="h-3" />
          <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center justify-between gap-1 bg-base-50 py-1.5">
            <h3 className="text-sm font-extrabold text-base-content" aria-live="polite" aria-atomic="true">
              추천 예문 {pages.length > 1 && (
                <span className="ml-1 text-xs font-semibold tabular-nums text-base-content-secondary">
                  {page + 1} / {pages.length}<span className="sr-only">페이지</span>
                </span>
              )}
            </h3>
            {pages.length > 1 && (
              <div className="flex items-center gap-1">
                <button type="button" disabled={saving || page === 0} onClick={() => changePage(page - 1)}
                  className="min-h-9 rounded-lg px-2 text-sm font-bold text-base-content-secondary enabled:hover:bg-base-100 disabled:opacity-40">
                  이전
                </button>
                <button type="button" disabled={saving || page === pages.length - 1} onClick={() => changePage(page + 1)}
                  className="min-h-9 rounded-lg border border-indigo-300 bg-white px-2.5 text-sm font-bold text-indigo-800 enabled:hover:bg-indigo-50 disabled:opacity-40">
                  다른 예문 보기
                </button>
              </div>
            )}
          </div>
          {excludedCount > 0 && matches.length > 0 && (
            <p className="mb-2 break-keep text-xs text-base-content-secondary">이 학생에게 이미 등록한 문장 {excludedCount}개를 제외했습니다.</p>
          )}
          {matches.length > 0 ? (
            <div className="space-y-2">
              {matches.map(({ example, reason }) => {
                const checked = selected.some(item => item.id === example.id);
                return (
                  <label key={example.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 focus-within:ring-2 focus-within:ring-indigo-600 ${checked ? 'border-indigo-500 bg-indigo-50' : 'border-base-300 bg-white hover:border-indigo-300'}`}>
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 shrink-0 !accent-indigo-700"
                      checked={checked}
                      disabled={saving}
                      onChange={() => toggle(example)}
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <strong className="text-sm font-extrabold">{example.title}</strong>
                        <span className="text-xs font-semibold text-indigo-700">{example.area} · {reason}</span>
                      </span>
                      <span className="mt-1 block break-keep text-sm leading-relaxed">{example.content}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="break-keep text-sm leading-relaxed text-base-content-secondary">
              {excludedCount > 0
                ? '이 학생에게 이미 등록된 예문만 있습니다. 다른 태도나 습관을 적어 보세요.'
                : note.trim()
                ? '관련 예문을 찾지 못했습니다. 학생이 자주 하는 행동을 적거나 예문 찾기에서 직접 골라 보세요.'
                : '수업에 참여하는 모습이나 친구와 어울리는 모습을 적으면 이 학생에게 아직 등록하지 않은 예문을 추천합니다.'}
            </p>
          )}
        </section>

        <section aria-label="등록할 관찰 기록" className={`${review ? 'block' : 'hidden'} min-w-0 overflow-y-auto overscroll-contain bg-white px-3 lg:block lg:px-5`}>
          <div className="sticky top-0 z-10 border-b border-base-300 bg-white py-3 lg:py-4">
            <h3 className="text-base font-extrabold">{studentName} 학생의 관찰 기록 {selected.length > 0 && <span className="text-indigo-700">{selected.length}건</span>}</h3>
            <p className="mt-1 break-keep text-xs text-base-content-secondary">실제로 관찰한 내용에 맞게 문장을 다듬고 날짜를 확인해 주세요.</p>
          </div>
          {!selected.length && (
            <p className="pt-5 text-sm text-base-content-secondary">추천 예문을 선택하면 여기에서 기록별로 날짜와 내용을 수정할 수 있습니다.</p>
          )}
          {selected.map((item, index) => (
            <fieldset key={item.id} disabled={saving} aria-label={`${index + 1}번째 관찰 기록`} className="min-w-0 space-y-2 border-b border-base-300 py-4 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <strong className="break-keep text-sm font-extrabold">{index + 1}. {item.title}</strong>
                <button type="button" onClick={() => remove(item.id)} className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-base-content-secondary hover:bg-base-100">선택 해제</button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <label className={`${label} col-span-2 sm:col-span-1`}>관찰 날짜
                  <input className={field} required type="date" value={item.date} onChange={e => edit(item.id, { date: e.target.value })} />
                </label>
                <label className={label}>관찰 시간
                  <select className={field} value={item.period} onChange={e => edit(item.id, { period: e.target.value })}>
                    {periodOptions.map(option => <option key={option.value} value={option.value}>{option.text}</option>)}
                  </select>
                </label>
                <label className={label}>관찰 유형
                  <select className={field} value={item.observationType} onChange={e => edit(item.id, { observationType: e.target.value as BehaviorDraft['observationType'] })}>
                    <option value="positive">긍정 관찰</option>
                    <option value="neutral">일반 관찰</option>
                    <option value="guidance">지도 필요</option>
                  </select>
                </label>
              </div>
              <label className={label}>관찰 내용
                <textarea required className={`${field} resize-y leading-relaxed`} rows={2} value={item.content} onChange={e => edit(item.id, { content: e.target.value })} />
              </label>
              <details className="text-xs text-base-content-secondary">
                <summary className="cursor-pointer py-1 font-semibold">관찰 상황 및 지도·후속 (선택)</summary>
                <label className={`${label} my-2`}>관찰 상황
                  <input className={field} value={item.context} onChange={e => edit(item.id, { context: e.target.value })} />
                </label>
                <label className={label}>지도·후속
                  <input className={field} value={item.followUp} onChange={e => edit(item.id, { followUp: e.target.value })} />
                </label>
              </details>
            </fieldset>
          ))}
        </section>
      </div>
      <div className="shrink-0 border-t border-base-300 bg-white px-3 py-2.5 sm:px-5">
        {error && <p role="alert" className="mb-2 break-keep text-sm font-semibold text-rose-700">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-base-content-secondary">{selected.length}건 선택</span>
          <div className="flex items-center gap-2">
            <button type="button" className="work-button lg:!hidden" disabled={saving || !selected.length} onClick={() => setReview(!review)}>
              {review ? '예문으로' : '날짜·내용 확인'}
            </button>
            <button type="button" onClick={register} disabled={saving || !selected.length} className={`work-primary ${review ? '' : '!hidden lg:!flex'}`}>
              {saving ? '등록 중…' : selected.length ? `${selected.length}건 등록` : '선택한 기록 등록'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
