import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { Student } from '../types';
import { loadSubjectComments, type CommentScope } from '../services/commentStore';
import { commentColumn } from '../utils/commentClipboard';
import { subjectStyle } from '../utils/subjectColors';
import { SubjectSettingsContext } from './SubjectSelect';
import './PhraseBatchDialog.css';
import './CommentCopyDialog.css';

interface CopyProps {
    scope: CommentScope;
    students: Student[];
    studentIds: ReadonlySet<string>;
    busy: boolean;
}

interface RowProps extends CopyProps {
    recent: boolean;
    copy: (text: string, subject: string) => void;
}

function SubjectRow({scope, students, studentIds, busy, recent, copy}: RowProps) {
    const colors = React.useContext(SubjectSettingsContext);
    const {uid, semester, schoolYear, subject} = scope;
    const [comments, setComments] = useState<Record<string, string> | null>(null);
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);

    // Resolve each subject separately so one delayed read doesn't block the others.
    useEffect(() => {
        let current = true;
        setFailed(false);
        setComments(null);
        loadSubjectComments({uid, semester, schoolYear, subject}, studentIds)
            .then(data => { if (current) setComments(data); })
            .catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [uid, semester, schoolYear, subject, studentIds, retry]);

    const written = comments ? Object.keys(comments).length : 0;
    return <tr data-recent={recent}>
        <th scope="row"><span className="subject-label" style={subjectStyle(subject, colors)}>{subject}</span></th>
        {failed ? <>
            <td colSpan={2} className="copy-error">조회 실패</td>
            <td><button className="work-button" disabled={busy} aria-label={subject + ' 다시 시도'}
                onClick={() => setRetry(n => n + 1)}>다시 시도</button></td>
        </> : !comments ? <td colSpan={3} className="copy-loading">불러오는 중…</td> : <>
            <td>{written}명</td>
            <td>{students.length - written}개</td>
            <td><button className={recent ? 'work-primary' : 'work-button'}
                aria-label={subject + ' 복사'} disabled={!written} aria-disabled={busy || !written}
                onClick={() => { if (!busy) copy(commentColumn(students, comments), subject); }}>
                {recent && <svg className="ev-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 4.8 4.8L19 7"/></svg>}
                {recent ? '복사됨' : '복사'}
            </button></td>
        </>}
    </tr>;
}

interface DialogProps extends CopyProps {
    subjects: string[];
    onCopy: (text: string, subject: string) => Promise<boolean>;
    onClose: () => void;
}

export default function CommentCopyDialog({subjects, onCopy, onClose, ...props}: DialogProps) {
    const {scope, students, busy} = props;
    const dialog = useRef<HTMLDialogElement>(null);
    const title = useId();
    const [recent, setRecent] = useState('');
    useLayoutEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);

    const copy = async (text: string, subject: string) => {
        const copied = await onCopy(text, subject);
        setRecent(copied ? subject : '');
    };

    return <dialog ref={dialog} className="phrase-batch copy-subjects" aria-labelledby={title}
        onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
        <header>
            <h2 id={title}>나이스용 복사 <span>{scope.semester}학기 · {students.length}명</span></h2>
            <p>번호순으로 평어만 복사합니다. 미작성 학생은 빈 줄로 남깁니다.</p>
        </header>
        <div className="phrase-body">
            <table aria-label="과목별 평어">
                <thead><tr><th>과목</th><th>작성</th><th>빈 줄</th><th aria-label="복사" /></tr></thead>
                <tbody>{subjects.map(subject => <SubjectRow key={subject} {...props}
                    scope={{...scope, subject}} recent={recent === subject} copy={copy} />)}</tbody>
            </table>
        </div>
        <footer>
            <span role="status">{recent && <>최근 복사 <b>{recent} · {students.length}행</b></>}</span>
            <button className="work-button" disabled={busy} onClick={onClose}>닫기</button>
        </footer>
    </dialog>;
}
