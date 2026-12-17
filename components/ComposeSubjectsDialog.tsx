import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import type { SubjectDomains } from '../services/phraseBatch';
import { activeCommon, toggle, type Preferences } from '../utils/commentPreview';
import { subjectStyle } from '../utils/subjectColors';
import { SubjectSettingsContext } from './SubjectSelect';
import './PhraseBatchDialog.css';
import './ComposeSubjectsDialog.css';

interface Props {
    semester: string;
    combined: boolean;
    subjects: SubjectDomains;
    preferences: Map<string, Preferences>;
    blank: Map<string, number>;
    selected: string[];
    edited: string[];
    onCancel: () => void;
    onApply: (selection: Map<string, Preferences>) => Promise<void>;
}

export function compositionChanged(before: Preferences, after: Preferences) {
    return before.count !== after.count || JSON.stringify(before.common) !== JSON.stringify(after.common);
}

export default function ComposeSubjectsDialog({
    semester, combined, subjects, preferences, blank, selected, edited, onCancel, onApply,
}: Props) {
    const colors = React.useContext(SubjectSettingsContext);
    const title = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const available = [...subjects.keys()].filter(name => blank.get(name));
    const [names, setNames] = useState(() => selected.filter(name => available.includes(name)));
    const [expanded, setExpanded] = useState<string | null>(null);
    const [draft, setDraft] = useState(preferences);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);
    const [acknowledged, setAcknowledged] = useState(false);
    const reset = edited.filter(name => !names.includes(name) || compositionChanged(preferences.get(name)!, draft.get(name)!));
    const all = !!available.length && names.length === available.length;
    const count = names.reduce((n, name) => n + (blank.get(name) || 0), 0);
    const update = (name: string, patch: Partial<Preferences>) => {
        setDraft(prev => new Map(prev).set(name, {...prev.get(name)!, ...patch}));
        setAcknowledged(false);
    };
    const select = (next: string[]) => {
        setNames(next);
        setAcknowledged(false);
        if (expanded && !next.includes(expanded)) setExpanded(null);
    };
    useLayoutEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);

    const apply = async () => {
        if (pending || !count || (reset.length && !acknowledged)) return;
        setPending(true);
        setError(false);
        try {
            const order = available.filter(name => names.includes(name));
            await onApply(new Map(order.map(name => [name, draft.get(name)!])));
        } catch {
            setError(true);
            setPending(false);
        }
    };

    return <dialog className="phrase-batch compose-picker" ref={dialog} aria-labelledby={title}
        onCancel={e => {e.preventDefault(); if (!pending) onCancel();}}>
        <header>
            <h2 id={title}>과목 선택 조합</h2>
            <p>{combined ? '1·2학기 통합' : semester + '학기 평가'} · {semester}학기에 저장 · AI 호출 없음</p>
        </header>
        <div className="phrase-price">
            <label className="review-check">
                <input type="checkbox" checked={all} disabled={pending || !available.length}
                    ref={el => { if (el) el.indeterminate = !!names.length && !all; }}
                    onChange={e => select(e.target.checked ? available : [])} />
                전체 선택
            </label>
            <strong aria-live="polite">{names.length}과목 · 미작성 {count}건</strong>
        </div>
        <div className="phrase-body">
            <p>과목을 체크한 뒤 조합 설정에서 문장 수와 공통 영역을 고르세요. 남는 문장은 학생별 강점 영역에서 채웁니다.</p>
            <div className="compose-course-row phrase-head">
                <span>과목</span><span>미작성</span><span>문장 수</span><span>공통 영역</span><span>조합 설정</span>
            </div>
            {[...subjects].map(([name, domains]) => {
                const enabled = !!blank.get(name);
                const checked = names.includes(name);
                const config = draft.get(name)!;
                const common = activeCommon(domains, config);
                const open = expanded === name;
                return <section className="compose-course" key={name} data-checked={checked}>
                    <div className="compose-course-row">
                        <label className="review-check">
                            <input type="checkbox" checked={checked} disabled={pending || !enabled} aria-label={name}
                                onChange={() => select(toggle(names, name))}/>
                            <b style={subjectStyle(name, colors)}>{name}</b>
                        </label>
                        <span>{enabled ? blank.get(name) + '명' : '완료'}</span>
                        <span>{config.count}문장</span>
                        <span>{common.join(', ') || '자동 선택'}</span>
                        <button className="studio-link" disabled={pending || !checked} aria-label={name + ' 조합 설정'}
                            aria-expanded={open} onClick={() => setExpanded(open ? null : name)}>
                            {open ? '접기' : '설정'}
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="ev-icon"><path d="m6 9 6 6 6-6"/></svg>
                        </button>
                    </div>
                    {open && <div className="compose-settings">
                        <strong>문장 수</strong>
                        <div className="ev-semester" role="group" aria-label={name + ' 문장 수'}>
                            {[1, 2, 3, 4].map(n => <button key={n} disabled={pending} aria-pressed={config.count === n}
                                onClick={() => update(name, {count: n, common: common.slice(0, n)})}>{n}문장</button>)}
                        </div>
                        <strong>공통 영역 <small>{common.length} / {config.count}</small></strong>
                        <div className="compose-pins">
                            {[...domains].map(([domain, items]) => {
                                const pinned = common.includes(domain);
                                const excluded = items.every(item => config.omitted.includes(item.id));
                                return <label className="review-check" key={domain}>
                                    <input type="checkbox" checked={pinned} aria-label={name + ' ' + domain + ' 공통 영역'}
                                        disabled={pending || excluded || (!pinned && common.length >= config.count)}
                                        onChange={() => update(name, {common: toggle(common, domain)})} />
                                    {domain}{excluded && ' (제외)'}
                                </label>;
                            })}
                        </div>
                        {domains.size < config.count && <p>평가한 영역이 {domains.size}개여서 최대 {domains.size}문장으로 조합합니다.</p>}
                    </div>}
                </section>;
            })}
        </div>
        <footer>
            {error && <p role="alert">자료실을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.</p>}
            {!!reset.length && <label className="review-check">
                <input type="checkbox" checked={acknowledged} disabled={pending}
                    onChange={e => setAcknowledged(e.target.checked)}/>
                {reset.join(', ')}에서 직접 수정한 미리보기를 초기화합니다.
            </label>}
            <div className="phrase-actions">
                <button className="work-button" disabled={pending} onClick={onCancel}>취소</button>
                <button className="work-primary" disabled={pending || !count || (!!reset.length && !acknowledged)}
                    onClick={apply}>{pending ? '조합 중…' : '미리보기'}</button>
            </div>
        </footer>
    </dialog>;
}
