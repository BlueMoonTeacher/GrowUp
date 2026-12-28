import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { saveComments, type CommentScope } from '../services/commentStore';
import { isObservationChange, type ObservationReviewRow } from '../utils/observationReview';
import { ObservationComment } from './ObservationComment';
import { StudentNumber } from './StudentNumber';
import './PhraseBatchDialog.css';
import './CommentPolishDialog.css';
import './ObservationReviewDialog.css';

type Props = {
    scope: CommentScope;
    candidates: ObservationReviewRow[];
    combined: boolean;
    onSaved: (saved: Record<string, string>) => void;
    onClose: (refresh: boolean) => void;
};

type Row = ObservationReviewRow & {draft: string; checked: boolean; conflict: boolean};

const changed = (row: Row) => isObservationChange(row.original, row.draft);
const nameOf = ({student}: Row) => student.number + '번 ' + student.name.hangul;
const statusOf = (row: Row) => row.conflict ? '원문 변경' : changed(row) ? '수정안 있음' : '';

export default function ObservationReviewDialog({scope, candidates, combined, onSaved, onClose}: Props) {
    const title = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const all = useRef<HTMLInputElement>(null);
    // Keep the actual originals fixed while the parent receives successful partial saves.
    const [rows, setRows] = useState<Row[]>(() => candidates.map(row => ({
        ...row, draft: '', checked: true, conflict: false,
        evidence: [...row.evidence].sort((a,b) => Number(b.level === 'low') - Number(a.level === 'low')),
    })));
    const [active, setActive] = useState(rows[0]?.student.id);
    const [mode, setMode] = useState<'edit' | 'review' | 'discard'>('edit');
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [savedCount, setSavedCount] = useState(0);
    const current = rows.find(r => r.student.id === active) ?? rows[0];
    const changes = rows.filter(changed);
    const available = changes.filter(row => !row.conflict);
    const selected = available.filter(row => row.checked);
    const conflicts = rows.filter(r => r.conflict).length;

    useLayoutEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);

    useLayoutEffect(() => {
        if (all.current) all.current.indeterminate = !!selected.length && selected.length < available.length;
    }, [mode, selected.length, available.length]);

    const update = (row: Row, patch: Partial<Pick<Row, 'draft' | 'checked'>>) => {
        setRows(prev => prev.map(r => r.student.id === row.student.id ? {...r, ...patch} : r));
    };
    const close = () => {
        if (busy) return;
        if (mode !== 'edit') setMode('edit');
        else if (changes.length) setMode('discard');
        else onClose(conflicts > 0);
    };
    const save = async () => {
        if (busy || !selected.length || mode !== 'review') return;
        setBusy(true);
        setFailed(false);
        try {
            const entries = selected.map(({student, draft}) => ({student, comment: draft.trim()}));
            const expectedById = new Map(selected.map(row => [row.student.id, row.original]));
            const saved = new Set(await saveComments(scope, entries, {expectedById}));
            if (!dialog.current?.open) return;
            if (saved.size) {
                onSaved(Object.fromEntries(entries.filter(e => saved.has(e.student.id)).map(e => [e.student.id, e.comment])));
                setSavedCount(n => n + saved.size);
            }
            // Never drop a modified but unchecked draft, or overwrite a newer record.
            if (saved.size === changes.length) return onClose(false);
            const remaining = rows.filter(row => !saved.has(row.student.id)).map(row =>
                expectedById.has(row.student.id) ? {...row, checked: false, conflict: true} : row);
            setRows(remaining);
            setActive((remaining.find(row => row.conflict) ?? remaining.find(changed) ?? remaining[0]).student.id);
            setMode('edit');
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };

    return <dialog ref={dialog} aria-labelledby={title} className="phrase-batch comment-polish ob-review"
        onCancel={e => {e.preventDefault(); close();}}>
        <header>
            <h2 id={title}>{mode === 'review' ? '관찰 평어 검토' : mode === 'discard' ? '수정안 닫기' : '관찰 중심 재조합'}
                <span>{scope.semester}학기 · {scope.subject}{combined && ' · 1·2학기 통합 평가'}</span>
            </h2>
            {mode === 'edit' && <p>평어가 있는 학생 중 ‘노력요함’이 2개 이상이고 평가의 절반 이상인 학생만 모았습니다.</p>}
            {mode === 'review' && <p>선택한 학생의 기존 평어를 관찰 평어로 바꿉니다. 선택하지 않은 수정안은 작성 화면에 남습니다.</p>}
        </header>
        {mode === 'discard' ? <div className="phrase-body">
            <p>저장하지 않은 {changes.length}명의 수정안을 버리고 닫을까요?</p>
        </div> : mode === 'review' ? <>
            <div className="polish-selection">
                <label className="review-check">
                    <input ref={all} type="checkbox" disabled={busy} checked={selected.length === available.length}
                        onChange={e => {
                            const checked = e.currentTarget.checked;
                            setRows(prev => prev.map(r => !r.conflict && changed(r) ? {...r, checked} : r));
                        }}/>전체 선택
                </label>
                <span role="status">{available.length}명 중 <strong>{selected.length}명 선택</strong></span>
            </div>
            <div className="phrase-body">
                {available.map(row => <article key={row.student.id} data-selected={row.checked}>
                    <div className="polish-student">
                        <label className="review-check">
                            <input type="checkbox" aria-label={nameOf(row) + ' 선택'} checked={row.checked} disabled={busy}
                                onChange={e => update(row, {checked: e.currentTarget.checked})}/>
                            <StudentNumber student={row.student} withUnit />{row.student.name.hangul}
                        </label>
                        <button className="ob-link" disabled={busy}
                            onClick={() => {setActive(row.student.id); setMode('edit');}}>다시 작성</button>
                    </div>
                    <div className="polish-compare">
                        <div><span>기존 평어</span><div className="polish-original">{row.original}</div></div>
                        <div><span>관찰 평어</span><div className="polish-original ob-next">{row.draft.trim()}</div></div>
                    </div>
                </article>)}
            </div>
        </> : !current ? <p className="polish-empty">이 과목에는 조건에 맞는 학생이 없습니다.</p> :
            <div className="ob-split">
                <div className="ob-roster" role="group" aria-label="재조합할 학생">
                    <h3>학생 {rows.length}명</h3>
                    {rows.map(row => <button key={row.student.id} aria-pressed={row === current}
                        onClick={() => setActive(row.student.id)}>
                        <StudentNumber student={row.student}/>
                        <span>{row.student.name.hangul}<small>노력요함 {row.lowCount}/{row.evidence.length}개</small></span>
                        {statusOf(row) && <small data-conflict={row.conflict}>{statusOf(row)}</small>}
                    </button>)}
                </div>
                <section className="ob-page" key={current.student.id} aria-label={nameOf(current)}>
                    <select aria-label="재조합할 학생" value={current.student.id} onChange={e => setActive(e.target.value)}>
                        {rows.map(row => <option key={row.student.id} value={row.student.id}>
                            {nameOf(row)} · 노력요함 {row.lowCount}/{row.evidence.length}개 {statusOf(row)}
                        </option>)}
                    </select>
                    <div className="ob-heading">
                        <h3><StudentNumber student={current.student} withUnit />{current.student.name.hangul}</h3>
                        <span>기존 평어</span>
                        {!current.draft.trim() && <button className="ob-link"
                            onClick={() => update(current, {draft: current.original})}>원문 불러오기</button>}
                    </div>
                    <div className="ob-before">{current.original}</div>
                    {current.conflict && <p role="alert">원문이 바뀌어 저장하지 않았습니다. 수정안을 복사한 뒤 닫으면 최신 평어를 불러옵니다.</p>}
                    <ObservationComment title={nameOf(current)} evidence={current.evidence}
                        text={current.draft} busy={current.conflict} onChange={draft => update(current, {draft})}/>
                    {current.draft.trim() && !changed(current) && <p>원문과 같은 내용은 저장 대상에서 제외됩니다.</p>}
                </section>
            </div>}
        <footer>
            {failed && mode === 'review' && <p role="alert">저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.</p>}
            <div className="phrase-actions">
                {mode === 'discard' ? <>
                    <button className="work-button" onClick={close}>계속 작성</button>
                    <button className="work-button ob-drop" onClick={() => onClose(!!conflicts)}>버리고 닫기</button>
                </> : mode === 'review' ? <>
                    <button className="work-button" disabled={busy} onClick={close}>작성으로 돌아가기</button>
                    <button className="work-primary" disabled={busy || !selected.length}
                        onClick={save}>{busy ? '저장 중…' : '선택 ' + selected.length + '명 저장'}</button>
                </> : <>
                    <span role="status">{!!savedCount && savedCount + '명 저장 완료'}{!!conflicts && ' ' + conflicts + '명 원문 변경'}</span>
                    <button className="work-button" onClick={close}>닫기</button>
                    {!!rows.length && <button className="work-primary" disabled={!available.length}
                        onClick={() => setMode('review')}>수정안 {available.length}명 검토</button>}
                </>}
            </div>
        </footer>
    </dialog>;
}
