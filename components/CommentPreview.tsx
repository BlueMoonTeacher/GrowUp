import React, { useLayoutEffect, useMemo, useState } from 'react';
import type { EvaluationRecord, Student } from '../types';
import { useModal } from '../context/ModalContext';
import { loadPhrases, loadSubjectComments, saveComposedSubjects, type CommentScope } from '../services/commentStore';
import type { SubjectDomains } from '../services/phraseBatch';
import { gradeLabels, lengthChoices, type Bank, type Length } from '../utils/commentComposer';
import { activeCommon, alternateLine, composeClass, emptyPreview, makeCandidates, previewRows, toggle,
    type Line, type Preferences, type PreviewState } from '../utils/commentPreview';
import type { Status } from './CommentStudio';
import ComposeSubjectsDialog, { compositionChanged } from './ComposeSubjectsDialog';
import { StudentNumber } from './StudentNumber';
import { CommentField } from './CommentField';
import { CommentFormat, ObservationComment } from './ObservationComment';
import { OptionSelect } from './SubjectSelect';

interface PreviewProps {
    scope: CommentScope;
    subjects: SubjectDomains;
    subject: string;
    onSubject: (name: string) => void;
    preferences: Map<string, Preferences>;
    commit: (changed: Map<string, Preferences>) => void;
    banks: Map<string, Bank>;
    setBanks: (next: Map<string, Bank>) => void;
    students: Student[];
    evaluations: Record<string, Record<string, EvaluationRecord>>;
    written: Set<string>;
    setStatus: (status: Status) => void;
    onSaved: (name: string) => void;
}

export default function CommentPreview({
    scope, subjects, subject: activeSubject, onSubject, preferences, commit, banks, setBanks,
    students, evaluations, written, setStatus, onSaved
}: PreviewProps) {
    const {showConfirm, showAlert, showToast} = useModal();
    const [pending, setPending] = useState<'load' | 'save' | null>(null);
    const [picker, setPicker] = useState(false);
    const [showEvidence, setShowEvidence] = useState(false);
    const [chosen, setNames] = useState([scope.subject]);
    const [protectedIds, setProtectedIds] = useState(() => new Map([[scope.subject, written]]));
    const [storedSessions, setSessions] = useState(new Map<string, PreviewState>());
    const combined = preferences.get(scope.subject)!.combined;
    const [previousScope, setPreviousScope] = useState(combined);
    const sessions = combined === previousScope ? storedSessions : new Map<string, PreviewState>();
    const names = useMemo(() => {
        const kept = chosen.filter(name => subjects.has(name));
        return kept.length ? kept : [scope.subject];
    }, [chosen, subjects, scope.subject]);
    const subject = names.includes(activeSubject) ? activeSubject : names[0];
    const busy = !!pending || picker;
    const edited = [...sessions].filter(([, state]) => Object.keys(state.edits).length ||
        Object.values(state.observations ?? {}).some(draft => draft.text.trim())).map(([name]) => name);
    const dirty = !!edited.length;
    useLayoutEffect(() => setStatus({dirty, busy}), [dirty, busy, setStatus]);

    // The parent confirms discarding unsaved edits before changing semester scope.
    // Keep subjects that are still available, but never reuse lines from the old scope.
    useLayoutEffect(() => {
        if (previousScope !== combined) {
            setPreviousScope(combined);
            setSessions(new Map());
            setNames(names);
        }
        if (subject !== activeSubject) onSubject(subject);
    }, [combined, previousScope, names, subject, activeSubject, onSubject]);

    const domains = subjects.get(subject)!;
    const prefs = preferences.get(subject)!;
    const bank = banks.get(subject)!;
    const current = sessions.get(subject) ?? emptyPreview();
    const {seed, edits} = current;
    const patch = (changes: Partial<PreviewState>) =>
        setSessions(prev => new Map(prev).set(subject, {...(prev.get(subject) ?? emptyPreview()), ...changes}));

    // Reuse ranked evidence while typing. Manual edits and student checks only change preview rows.
    const seeds = JSON.stringify(names.map(name => sessions.get(name)?.seed ?? 0));
    const candidates = useMemo(() => {
        const offsets = JSON.parse(seeds) as number[];
        return names.flatMap((name, index) => {
            const groups = subjects.get(name);
            if (!groups) return [];
            const config = preferences.get(name)!;
            const items = [...groups.values()].flat().filter(a => !config.omitted.includes(a.id));
            const available = students.filter(s => !protectedIds.get(name)?.has(s.id));
            const choices = makeCandidates(items, available, evaluations, banks.get(name)!, config.length, offsets[index]);
            const common = activeCommon(groups, config);
            const proposals = composeClass(choices, common, config.count, offsets[index]);
            return [{name, items, choices, proposals, common, count: config.count}];
        });
    }, [names, subjects, preferences, students, evaluations, protectedIds, banks, seeds]);
    const previews = candidates.map(course => {
        const state = sessions.get(course.name) ?? emptyPreview();
        const rows = previewRows(course.choices, course.common, course.count, state, course.proposals);
        const selected = rows.filter(r => r.selected);
        return {...course, rows, selected};
    });
    const active = previews.find(p => p.name === subject) ?? previews[0];
    const {items, common, rows, selected} = active;
    const multiple = previews.length > 1;
    const ready = rows.filter(row => row.ready);
    const awaiting = rows.filter(row => row.observation.enabled && !row.ready).length;
    const allChecked = selected.length === ready.length && !!ready.length;
    const total = previews.reduce((sum, p) => sum + p.selected.length, 0);

    const openPicker = async () => {
        if (busy) return;
        setPending('load');
        try {
            const ids = new Set(students.map(s => s.id));
            const next = new Map(protectedIds);
            await Promise.all([...subjects.keys()].filter(name => !next.has(name)).map(async name => {
                const existing = await loadSubjectComments({...scope, subject: name}, ids);
                next.set(name, new Set(Object.keys(existing)));
            }));
            setProtectedIds(next);
            setPicker(true);
        } catch {
            await showAlert('과목별 작성 현황을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.');
        } finally { setPending(null); }
    };

    const applySubjects = async (selection: Map<string, Preferences>) => {
        const next = [...selection.keys()];
        const loaded = new Map(banks);
        await Promise.all(next.filter(name => !loaded.has(name)).map(async name => {
            loaded.set(name, await loadPhrases({...scope, subject: name}));
        }));
        const retained = new Map<string, PreviewState>();
        for (const [name, config] of selection) {
            const prior = sessions.get(name);
            if (!prior) continue;
            if (!compositionChanged(preferences.get(name)!, config)) retained.set(name, prior);
            else retained.set(name, {...emptyPreview(), checked: uncheckedOnly(prior)});
        }
        setBanks(loaded);
        setNames(next);
        commit(selection);
        setSessions(retained);
        if (!selection.has(subject)) onSubject(next[0]);
        setPicker(false);
    };

    const uncheckedOnly = (state: PreviewState) => Object.fromEntries(Object.entries(state.checked).filter(([, v]) => !v));
    const change = async (changes: Partial<Preferences>, reroll = false) => {
        const resetScope = changes.omitted !== undefined;
        const resetEdits = !!Object.keys(edits).length || (resetScope && edited.includes(subject));
        if (busy || (resetEdits && !await showConfirm(resetScope
            ? subject + '에서 직접 작성한 내용과 관찰 평어를 초기화하고 평가 요소를 바꿀까요?'
            : subject + '에서 직접 수정한 일반 평어를 초기화하고 다시 조합할까요? 관찰 평어는 유지합니다.'))) return;
        if (reroll) {
            const next = makeCandidates(items, rows.map(r => r.student), evaluations, bank, prefs.length, seed + 1);
            const proposed = composeClass(next, common, prefs.count, seed + 1);
            if (!resetEdits && proposed.every(({lines}, i) => rows[i].observation.enabled ||
                (lines.length === rows[i].lines.length && lines.every((line, j) =>
                    line.domain === rows[i].lines[j].domain && line.text === rows[i].lines[j].text)))) {
                showToast('다른 표현이 없습니다. 자료실에서 같은 수준의 문장을 더 추가해 주세요.');
                return;
            }
        } else commit(new Map([[subject, {...prefs, ...changes}]]));
        patch({seed: reroll ? seed + 1 : 0, edits: {}, checked: uncheckedOnly(current),
            observations: resetScope ? undefined : current.observations});
    };

    const save = async () => {
        if (busy || !total) return;
        const targets = previews.filter(p => p.selected.length);
        const ignored = previews.reduce((sum, p) => sum + p.rows.filter(r =>
            (sessions.get(p.name)?.edits[r.student.id] && (!r.selected || r.observation.enabled)) ||
            (r.observation.text.trim() && (!r.selected || !r.observation.enabled))).length, 0);
        const incomplete = previews.reduce((sum, p) => sum + p.rows.filter(r => r.observation.enabled && !r.ready).length, 0);
        const review = targets.reduce((sum, p) => sum + p.selected.filter(r => r.review).length, 0);
        const message = [
            multiple ? scope.semester + '학기 평어 ' + total + '건을 저장할까요?' :
                scope.semester + '학기 ' + subject + ' 평어를 미작성 학생 ' + total + '명에게 저장할까요?',
            multiple && targets.map(p => p.name + ' ' + p.selected.length + '명').join(' · '),
            review ? '확인이 필요한 평어 ' + review + '건이 포함됩니다.' : '',
            incomplete ? '관찰 내용을 입력하지 않은 ' + incomplete + '건은 미작성으로 남습니다.' : '',
            ignored ? '현재 선택에서 빠진 수정안 ' + ignored + '건은 저장 후 사라집니다.' : '',
            '이미 작성된 평어는 그대로 유지합니다.',
        ].filter(Boolean).join('\n');
        if (!await showConfirm(message, '교과평어 저장', '저장')) return;
        setPending('save');
        try {
            const {saved, skipped, failed} = await saveComposedSubjects(scope, new Map(targets.map(p => [p.name, p.selected])));
            const done = [...saved.values()].flat().length;
            const blocked = [...skipped.values()].flat().length;
            const unit = multiple ? '건' : '명';
            const summary = done + unit + ' 저장했습니다.' + (blocked ?
                ' 이미 작성했거나 다른 학년도의 기록이 있는 ' + blocked + unit + '은 그대로 두었습니다.' : '');
            if (failed.length) {
                const protectedNext = new Map(protectedIds);
                const pendingNext = new Map(sessions);
                for (const {name} of targets) {
                    if (failed.includes(name)) continue;
                    const finished = [...(saved.get(name) ?? []), ...(skipped.get(name) ?? [])];
                    protectedNext.set(name, new Set([...(protectedNext.get(name) ?? []), ...finished]));
                    const state = pendingNext.get(name);
                    if (state) {
                        const edits = {...state.edits};
                        const observations = {...state.observations};
                        finished.forEach(id => { delete edits[id]; delete observations[id]; });
                        pendingNext.set(name, {...state, edits, observations});
                    }
                }
                setSessions(pendingNext);
                setProtectedIds(protectedNext);
                onSubject(failed[0]);
                await showAlert((done || blocked ? summary + '\n' : '') + failed.join(', ') +
                    ' 평어를 저장하지 못했습니다. 미리보기를 유지했으니 연결을 확인한 뒤 다시 시도해 주세요.');
                return;
            }
            if (blocked) await showAlert(summary);
            else showToast(total + unit + '의 교과평어를 저장했습니다.');
            onSaved(subject);
        } finally { setPending(null); }
    };

    return <div className="studio-layout">
        <aside className="studio-side" key={subject}>
            <h3>문장 수</h3>
            <div className="ev-semester" role="group" aria-label="문장 수">
                {[1, 2, 3, 4].map(n => <button key={n} disabled={busy} aria-pressed={prefs.count === n}
                    onClick={() => n !== prefs.count && change({count: n, common: common.slice(0, n)})}>{n}문장</button>)}
            </div>
            <h3>문장 길이</h3>
            <OptionSelect label="문장 길이" options={lengthChoices} value={prefs.length} disabled={busy}
                onChange={length => change({length: length as Length})} />
            <h3>공통 영역 <small>{common.length} / {prefs.count}</small></h3>
            <p>선택한 영역을 먼저 넣고, 나머지는 학생별 강점으로 채웁니다.</p>
            <div className="studio-domains">
                {[...domains].map(([name, items]) => {
                    const included = items.filter(a => !prefs.omitted.includes(a.id));
                    const pinned = common.includes(name);
                    return <div key={name}>
                        <label className="review-check">
                            <input type="checkbox" checked={pinned} aria-label={name + ' 공통 영역'}
                                disabled={busy || !included.length || (!pinned && common.length >= prefs.count)}
                                onChange={() => change({common: toggle(common, name)})} />
                            {name}
                        </label>
                        <details className="studio-evidence">
                            <summary>평가 요소 {included.length}/{items.length}</summary>
                            <div className="studio-elements">
                                {items.map(a => <label key={a.id}>
                                    <input type="checkbox" checked={!prefs.omitted.includes(a.id)} disabled={busy}
                                        onChange={e => change({omitted: toggle(prefs.omitted, a.id),
                                            common: !e.target.checked && included.length === 1 ? common.filter(n => n !== name) : common})} />
                                    <span>{combined && a.semester + '학기 '}{a.evaluationElement || a.achievementStandard}</span>
                                </label>)}
                            </div>
                        </details>
                    </div>;
                })}
            </div>
            <details className="studio-evidence">
                <summary>조합 기준</summary>
                <p>한 학생의 문장마다 끝맺음이 다르도록 고릅니다. 성취 수준이 같은 영역은 학생별로 고르게 조합합니다.</p>
                <p>평가 결과 중 ‘노력요함’이 2개 이상이고 절반 이상이면 관찰 중심으로 열립니다. 학생별로 형식을 바꿀 수 있습니다.</p>
                <p>관찰 중심은 문장 수와 공통 영역 설정을 적용하지 않고, 직접 선택하거나 입력한 평어만 저장합니다.</p>
                <p>영역 안의 모든 평가를 종합합니다. 평가 요소를 펼치면 반영할 항목을 고를 수 있습니다.</p>
                <p>미입력·미실시는 제외합니다. 자료실에서 선택한 길이에 가까운 문장을 우선 사용하고, 문장이 없으면 평가 기준을 활용합니다. 근거가 부족한 영역은 건너뜁니다.</p>
            </details>
        </aside>
        <section className="studio-sheet">
            <div className="studio-bar preview-bar">
                <h3>미리보기 <small>미작성 {rows.length}명</small></h3>
                <button className="work-button" disabled={busy} onClick={openPicker}>
                    {pending === 'load' ? '불러오는 중…' : '과목 선택 조합'}
                </button>
                <button className="work-button" disabled={busy || !rows.some(r => !r.observation.enabled && r.choices.length)}
                    onClick={() => change({}, true)}>다시 조합</button>
                <button className="work-primary" disabled={busy || !total} onClick={save}>
                    {pending === 'save' ? '저장 중…' : total + (multiple ? '건 저장' : '명 저장')}
                </button>
            </div>
            {(multiple || subject !== scope.subject) && <div className="compose-switch">
                <OptionSelect label="미리보기 과목" value={subject} subjectColors disabled={busy}
                    options={previews.map(p => ({
                        value: p.name, text: p.name,
                        detail: p.count + '문장 · ' + (p.common.join(', ') || '자동 선택') + ' · 저장 대상 ' + p.selected.length + '명'
                    }))} onChange={onSubject} />
                <span>현재 과목 <b>{selected.length}명</b></span>
                <strong>{previews.length}과목 합계 {total}건</strong>
            </div>}
            <div className="comment-note studio-notice">
                <label className="review-check"><input type="checkbox" disabled={busy || !ready.length} checked={allChecked}
                    ref={input => {if (input) input.indeterminate = !allChecked && !!selected.length;}}
                    onChange={e => {
                        const value = e.target.checked;
                        patch({checked: Object.fromEntries(ready.map(r => [r.student.id, value]))});
                    }} />전체 선택</label>
                <span>기작성 {students.length - rows.length}명 제외 · 이 기기에서 조합
                    {awaiting > 0 && ' · 관찰 입력 대기 ' + awaiting + '명'}
                    {combined && ' · ' + scope.semester + '학기에 저장'}</span>
                <label className="review-check preview-evidence-toggle">
                    <input type="checkbox" checked={showEvidence}
                        onChange={e => setShowEvidence(e.target.checked)} />평가 근거 보기
                </label>
            </div>
            <div className="studio-scroll" key={subject + combined}>
                {!rows.length && <div className="ev-empty">모든 학생의 평어를 작성했습니다.</div>}
                {rows.map(({student, choices, lines, comment, ready, selected, review, missing, short, evidence, observation}) => {
                    const {id, name, number} = student;
                    const title = number + '번 ' + name.hangul;
                    const changeObservation = (enabled: boolean, text = observation.text) => {
                        const checked = {...current.checked};
                        // A check on an observation is not approval of a generated replacement.
                        if (enabled !== observation.enabled && checked[id]) delete checked[id];
                        patch({checked, observations: {...current.observations, [id]: {enabled, text}}});
                    };
                    const edit = (index: number, value: Line) => {
                        const updated = lines.map((l, i) => i === index ? value : l);
                        patch({edits: {...edits, [id]: updated}});
                    };
                    return <article key={id} className="preview-row" aria-label={title}>
                        <div className="preview-head">
                            <label className="review-check"><input type="checkbox" checked={selected} disabled={busy || !ready}
                                aria-label={title + ' 저장 대상'} onChange={() => patch({checked: {...current.checked, [id]: !selected}})}/>
                                <StudentNumber student={student} />{name.hangul}</label>
                            {lines.length > 0 && <span>{lines.length}문장 · {comment.length}자</span>}
                            {review && !!lines.length && <strong>확인 필요</strong>}
                            {missing.length > 0 && !!lines.length && <span>공통 영역 미반영 · {missing.join(', ')}</span>}
                            {short && lines.length > 0 && <span>사용 가능한 영역 {lines.length}개</span>}
                            {observation.enabled && <span>{ready ? comment.length + '자' : '관찰 입력 대기'}</span>}
                            {edits[id] && !observation.enabled && <button className="studio-link" disabled={busy}
                                onClick={() => {const next = {...edits}; delete next[id]; patch({edits: next});}}>원래 조합</button>}
                            {!!evidence.length && <CommentFormat title={title} active={observation.enabled}
                                regular="일반 조합" busy={busy} onChange={enabled => changeObservation(enabled)}/>}
                        </div>
                        {observation.enabled ? <ObservationComment key={subject + id} title={title} evidence={evidence}
                            text={observation.text} onChange={value => changeObservation(true, value)} busy={busy}/>
                            : !lines.length && <p>조합할 근거가 없습니다. 입력한 평가 결과와 자료실 문장, 평가 기준을 확인하세요.</p>}
                        {lines.map((line, i) => {
                            const choice = choices.find(c => c.domain === line.domain)!;
                            const {variants, evidence, fallback} = choice;
                            const label = title + ' ' + (i + 1) + '번째 문장';
                            const next = alternateLine(choice, lines, i).text;
                            return <div key={i} className="preview-line">
                                <OptionSelect className="ev-select" menuClassName="ev-options" label={label + ' 영역'}
                                    value={line.domain} disabled={busy || choices.length === lines.length}
                                    options={choices.map(c => ({value: c.domain, text: c.domain,
                                        disabled: c !== choice && lines.some(l => l.domain === c.domain)}))}
                                    onChange={value => edit(i, alternateLine(choices.find(c => c.domain === value)!, lines, i))} />
                                <CommentField rows={1} aria-label={label} value={line.text} readOnly={busy}
                                    onChange={e => edit(i, {...line, text: e.target.value})} />
                                {next !== line.text && <button className="studio-link" disabled={busy}
                                    aria-label={label + (variants.length > 1 ? ' 다른 표현' : ' 원문 복원')}
                                    onClick={() => edit(i, {...line, text: next})}>
                                    {variants.length > 1 ? '다른 표현' : '원문 복원'}
                                </button>}
                                {showEvidence && <details className="studio-evidence">
                                    <summary>{fallback ? '평가 기준 활용' : '자료실 활용'} · {evidence.map(e => gradeLabels[e.level]).join(' · ')}</summary>
                                    {evidence.map(({item, level}) => <p key={item.id}>
                                        <b>{item.semester}학기 {item.evaluationElement} · {gradeLabels[level]}</b>
                                        {item.criteria?.[level] && <><br />{item.criteria[level]}</>}
                                    </p>)}
                                </details>}
                            </div>;
                        })}
                    </article>;
                })}
            </div>
        </section>
        {picker && <ComposeSubjectsDialog subjects={subjects} semester={scope.semester} combined={combined}
            preferences={preferences} selected={names} edited={edited}
            blank={new Map([...subjects.keys()].map(name => [name, students.length - protectedIds.get(name)!.size]))}
            onCancel={() => setPicker(false)} onApply={applySubjects} />}
    </div>;
}
