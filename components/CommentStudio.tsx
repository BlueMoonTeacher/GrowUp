import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../App';
import type { Assessment, EvaluationRecord, Student } from '../types';
import type { Bank, Length } from '../utils/commentComposer';
import { loadPhrases, type CommentScope } from '../services/commentStore';
import { groupSubjectDomains } from '../services/phraseBatch';
import { useModal } from '../context/ModalContext';
import { OptionSelect } from './SubjectSelect';
import CommentLibrary from './CommentLibrary';
import CommentPreview from './CommentPreview';
import './CommentStudio.css';

export type StudioMode = 'library' | 'compose';
export type Status = { dirty: boolean; busy: boolean };
export type Preferences = {
    combined: boolean;
    count: number;
    length: Length;
    common: string[];
    omitted: string[];
};

export type EditorProps = {
    scope: CommentScope;
    bank: Bank;
    domains: Map<string, Assessment[]>;
    prefs: Preferences;
    update: (patch: Partial<Preferences>) => void;
    setStatus: (status: Status) => void;
};

interface StudioProps {
    mode: StudioMode;
    scope: CommentScope;
    settings: AppSettings;
    assessments: Assessment[];
    evaluations: Record<string, Record<string, EvaluationRecord>>;
    students: Student[];
    protectedCount: number;
    guard: React.MutableRefObject<Status>;
    onBack: (subject: string) => void;
    onMode: (subject: string, mode: StudioMode) => void;
    onSaved: () => void;
}

function readPreferences(key: string): Preferences {
    const defaults: Preferences = {combined: false, count: 2, length: 'normal', common: [], omitted: []};
    try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (!saved || ![1, 2, 3, 4].includes(saved.count) || !['short', 'normal', 'long'].includes(saved.length)) return defaults;
        return {
            combined: saved.combined === true, count: saved.count, length: saved.length,
            common: Array.isArray(saved.common) ? saved.common.slice(0, saved.count) : [],
            omitted: Array.isArray(saved.omitted) ? saved.omitted : [],
        };
    } catch { return defaults; }
}

export default function CommentStudio({
    mode, scope, settings, assessments, evaluations, students, protectedCount, guard, onBack, onMode, onSaved
}: StudioProps) {
    const {uid, schoolYear, semester, subject} = scope;
    const {showConfirm} = useModal();
    const [librarySubject, setLibrarySubject] = useState(subject);
    const [status, setStatus] = useState<Status>({dirty: false, busy: false});
    const [banks, setBanks] = useState(new Map<string, Bank>());
    const bank = banks.get(subject);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);
    const key = 'growup.commentPrefs.' + JSON.stringify([uid, schoolYear, semester, subject]);
    const [prefs, setPrefs] = useState(() => readPreferences(key));
    const update = (patch: Partial<Preferences>) => setPrefs(prev => ({...prev, ...patch}));
    const subjects = useMemo(() => groupSubjectDomains(assessments, semester, prefs.combined),
        [assessments, semester, prefs.combined]);
    const current = mode === 'library' ? librarySubject : subject;
    const domains = subjects.get(current)!;

    useEffect(() => {
        try { localStorage.setItem(key, JSON.stringify(prefs)); } catch { /* Private storage may be disabled. */ }
    }, [key, prefs]);

    useLayoutEffect(() => {
        guard.current = status;
        return () => { guard.current = {dirty: false, busy: false}; };
    }, [status, guard]);

    useEffect(() => {
        let active = true;
        setError(false);
        loadPhrases({uid, schoolYear, semester, subject}).then(result => {
            if (active) setBanks(new Map([[subject, result]]));
        }).catch(() => { if (active) setError(true); });
        return () => { active = false; };
    }, [uid, schoolYear, semester, subject, retry]);

    const change = async (action: () => void) => {
        if (status.busy || (status.dirty && !await showConfirm('저장하지 않은 수정 내용을 버리고 이동할까요?'))) return;
        setStatus({dirty: false, busy: false});
        action();
    };

    const shared = {scope, bank, domains, prefs, update, setStatus};
    return <>
        <div className="review-toolbar studio-toolbar">
            <button className="work-button" disabled={status.busy} onClick={() => onBack(current)}>
                <svg className="ev-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 6-6 6 6 6" /></svg>
                평어 목록
            </button>
            <h2>{semester}학기 {current}</h2>
            <div className="ev-semester" role="group" aria-label="평어 작업">
                {(['library', 'compose'] as const).map(view =>
                    <button key={view} aria-pressed={mode === view} disabled={status.busy}
                        onClick={() => { if (mode !== view) void change(() => onMode(current, view)); }}>
                        {view === 'library' ? '평어 자료실' : '자동 조합'}
                    </button>)}
            </div>
            <div className="studio-source">
                <span>평가 범위</span>
                <OptionSelect label="평가 범위" disabled={status.busy} value={prefs.combined ? 'all' : semester}
                    options={[{value: semester, text: semester + '학기만'}, {value: 'all', text: '1·2학기 통합'}]}
                    onChange={v => change(() => {
                        if (v !== 'all' && !assessments.some(a => a.subject === current && a.semester === semester)) {
                            setLibrarySubject(subject);
                        }
                        update({combined: v === 'all'});
                    })} />
            </div>
        </div>
        {error ? <div className="ev-empty" role="alert">평어 자료실을 불러오지 못했습니다.
            <button className="work-button" onClick={() => setRetry(n => n + 1)}>다시 시도</button>
        </div> : !bank ? <div className="ev-empty" role="status">자료실을 불러오는 중입니다.</div> :
            mode === 'library' ?
                <CommentLibrary {...shared} key={String(prefs.combined)} settings={settings} banks={banks} setBanks={setBanks}
                    subjects={subjects} subject={current} onSubject={setLibrarySubject} /> :
                <CommentPreview {...shared} key={String(prefs.combined)} students={students} evaluations={evaluations}
                    protectedCount={protectedCount} onSaved={onSaved} />}
    </>;
}
