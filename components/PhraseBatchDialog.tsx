import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import type { AppSettings } from '../App';
import type { Assessment } from '../types';
import { aiModelLabel, formatWon } from '../constants/aiModels.js';
import { generatePhraseLibrary } from '../services/geminiService';
import { selectedRequests, summarizeRequests, type PhraseRequest, type PhraseResult } from '../services/phraseBatch';
import { hasModelKey, resolveTaskModel } from '../utils/aiSettings';
import { gradeLabels, lengthChoices, type Grade, type Length } from '../utils/commentComposer';
import { subjectStyle } from '../utils/subjectColors';
import { SubjectSettingsContext } from './SubjectSelect';
import './PhraseBatchDialog.css';

export function PhrasePlanDetails({items}: {items: Assessment[]}) {
    return <>{items.map((a, i) => <div key={a.id}>
        <b>{i + 1}. {a.evaluationElement}</b>
        <p>{a.achievementStandard}</p>
        {(Object.keys(gradeLabels) as Grade[]).map(g => <p key={g}>{gradeLabels[g]} · {a.criteria?.[g] || '기준 없음'}</p>)}
    </div>)}</>;
}

type Phase = 'ready' | 'running' | 'stopping' | 'paused' | 'failed' | 'done';

interface BatchProps {
    subject: string;
    multiple: boolean;
    semester: string;
    settings: AppSettings;
    length: Length;
    requests: PhraseRequest[];
    onResult: (items: Assessment[], result: PhraseResult) => void;
    onClose: (first?: PhraseRequest) => void;
}

function DomainRows({jobs}: {jobs: PhraseRequest[]}) {
    const groups = new Map<string, PhraseRequest[]>();
    for (const job of jobs) {
        if (!groups.has(job.domain)) groups.set(job.domain, []);
        groups.get(job.domain)!.push(job);
    }
    return <>
        <div className="phrase-columns phrase-head">
            <span>영역 · 평가 계획</span><span>예문</span><span>요청</span><span>예상 비용</span>
        </div>
        {[...groups].map(([name, parts]) => {
            const sets = parts.filter(job => job.batchIndex === 0);
            const items = sets.flatMap(job => job.items);
            const summary = summarizeRequests(parts);
            return <details key={name} className="phrase-domain">
                <summary className="phrase-columns">
                    <span><b>{name}</b><small>요소 {items.length}개{sets.length > 1 ? ' · 개별 생성' : ''}</small></span>
                    <span>{summary.sentenceCount}개</span><span>{summary.calls}회</span><span>{formatWon(summary.cost)}</span>
                </summary>
                <div className="studio-evidence"><PhrasePlanDetails items={items} /></div>
            </details>;
        })}
    </>;
}

function SubjectRow({name, jobs, checked, locked, toggle}: {
    name: string; jobs: PhraseRequest[]; checked: boolean; locked: boolean; toggle: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const colors = React.useContext(SubjectSettingsContext);
    const summary = summarizeRequests(jobs);
    const domains = new Set(jobs.map(job => job.domain));
    return <div className="phrase-course" data-checked={checked && !!jobs.length}>
        <div className="phrase-course-row">
            <label className="review-check">
                <input aria-label={name} type="checkbox" disabled={locked} checked={checked} onChange={toggle} />
                <b style={subjectStyle(name, colors)}>{name}</b>
            </label>
            <button type="button" disabled={!jobs.length} aria-expanded={expanded && !!jobs.length}
                aria-label={name + ' 영역별 비용과 평가 계획'} onClick={() => setExpanded(v => !v)}>
                {jobs.length ? domains.size + '개 영역' : '완성됨'}
                {!!jobs.length && <svg aria-hidden="true" viewBox="0 0 24 24" className="ev-icon"><path d="m6 9 6 6 6-6"/></svg>}
            </button>
            <span>{summary.sentenceCount}개</span><span>{summary.calls}회</span>
            <strong>{formatWon(summary.cost)}</strong>
        </div>
        {expanded && !!jobs.length && <div className="phrase-breakdown"><DomainRows jobs={jobs} /></div>}
    </div>;
}

export default function PhraseBatchDialog({subject, multiple, semester, settings, length, requests, onResult, onClose}: BatchProps) {
    const title = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const active = useRef(false);
    const running = useRef(false);
    const stop = useRef(false);
    const [phase, setPhase] = useState<Phase>('ready');
    const [completed, setCompleted] = useState(0);
    const [error, setError] = useState('');
    const [skip, setSkip] = useState(false);
    const model = resolveTaskModel(settings, 'subject');
    const keyReady = hasModelKey(settings, model);
    const [selected, setSelected] = useState(() => new Set([subject]));
    const tasks = selectedRequests(requests, selected, skip);
    const total = summarizeRequests(tasks);
    const remaining = summarizeRequests(tasks.slice(completed));
    const current = tasks[completed];
    const busy = phase === 'running' || phase === 'stopping';
    const courses = new Map<string, PhraseRequest[]>();
    for (const job of requests) {
        if (!courses.has(job.subject)) courses.set(job.subject, []);
        if (!skip || !job.complete) courses.get(job.subject)!.push(job);
    }
    const scheduled = [...courses].filter(([name, jobs]) => selected.has(name) && jobs.length);
    const domainCount = scheduled.reduce((n, [, jobs]) => n + new Set(jobs.map(job => job.domain)).size, 0);
    const switchSubject = (name: string) => setSelected(prev => {
        const next = new Set(prev);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        return next;
    });
    const missing = tasks.find(job => job.items.some(a => !a.evaluationElement?.trim() && !a.achievementStandard?.trim()));

    useLayoutEffect(() => {
        const el = dialog.current!;
        active.current = true;
        el.showModal();
        return () => {
            active.current = false;
            el.close();
        };
    }, []);

    const close = () => {
        if (!running.current) onClose(completed ? tasks[0] : undefined);
    };

    const start = async () => {
        if (running.current || !keyReady || !current || missing) return;
        running.current = true;
        stop.current = false;
        setPhase('running');
        setError('');
        try {
            for (let i = completed; i < tasks.length; i++) {
                if (!active.current) return;
                if (stop.current) { setPhase('paused'); return; }
                const {items, batchIndex} = tasks[i];
                const result = await generatePhraseLibrary(items, settings, length, batchIndex);
                if (!active.current) return;
                onResult(items, result);
                setCompleted(i + 1);
            }
            setPhase('done');
        } catch (e) {
            if (!active.current) return;
            setError(e instanceof Error ? e.message : 'AI 연결을 확인해 주세요.');
            setPhase('failed');
        } finally {
            running.current = false;
        }
    };

    const interrupt = () => {
        stop.current = true;
        setPhase('stopping');
    };

    return <dialog ref={dialog} aria-labelledby={title} className={'phrase-batch' + (multiple ? ' phrase-subjects' : '')}
        onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
        <header>
            <h2 id={title}>{multiple ? '과목 선택 생성' : subject + ' 전체 영역 생성'}</h2>
            <p>{semester} · {aiModelLabel(model)} · {lengthChoices.find(l => l.value === length)?.text}</p>
        </header>
        <div className="phrase-price" aria-live="polite">
            <div>
                <strong>예상 총비용</strong>
                <span>{multiple && scheduled.length + '과목 · '}{domainCount}개 영역 · 예문 {total.sentenceCount}개 · {total.calls}회 요청</span>
            </div>
            <b>{formatWon(total.cost)}</b>
        </div>
        <div className="phrase-body">
            {phase === 'ready' && <div className="phrase-filters">
                {multiple && <label className="review-check">
                    <input type="checkbox" checked={selected.size === courses.size}
                        ref={el => { if (el) el.indeterminate = selected.size > 0 && selected.size < courses.size; }}
                        onChange={e => setSelected(e.target.checked ? new Set(courses.keys()) : new Set())}/>
                    전체 선택
                </label>}
                {requests.some(job => job.complete) && <label className="review-check">
                    <input type="checkbox" checked={skip} onChange={e => setSkip(e.target.checked)} />
                    모든 수준에 예문이 있는 항목 제외
                </label>}
            </div>}
            {multiple ? <>
                <div className="phrase-course-row phrase-head">
                    <span>과목</span><span>평가 계획</span><span>예문</span><span>요청</span><span>예상 비용</span>
                </div>
                {(phase === 'ready' ? [...courses] : scheduled).map(([name, jobs]) =>
                    <SubjectRow key={name} name={name} jobs={jobs} checked={selected.has(name)}
                        locked={phase !== 'ready'} toggle={() => switchSubject(name)} />)}
            </> : !!tasks.length && <DomainRows jobs={tasks} />}
            {tasks.length > 0 ? <>
                <p>영역을 펼쳐 AI에 보낼 평가 계획에 개인정보가 없는지 확인하세요. 학생 명단과 실제 평가 결과는 보내지 않습니다.</p>
                <p>수준 조합마다 예문 2개를 추가합니다. 기존 예문은 유지되며, 검토 후 ‘자료실 저장’을 눌러야 반영됩니다.</p>
                <p>1달러 1,400원 기준으로 합산 후 반올림합니다. 실제 사용량과 환율에 따라 달라질 수 있습니다.</p>
            </> : <p>{!selected.size ? '예문을 생성할 과목을 선택하세요.' : '모든 항목에 예문이 있습니다. 더 만들려면 제외 옵션을 해제하세요.'}</p>}
        </div>
        <footer>
            {!keyReady && <p role="alert">AI 설정에서 교과평어용 모델과 API 키를 먼저 등록해 주세요.</p>}
            {missing && <p role="alert">{missing.subject} {missing.domain} 영역의 평가 요소나 성취기준을 먼저 입력해 주세요.</p>}
            {phase === 'ready' && total.cost === null && <p role="alert">이 모델은 단가를 확인할 수 없습니다. 생성하면 비용이 발생할 수 있습니다.</p>}
            {phase !== 'ready' && <div className="phrase-progress" role="status">
                <div>
                    <strong>{phase === 'done' ? '예문 생성 완료' : phase === 'paused' ? '생성 중단' :
                        phase === 'stopping' ? '현재 요청을 마친 뒤 중단합니다' :
                        (multiple ? current?.subject + ' · ' : '') + current?.domain + (phase === 'failed' ? ' 생성 실패' : ' 생성 중…')}</strong>
                    <span>{completed} / {total.calls}회 완료</span>
                </div>
                <progress value={completed} max={total.calls} aria-label="예문 생성 진행률" />
                {error && <p role="alert">{error}</p>}
                {phase === 'done' && <p>영역별 예문을 검토하고 자료실에 저장하세요.</p>}
                {(phase === 'paused' || phase === 'failed') && <>
                    <p>완료한 예문은 초안으로 유지됩니다. 이미 보낸 요청에는 비용이 발생할 수 있습니다.</p>
                    <p>남은 요청 {remaining.calls}회 · 추가 예상 비용 {formatWon(remaining.cost)}</p>
                </>}
            </div>}
            <div className="phrase-actions">
                {busy ? <button className="work-button" disabled={phase === 'stopping'} onClick={interrupt}>중단</button> : <>
                    <button className={phase === 'done' ? 'work-primary' : 'work-button'} onClick={close}>
                        {completed ? '결과 보기' : '취소'}
                    </button>
                    {phase !== 'done' && <button className="work-primary" disabled={!keyReady || !current || !!missing} onClick={start}>
                        {phase === 'ready' ? '생성 시작' : '남은 항목 생성'}
                    </button>}
                </>}
            </div>
        </footer>
    </dialog>;
}
