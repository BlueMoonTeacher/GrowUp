import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import type { Student } from '../types';
import { saveComments, type CommentScope } from '../services/commentStore';
import { commentParts, polishComments } from '../utils/commentEndings';
import { CommentField } from './CommentField';
import { StudentNumber } from './StudentNumber';
import './PhraseBatchDialog.css';
import './CommentPolishDialog.css';

interface DialogProps {
    scope: CommentScope;
    students: Student[];
    comments: Record<string, string>;
    onSaved: (saved: Record<string, string>) => void;
    onClose: (refresh: boolean) => void;
}

// Keep both the proposed wording and the exact original fixed for this preview.
function preview(students: Student[], comments: Record<string, string>) {
    const written = students.filter(s => comments[s.id]?.trim());
    const proposals = polishComments(written.map(({id}) => ({id, text: comments[id]})));
    return written.flatMap(student => {
        const original = comments[student.id];
        const draft = proposals.get(student.id);
        if (!draft?.trim() || draft === original) return [];
        const suggested = commentParts(draft);
        const comparison = commentParts(original).map((part, i) => {
            if (part === suggested[i]) return part;
            let prefix = 0;
            while (prefix < part.length && part[prefix] === suggested[i]?.[prefix]) prefix++;
            const start = part.lastIndexOf(' ', prefix - 1) + 1;
            return <React.Fragment key={i}>{part.slice(0, start)}<mark>{part.slice(start)}</mark></React.Fragment>;
        });
        return [{student, original, comparison, draft, checked: true, conflict: false}];
    });
}

type Row = ReturnType<typeof preview>[number];

function selectable(row: Row) {
    return !row.conflict && !!row.draft.trim() && row.draft !== row.original;
}

export default function CommentPolishDialog({scope, students, comments, onSaved, onClose}: DialogProps) {
    const title = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const all = useRef<HTMLInputElement>(null);
    const [rows, setRows] = useState(() => preview(students, comments));
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [savedCount, setSavedCount] = useState(0);
    const available = rows.filter(selectable);
    const selected = available.filter(row => row.checked);
    const conflicts = rows.filter(row => row.conflict).length;

    useLayoutEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);

    useLayoutEffect(() => {
        if (all.current) all.current.indeterminate = selected.length > 0 && selected.length < available.length;
    }, [selected.length, available.length]);

    const update = (row: Row, change: Partial<Pick<Row, 'draft' | 'checked'>>) => {
        setRows(prev => prev.map(r => r.student.id === row.student.id ? {...r, ...change} : r));
    };

    const save = async () => {
        if (busy || !selected.length) return;
        setBusy(true);
        setFailed(false);
        try {
            const entries = selected.map(({student, draft}) => ({student, comment: draft}));
            const expectedById = new Map(selected.map(row => [row.student.id, row.original]));
            const saved = new Set(await saveComments(scope, entries, {expectedById}));
            if (!dialog.current?.open) return;
            if (saved.size) {
                onSaved(Object.fromEntries(entries.filter(e => saved.has(e.student.id)).map(e => [e.student.id, e.comment])));
                setSavedCount(count => count + saved.size);
            }
            if (!conflicts && saved.size === selected.length) {
                onClose(false);
                return;
            }
            setRows(prev => prev.filter(r => !saved.has(r.student.id)).map(r =>
                expectedById.has(r.student.id) ? {...r, conflict: true, checked: false} : r));
        } catch {
            if (dialog.current?.open) setFailed(true);
        } finally {
            if (dialog.current?.open) setBusy(false);
        }
    };

    const close = () => { if (!busy) onClose(conflicts > 0); };
    return <dialog ref={dialog} className="phrase-batch comment-polish" aria-labelledby={title}
        onCancel={e => { e.preventDefault(); close(); }}>
        <header>
            <h2 id={title}>어미 다듬기 <span>{scope.semester}학기 · {scope.subject}</span></h2>
            {!!rows.length && <p>다듬을 표현을 원문에 표시했습니다. 수정안을 직접 고치고 저장할 학생을 선택하세요.</p>}
        </header>
        {rows.length ? <>
            <div className="polish-selection">
                <label className="review-check">
                    <input type="checkbox" ref={all} disabled={busy || !available.length}
                        checked={!!available.length && available.length === selected.length}
                        onChange={e => {
                            const checked = e.currentTarget.checked;
                            setRows(prev => prev.map(r => selectable(r) ? {...r, checked} : r));
                        }} />전체 선택
                </label>
                <span role="status">{available.length}명 중 <strong>{selected.length}명 선택</strong></span>
            </div>
            <div className="phrase-body">
                {rows.map(row => {
                    const {student, original, draft, conflict} = row;
                    const name = student.number + '번 ' + student.name.hangul;
                    const checked = row.checked && selectable(row);
                    return <article key={student.id} aria-label={name} data-selected={checked}>
                        <div className="polish-student">
                            <label className="review-check">
                                <input type="checkbox" aria-label={name + ' 선택'} checked={checked} disabled={busy || !selectable(row)}
                                    onChange={e => update(row, {checked: e.currentTarget.checked})} />
                                <StudentNumber student={student} withUnit />{student.name.hangul}
                            </label>
                            {conflict ? <strong>원문 변경 · 저장 안 됨</strong>
                                : !draft.trim() ? <strong>빈 수정안은 저장할 수 없습니다.</strong>
                                : draft === original && <span>원문과 같음</span>}
                        </div>
                        <div className="polish-compare">
                            <div><span>원문</span><div className="polish-original">{row.comparison}</div></div>
                            <label><span>수정안</span>
                                <CommentField aria-label={name + ' 수정안'} value={draft} rows={3} readOnly={busy || conflict}
                                    onChange={e => update(row, {draft: e.currentTarget.value})} />
                            </label>
                        </div>
                    </article>;
                })}
            </div>
        </> : <p className="polish-empty" role="status">뜻을 유지하면서 다듬을 수 있는 반복 어미를 찾지 못했습니다.</p>}
        <footer>
            {!!conflicts && <p role="alert">{savedCount}명 저장 완료. {conflicts}명은 원문이 달라져 저장하지 않았습니다.
                필요한 수정안을 복사해 두세요. 닫으면 최신 평어를 불러옵니다.</p>}
            {failed && <p role="alert">저장하지 못했습니다. 수정안이 남아 있으니 다시 시도해 주세요.</p>}
            <div className="phrase-actions">
                <button className="work-button" disabled={busy} onClick={close}>닫기</button>
                {!!rows.length && <button className="work-primary" disabled={busy || !selected.length}
                    onClick={save}>{busy ? '저장 중…' : '선택 ' + selected.length + '명 저장'}</button>}
            </div>
        </footer>
    </dialog>;
}
