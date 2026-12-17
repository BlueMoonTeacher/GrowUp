import React, { useLayoutEffect, useMemo, useState } from 'react';
import type { EvaluationRecord, Student } from '../types';
import { useModal } from '../context/ModalContext';
import { saveComments } from '../services/commentStore';
import { composeDomains, gradeLabels, lengthChoices, pickDomains, type DomainChoice, type Length } from '../utils/commentComposer';
import type { EditorProps, Preferences } from './CommentStudio';
import { StudentNumber } from './StudentNumber';
import { CommentField } from './CommentField';
import { OptionSelect } from './SubjectSelect';

interface PreviewProps extends EditorProps {
    students: Student[];
    evaluations: Record<string, Record<string, EvaluationRecord>>;
    protectedCount: number;
    onSaved: () => void;
}

type Line = { domain: string; text: string };
const asLine = ({domain, variants}: DomainChoice): Line => ({domain, text: variants[0]});
const toggle = (list: string[], item: string) => list.includes(item) ? list.filter(v => v !== item) : [...list, item];

export default function CommentPreview({
    scope, domains, prefs, update, bank, students, evaluations, protectedCount, setStatus, onSaved
}: PreviewProps) {
    const {showConfirm, showAlert, showToast} = useModal();
    const [busy, setBusy] = useState(false);
    const [seed, setSeed] = useState(0);
    const [edits, setEdits] = useState<Record<string, Line[]>>({});
    const [checked, setChecked] = useState<Record<string, boolean>>({});
    const dirty = !!Object.keys(edits).length;
    useLayoutEffect(() => setStatus({dirty, busy}), [dirty, busy, setStatus]);

    const common = prefs.common.filter(name => domains.get(name)?.some(a => !prefs.omitted.includes(a.id)));
    const items = useMemo(() => [...domains.values()].flat().filter(a => !prefs.omitted.includes(a.id)),
        [domains, prefs.omitted]);
    const candidates = useMemo(() => students.map(student => ({
        student, choices: composeDomains(items, evaluations, student.id, bank, prefs.length, seed)
    })), [students, evaluations, items, bank, prefs.length, seed]);

    const rows = candidates.map(({student, choices}) => {
        const {id} = student;
        const lines = edits[id] ?? pickDomains(choices, common, prefs.count).map(asLine);
        const missing = common.filter(name => !lines.some(l => l.domain === name));
        const short = lines.length < prefs.count;
        const comment = lines.map(l => l.text.trim()).join(' ');
        const ready = !!lines.length && lines.every(l => l.text.trim());
        const review = !!missing.length || (short && lines.length === 1);
        return {student, choices, lines, comment, ready, missing, short, review, selected: ready && (checked[id] ?? !review)};
    });
    const selected = rows.filter(row => row.selected);
    const ready = rows.filter(row => row.ready);
    const allChecked = selected.length === ready.length && !!ready.length;

    const change = async (patch: Partial<Preferences>, reroll = false) => {
        if (busy || (dirty && !await showConfirm('직접 수정한 미리보기를 초기화하고 다시 조합할까요?'))) return;
        if (reroll) {
            if (!dirty && rows.every(({student, lines}) => {
                const next = composeDomains(items, evaluations, student.id, bank, prefs.length, seed + 1);
                return pickDomains(next, common, prefs.count).every((choice, i) =>
                    choice.domain === lines[i].domain && choice.variants[0] === lines[i].text);
            })) {
                showToast('다른 표현이 없습니다. 자료실에서 같은 수준의 문장을 더 추가해 주세요.');
                return;
            }
            setSeed(s => s + 1);
        }
        else {
            update(patch);
            setSeed(0);
        }
        setEdits({});
        setChecked(prev => Object.fromEntries(Object.entries(prev).filter(([, v]) => !v)));
    };

    const save = async () => {
        if (busy || !selected.length) return;
        const ignored = rows.filter(r => !r.selected && edits[r.student.id]).length;
        const review = selected.filter(r => r.review).length;
        const message = [
            scope.semester + '학기 ' + scope.subject + ' 평어를 미작성 학생 ' + selected.length + '명에게 저장할까요?',
            review ? '확인이 필요한 학생 ' + review + '명이 포함됩니다.' : '',
            ignored ? '선택하지 않은 학생 ' + ignored + '명의 수정 내용은 사라집니다.' : '',
            '이미 작성된 평어는 그대로 유지합니다.',
        ].filter(Boolean).join('\n');
        if (!await showConfirm(message, '교과평어 저장', '저장')) return;
        setBusy(true);
        try {
            const saved = await saveComments(scope, selected);
            const skipped = selected.length - saved.length;
            if (skipped) await showAlert(saved.length + '명 저장했습니다. 이미 작성했거나 다른 학년도의 기록이 있는 ' + skipped + '명은 그대로 두었습니다.');
            else showToast(saved.length + '명의 교과평어를 저장했습니다.');
            onSaved();
        } catch {
            await showAlert('저장하지 못했습니다. 미리보기를 유지했으니 연결을 확인한 뒤 다시 시도해 주세요.');
        } finally { setBusy(false); }
    };

    return <div className="studio-layout">
        <aside className="studio-side">
            <h3>문장 수</h3>
            <div className="ev-semester" role="group" aria-label="문장 수">
                {[1, 2, 3, 4].map(n => <button key={n} disabled={busy} aria-pressed={prefs.count === n}
                    onClick={() => n !== prefs.count && change({count: n, common: common.slice(0, n)})}>{n}문장</button>)}
            </div>
            <h3>문장 길이</h3>
            <OptionSelect label="문장 길이" options={lengthChoices} value={prefs.length} disabled={busy}
                onChange={length => change({length: length as Length})} />
            <p>원하는 길이에 가까운 문장을 먼저 사용합니다.</p>
            <h3>공통 영역 <small>{common.length} / {prefs.count}</small></h3>
            <p>공통으로 쓸 영역을 선택하세요. 나머지는 학생마다 성취도가 높은 영역부터 채웁니다.</p>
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
                                    <span>{prefs.combined && a.semester + '학기 '}{a.evaluationElement || a.achievementStandard}</span>
                                </label>)}
                            </div>
                        </details>
                    </div>;
                })}
            </div>
            <p>기본으로 영역 안의 모든 평가를 종합합니다. 평가 요소를 펼쳐 반영할 항목을 고를 수 있습니다.</p>
            <p>미입력·미실시는 제외합니다. 자료실에 문장이 없으면 평가 기준을 활용하고, 근거가 부족한 영역은 건너뜁니다.</p>
        </aside>
        <section className="studio-sheet">
            <div className="studio-bar">
                <h3>미리보기 <small>미작성 {students.length}명</small></h3>
                <button className="work-button" disabled={busy || !candidates.some(c => c.choices.length)}
                    onClick={() => change({}, true)}>다시 조합</button>
                <button className="work-primary" disabled={busy || !selected.length} onClick={save}>
                    {busy ? '저장 중…' : selected.length + '명 저장'}
                </button>
            </div>
            <div className="comment-note studio-notice">
                <label className="review-check"><input type="checkbox" disabled={busy || !ready.length} checked={allChecked}
                    ref={input => {if (input) input.indeterminate = !allChecked && !!selected.length;}}
                    onChange={e => {
                        const value = e.target.checked;
                        setChecked(Object.fromEntries(ready.map(r => [r.student.id, value])));
                    }} />전체 선택</label>
                <span>기작성 {protectedCount}명 제외 · 학생별 조합은 이 기기에서 처리합니다.
                    {prefs.combined && ' 통합한 결과는 ' + scope.semester + '학기에 저장합니다.'}</span>
            </div>
            <div className="studio-scroll">
                {!students.length && <div className="ev-empty">모든 학생의 평어를 작성했습니다.</div>}
                {rows.map(({student, choices, lines, comment, ready, selected, review, missing, short}) => {
                    const {id, name, number} = student;
                    const title = number + '번 ' + name.hangul;
                    const edit = (index: number, value: Line) => {
                        const updated = lines.map((l, i) => i === index ? value : l);
                        setEdits(prev => ({...prev, [id]: updated}));
                    };
                    return <article key={id} className="preview-row" aria-label={title}>
                        <div className="preview-head">
                            <label className="review-check"><input type="checkbox" checked={selected} disabled={busy || !ready}
                                aria-label={title + ' 저장 대상'} onChange={() => setChecked(prev => ({...prev, [id]: !selected}))}/>
                                <StudentNumber student={student} />{name.hangul}</label>
                            {lines.length > 0 && <span>{lines.length}문장 · {comment.length}자</span>}
                            {review && !!lines.length && <strong>확인 필요</strong>}
                            {missing.length > 0 && !!lines.length && <span>공통 영역 미반영 · {missing.join(', ')}</span>}
                            {short && lines.length > 0 && <span>사용 가능한 영역 {lines.length}개</span>}
                            {edits[id] && <button className="studio-link" disabled={busy}
                                onClick={() => setEdits(prev => {const next = {...prev}; delete next[id]; return next;})}>원래 조합</button>}
                        </div>
                        {!lines.length && <p>조합할 근거가 없습니다. 입력한 평가 결과와 자료실 문장, 평가 기준을 확인하세요.</p>}
                        {lines.map((line, i) => {
                            const choice = choices.find(c => c.domain === line.domain)!;
                            const {variants, evidence, fallback} = choice;
                            const label = title + ' ' + (i + 1) + '번째 문장';
                            const next = variants[(variants.indexOf(line.text) + 1) % variants.length];
                            return <div key={i} className="preview-line">
                                <OptionSelect className="ev-select" menuClassName="ev-options" label={label + ' 영역'}
                                    value={line.domain} disabled={busy || choices.length === lines.length}
                                    options={choices.map(c => ({value: c.domain, text: c.domain,
                                        disabled: c !== choice && lines.some(l => l.domain === c.domain)}))}
                                    onChange={value => edit(i, asLine(choices.find(c => c.domain === value)!))} />
                                <CommentField rows={1} aria-label={label} value={line.text} readOnly={busy}
                                    onChange={e => edit(i, {...line, text: e.target.value})} />
                                <button className="studio-link" disabled={busy || next === line.text}
                                    aria-label={label + ' 다른 표현'} onClick={() => edit(i, {...line, text: next})}>
                                    {variants.length > 1 ? '다른 표현' : next === line.text ? '표현 1개' : '원문 복원'}
                                </button>
                                <details className="studio-evidence">
                                    <summary>{fallback ? '평가 기준 활용' : '자료실 활용'} · {evidence.map(e => gradeLabels[e.level]).join(' · ')}</summary>
                                    {evidence.map(({item, level}) => <p key={item.id}>
                                        <b>{item.semester}학기 {item.evaluationElement} · {gradeLabels[level]}</b>
                                        {item.criteria?.[level] && <><br />{item.criteria[level]}</>}
                                    </p>)}
                                </details>
                            </div>;
                        })}
                    </article>;
                })}
            </div>
        </section>
    </div>;
}
