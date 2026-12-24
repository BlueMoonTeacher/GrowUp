import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BehaviorObservationType } from '../types';
import {
  BEHAVIOR_HELPER_AREAS,
  BEHAVIOR_HELPER_SCENES,
  BEHAVIOR_HELPER_TRAIT_GROUPS,
  BEHAVIOR_RECORD_EXAMPLES,
  categoriesForArea,
  type BehaviorArea,
  type BehaviorRecordExample,
} from '../constants/behaviorRecordHelper';
import { findBehaviorExamples, type BehaviorExampleFilters } from '../utils/behaviorExampleSearch';
import { OptionSelect } from './SubjectSelect';
import BehaviorHabitPanel, { type BehaviorHabitPanelProps } from './BehaviorHabitPanel';

interface BehaviorRecordHelperModalProps {
  onClose: () => void;
  onApply: (example: BehaviorRecordExample) => void;
  recommendation: BehaviorHabitPanelProps;
}

const typeLabels: Record<BehaviorObservationType | 'all', string> = {
  all: '전체 유형',
  positive: '긍정 관찰',
  neutral: '일반 관찰',
  guidance: '지도 필요',
};

const typeClasses: Record<BehaviorObservationType, string> = {
  positive: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  neutral: 'border-slate-200 bg-slate-50 text-slate-700',
  guidance: 'border-rose-200 bg-rose-50 text-rose-700',
};

const filterOptions = (label: string, values: readonly string[]) => [
  { value: '', text: `전체 ${label}` },
  ...values.map(value => ({ value, text: value })),
];

const BehaviorRecordHelperModal = ({ onClose, onApply, recommendation }: BehaviorRecordHelperModalProps): React.ReactElement => {
  const [byHabit, setByHabit] = useState(false);
  const [selection, setSelection] = useState<BehaviorExampleFilters>({});
  const [shuffled, setShuffled] = useState<ReturnType<typeof findBehaviorExamples> | null>(null);
  const { area, category } = selection;
  const filters = useMemo(() => {
    const scope = findBehaviorExamples({ area, category });
    const scenes = new Set(scope.map(({ example }) => example.scene));
    const traits = new Set(scope.flatMap(({ traitGroups }) => traitGroups));
    return [
      { key: 'scene', label: '장면', options: filterOptions('장면', BEHAVIOR_HELPER_SCENES.filter(scene => scenes.has(scene))) },
      { key: 'traitGroup', label: '특성', options: filterOptions('특성', BEHAVIOR_HELPER_TRAIT_GROUPS.filter(trait => traits.has(trait))) },
    ] as const;
  }, [area, category]);
  const results = shuffled ?? findBehaviorExamples(selection);
  const dialog = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trigger = document.activeElement;
    dialog.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && !recommendation.saving) onClose();
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'input:enabled, textarea:enabled, select:enabled, button:enabled, summary'
    )).filter(control => control.getClientRects().length > 0);
    if (!controls.length) {
      event.preventDefault();
      return;
    }
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && (event.target === first || event.target === dialog.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const changeFilters = (next: BehaviorExampleFilters) => {
    setSelection(next);
    setShuffled(null);
    list.current?.scrollTo(0, 0);
    dialog.current?.scrollTo(0, 0);
  };

  const selectCategory = (area?: BehaviorArea, category?: string) => {
    changeFilters({ area, category, query: selection.query, type: selection.type });
  };

  const shuffle = () => {
    const next = [...results];
    // Always bring a different example to the top, even with only two matches.
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * i);
      [next[i], next[j]] = [next[j], next[i]];
    }
    setShuffled(next);
    list.current?.scrollTo(0, 0);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-2 sm:p-4" onClick={recommendation.saving ? undefined : onClose}>
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="behavior-helper-title"
        className="flex h-full max-h-[94dvh] w-full max-w-[96rem] flex-col overflow-hidden rounded-2xl bg-base-100 shadow-2xl outline-none [@media(max-height:660px)]:overflow-y-auto"
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="sticky top-0 z-10 grid shrink-0 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 border-b border-base-300 bg-indigo-50 px-3 py-2 sm:grid-cols-[auto_1fr_auto] sm:px-5 sm:py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-white text-indigo-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" />
                  <path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" />
                </svg>
              </span>
              <h2 id="behavior-helper-title" className="text-lg font-extrabold text-base-content">행발기록 도우미</h2>
            </div>
          <div role="group" aria-label="예문 선택 방법" className="col-span-2 row-start-2 grid grid-cols-2 rounded-lg border border-indigo-200 bg-white p-0.5 sm:col-span-1 sm:row-start-auto sm:justify-self-start">
            {['예문 찾기', '태도·습관 추천'].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={byHabit === (i === 1)}
                disabled={recommendation.saving}
                onClick={() => { setByHabit(i === 1); dialog.current?.scrollTo(0, 0); }}
                className="min-h-9 rounded-md px-2 text-sm font-bold text-indigo-800 hover:bg-indigo-50 aria-pressed:bg-indigo-700 aria-pressed:text-white sm:px-4"
              >{label}</button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={recommendation.saving}
            className="rounded-full p-2 text-base-content-secondary transition-colors hover:bg-white hover:text-base-content"
            aria-label="행발기록 도우미 닫기"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        <div className={byHabit ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <BehaviorHabitPanel {...recommendation} />
        </div>
        {!byHabit && <>
        <div className="shrink-0 space-y-2 border-b border-base-300 bg-white px-3 py-2 sm:px-5 sm:py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
            <div role="group" aria-label="대분류" className="col-span-2 grid grid-cols-4 gap-1.5 sm:col-span-1">
              {[undefined, ...BEHAVIOR_HELPER_AREAS].map(item => (
                <button
                  key={item ?? 'all'}
                  type="button"
                  aria-pressed={area === item}
                  onClick={() => selectCategory(item)}
                  className="min-h-10 rounded-lg border border-base-300 bg-white px-2 text-sm font-extrabold text-base-content transition-colors hover:bg-indigo-50 aria-pressed:border-indigo-700 aria-pressed:bg-indigo-700 aria-pressed:text-white md:min-w-20 lg:min-w-24"
                >
                  {item ?? '전체'}
                </button>
              ))}
            </div>
            {area && (
              <div role="group" aria-label="세부 분류" className="col-span-full grid grid-cols-3 gap-1.5 sm:row-start-2 sm:flex sm:flex-wrap">
                {[undefined, ...categoriesForArea(area)].map(item => (
                  <button
                    key={item ?? 'all'}
                    type="button"
                    aria-pressed={category === item}
                    onClick={() => selectCategory(area, item)}
                    className="min-h-9 break-keep rounded-lg border border-base-300 bg-white px-1 py-1 text-[13px] font-semibold text-base-content-secondary transition-colors hover:bg-indigo-50 aria-pressed:border-indigo-500 aria-pressed:bg-indigo-50 aria-pressed:font-extrabold aria-pressed:text-indigo-800 sm:px-3 sm:text-sm"
                  >
                    {item ?? `${area} 전체`}
                  </button>
                ))}
              </div>
            )}
            <input
              type="search"
              aria-label="예시 검색"
              value={selection.query ?? ''}
              onChange={e => changeFilters({ ...selection, query: e.target.value })}
              placeholder="예시 검색 · 예) 발표 긴장"
              className="min-w-0 rounded-lg border border-base-300 px-3 py-2 text-sm text-base-content focus:border-indigo-400"
            />
            <button type="button" onClick={() => changeFilters({})} className="work-button">
              초기화
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <div role="group" aria-label="관찰 유형" className="hidden gap-1.5 lg:flex">
              {(Object.keys(typeLabels) as Array<BehaviorObservationType | 'all'>).map(type => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={(selection.type ?? 'all') === type}
                  onClick={() => changeFilters({ ...selection, type })}
                  className="min-h-9 rounded-lg border border-base-300 bg-white px-2 py-1.5 text-xs font-bold text-base-content-secondary transition-colors hover:bg-base-200 aria-pressed:border-slate-500 aria-pressed:bg-slate-100 aria-pressed:text-slate-900 lg:px-3"
                >
                  {typeLabels[type]}
                </button>
              ))}
            </div>
            <div className="grid w-full grid-cols-3 gap-1.5 sm:w-[24rem] lg:w-[19rem] lg:grid-cols-2">
              <OptionSelect
                label="관찰 유형"
                value={selection.type ?? 'all'}
                options={Object.entries(typeLabels).map(([value, text]) => ({ value, text }))}
                onChange={value => changeFilters({ ...selection, type: value as BehaviorExampleFilters['type'] })}
                className="!gap-1 !px-2 !text-sm lg:!hidden"
              />
              {filters.map(({ key, label, options }) => (
                <OptionSelect
                  key={key}
                  label={label}
                  value={selection[key] ?? ''}
                  options={options}
                  onChange={value => changeFilters({ ...selection, [key]: value })}
                  className="!gap-1 !px-2 !text-sm"
                />
              ))}
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span role="status" className="text-xs font-semibold text-base-content-secondary">
                <strong className="text-indigo-700">{results.length}</strong> / {BEHAVIOR_RECORD_EXAMPLES.length}개
              </span>
              <button
                type="button"
                onClick={shuffle}
                disabled={results.length < 2}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold text-indigo-700 hover:enabled:bg-indigo-50 disabled:text-base-content-secondary disabled:opacity-60"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <path d="M3 6h2c5 0 9 12 14 12h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3" />
                </svg>
                예시 섞기
              </button>
            </div>
          </div>
        </div>

        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-base-50 p-3 sm:px-5 sm:py-4 [@media(max-height:660px)]:flex-none [@media(max-height:660px)]:overflow-visible">
          {results.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 min-[880px]:grid-cols-2 xl:grid-cols-3">
              {results.map(({ example, traitGroups }) => (
                <button
                  key={example.id}
                  type="button"
                  onClick={() => onApply(example)}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-base-300 bg-white p-3.5 text-left transition-colors hover:border-indigo-300 focus-visible:border-indigo-300 active:bg-indigo-50 [content-visibility:auto] [contain-intrinsic-height:auto_240px]"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-base-content-secondary">
                    <span className={`rounded-md border px-2 py-0.5 font-bold ${typeClasses[example.observationType]}`}>
                      {typeLabels[example.observationType]}
                    </span>
                    <span className="text-indigo-700">{example.area} · {example.category}</span>
                    <span>{example.context}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-base-content">{example.title}</h3>
                  <p className="text-sm leading-relaxed text-base-content">{example.content}</p>
                  <p className="w-full border-t border-base-200 pt-1.5 text-xs leading-relaxed text-base-content-secondary">
                    <span className="mr-1.5 font-bold">지도·후속</span>{example.followUp}
                  </p>
                  <div className="mt-auto flex w-full flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs font-semibold text-base-content-secondary">
                    {traitGroups.map(item => (
                      <span key={item} className={item === selection.traitGroup ? 'font-extrabold text-indigo-700' : ''}>{item}</span>
                    ))}
                    <span className="ml-auto font-bold text-indigo-700">입력칸에 넣기</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex h-full min-h-[8rem] flex-col items-center justify-center text-center text-base-content-secondary">
              <p className="text-sm font-bold">조건에 맞는 예시 기록이 없습니다.</p>
              <p className="mt-1 text-xs">검색어나 선택한 조건을 줄여 보세요.</p>
            </div>
          )}
        </div>
        </>}
      </div>
    </div>
  );
};

export default BehaviorRecordHelperModal;
