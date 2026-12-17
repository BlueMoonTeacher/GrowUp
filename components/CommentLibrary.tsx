import React, { useLayoutEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../App';
import { aiModelLabel, formatWon } from '../constants/aiModels.js';
import { useModal } from '../context/ModalContext';
import { loadPhrases, saveSubjectPhrases } from '../services/commentStore';
import { generatePhraseLibrary } from '../services/geminiService';
import { hasModelKey, resolveTaskModel } from '../utils/aiSettings';
import { clause, gradeLabels, lengthChoices, levelCombinations, phraseKey, type Bank, type Length } from '../utils/commentComposer';
import { appendPhrases, phraseLines, planPhrases, planSubjects, summarizeRequests,
    type PhraseDrafts, type PhraseRequest, type PhraseResult, type SubjectDomains } from '../services/phraseBatch';
import type { Assessment } from '../types';
import PhraseBatchDialog, { PhrasePlanDetails } from './PhraseBatchDialog';
import type { EditorProps } from './CommentStudio';
import { OptionSelect } from './SubjectSelect';
import { CommentField } from './CommentField';

interface LibraryProps extends Omit<EditorProps, 'bank'> {
    settings: AppSettings;
    subjects: SubjectDomains;
    subject: string;
    onSubject: (subject: string) => void;
    banks: Map<string, Bank>;
    setBanks: (banks: Map<string, Bank>) => void;
}

export default function CommentLibrary({
    scope, subjects, subject, onSubject, domains, prefs, banks, setBanks, settings, update, setStatus
}: LibraryProps) {
    const {showToast, showConfirm, showAlert} = useModal();
    const [domain, setDomain] = useState(() => [...domains.keys()][0]);
    const [chosen, setChosen] = useState<string[] | null>(null);
    const [bySubject, setDrafts] = useState(new Map<string, PhraseDrafts>());
    const [pending, setPending] = useState<'ai' | 'save' | 'load' | null>(null);
    const [batch, setBatch] = useState<{multiple: boolean; requests: PhraseRequest[]} | null>(null);
    const bank = banks.get(subject)!;
    const drafts = bySubject.get(subject) ?? {};
    const items = domains.get(domain) || [];
    const included = items.filter(a => subject !== scope.subject || !prefs.omitted.includes(a.id));
    const defaults = included.length ? included : items;
    const selected = chosen ? items.filter(a => chosen.includes(a.id)) : defaults.length > 3 ? defaults.slice(0, 1) : defaults;
    const rows = levelCombinations(selected.length).map(levels => ({levels, key: phraseKey(selected, levels)}));
    const value = (key: string) => drafts[key] ?? bank[key]?.join('\n') ?? '';
    const count = [...bySubject.values()].reduce((n, changes) => n + Object.keys(changes).length, 0);
    const dirty = count > 0;
    const busy = !!pending || !!batch;
    const model = resolveTaskModel(settings, 'subject');
    const keyReady = hasModelKey(settings, model);
    const hasText = (key: string) => !!value(key).trim();
    const single = summarizeRequests(planPhrases(new Map([[domain, selected]]), model, prefs.length));
    const price = formatWon(single.cost);
    const estimate = useMemo(() => summarizeRequests(planPhrases(domains, model, prefs.length)), [domains, model, prefs.length]);
    useLayoutEffect(() => setStatus({dirty, busy}), [dirty, busy, setStatus]);

    const edit = (key: string, next: string) => setDrafts(prev => {
        const result = {...prev.get(subject), [key]: next};
        if (next === (bank[key]?.join('\n') ?? '')) delete result[key];
        const changed = new Map(prev);
        if (Object.keys(result).length) changed.set(subject, result);
        else changed.delete(subject);
        return changed;
    });

    const addResult = (group: Assessment[], result: PhraseResult) => {
        const name = group[0].subject;
        setDrafts(prev => {
            const changed = appendPhrases(prev.get(name) ?? {}, banks.get(name)!, group, result);
            return Object.keys(changed).length ? new Map(prev).set(name, changed) : prev;
        });
    };

    const showSubject = (name: string, first?: PhraseRequest) => {
        onSubject(name);
        setDomain(first?.domain ?? subjects.get(name)!.keys().next().value!);
        setChosen(first ? first.items.map(a => a.id) : null);
    };

    // Load other libraries only on demand. Snapshot the plan before generation so
    // adding drafts cannot change the quote or the list of remaining requests.
    const openLibrary = async (name?: string) => {
        if (busy) return;
        setPending('load');
        try {
            const loaded = new Map(banks);
            const names = name ? [name] : [...subjects.keys()];
            await Promise.all(names.filter(s => !loaded.has(s)).map(async s => {
                loaded.set(s, await loadPhrases({...scope, subject: s}));
            }));
            setBanks(loaded);
            if (name) showSubject(name);
            else setBatch({multiple: true, requests: planSubjects(subjects, model, prefs.length,
                (s, key) => !!(bySubject.get(s)?.[key] ?? loaded.get(s)?.[key]?.join('\n'))?.trim())});
        } catch {
            await showAlert('과목별 자료실을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.');
        } finally { setPending(null); }
    };

    const save = async () => {
        if (busy || !dirty) return;
        const changes = new Map<string, Bank>();
        let removed = 0;
        for (const [name, edits] of bySubject) {
            const rows: Bank = {};
            for (const [key, text] of Object.entries(edits)) {
                const sentences = phraseLines(text);
                const invalid = sentences.find(s => !clause(s));
                if (invalid) {
                    await showAlert(name + ' “' + invalid.slice(0, 80) + '”\n한 줄에 한 문장씩, ‘설명함.’이나 ‘할 수 있음.’처럼 끝내 주세요.');
                    return;
                }
                if (!sentences.length && banks.get(name)?.[key]?.length) removed++;
                rows[key] = sentences;
            }
            changes.set(name, rows);
        }
        const confirmAll = changes.size > 1 || !changes.has(subject);
        const warning = removed ? '비워 둔 수준 조합 ' + removed + '개의 문장이 삭제됩니다. 기존 학생 평어는 유지됩니다.' : '';
        if ((confirmAll || removed) && !await showConfirm([...changes.keys()].join(', ') + ' 자료실의 변경 사항 ' +
            count + '건을 저장할까요?\n' + warning, '자료실 저장', confirmAll ? '저장' : '확인')) return;
        setPending('save');
        try {
            const {saved, conflicts, failed} = await saveSubjectPhrases(scope, banks, changes);
            const updated = new Map(banks);
            const unsaved = new Map(bySubject);
            for (const name of saved) {
                updated.set(name, {...banks.get(name), ...changes.get(name)});
                unsaved.delete(name);
            }
            setBanks(updated);
            setDrafts(unsaved);
            if (conflicts.length || failed.length) {
                await showAlert([
                    saved.length && saved.join(', ') + ' 자료실에 저장했습니다.',
                    conflicts.length && '다른 기기에서 자료실이 변경되었습니다. ' + conflicts.join(', ') + ' 수정 내용을 복사해 두고 다시 열어 주세요.',
                    failed.length && failed.join(', ') + ' 자료실에 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.',
                ].filter(Boolean).join('\n'));
                return;
            }
            showToast('내 평어 자료실에 저장했습니다.');
        } catch {
            await showAlert('자료실에 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.');
        } finally { setPending(null); }
    };

    const generate = async () => {
        if (!keyReady || busy || !rows.length) return;
        if (!await showConfirm('평가 계획에 학생 이름이나 개인정보가 없는지 확인하셨나요?\n' +
            aiModelLabel(model) + '에 평가 계획만 보내 수준별 예문을 추가합니다. 예상 비용은 ' + price + '입니다.',
            'AI 예문 추가', '예문 만들기')) return;
        setPending('ai');
        try {
            const result = await generatePhraseLibrary(selected, settings, prefs.length);
            addResult(selected, result);
            showToast('예문을 추가했습니다. 검토한 뒤 자료실에 저장해 주세요.');
        } catch (e) {
            await showAlert(e instanceof Error ? e.message : '예문을 만들지 못했습니다. AI 설정을 확인해 주세요.');
        } finally { setPending(null); }
    };

    return <div className="studio-layout">
        <aside className="studio-side">
            <h3>과목과 영역</h3>
            <OptionSelect label="자료실 과목" subjectColors value={subject} disabled={busy} options={[...subjects].map(([name, groups]) => {
                const edits = Object.keys(bySubject.get(name) ?? {}).length;
                return {value: name, text: name, detail: groups.size + '개 영역' + (edits ? ' · 수정 중 ' + edits + '건' : '')};
            })} onChange={name => openLibrary(name)} />
            <OptionSelect label="자료실 영역" value={domain} disabled={busy} options={[...domains].map(([name, group]) =>
                ({value: name, text: name, detail: '평가 요소 ' + group.length + '개'}))}
                onChange={v => {setDomain(v); setChosen(null);}} />
            <h3>평가 요소 <small>{selected.length}개 선택</small></h3>
            <p>요소 번호에 맞춰 수준별 문장을 작성하세요. 한 번에 최대 3개를 묶을 수 있습니다.</p>
            <div className="studio-elements">
                {items.map(item => {
                    const index = selected.indexOf(item);
                    return <div className="studio-element" key={item.id}><label>
                        <input type="checkbox" checked={index !== -1}
                            disabled={busy || (index === -1 ? selected.length >= 3 : selected.length === 1)}
                            onChange={e => setChosen(e.target.checked ? [...selected, item].map(a => a.id) :
                                selected.filter(a => a !== item).map(a => a.id))} />
                        <span>{index >= 0 && <b>{index + 1}. </b>}{prefs.combined && item.semester + '학기 '}
                            {item.evaluationElement || item.achievementStandard}</span>
                        </label>
                        {items.length > 1 && <button type="button" className="studio-link" disabled={busy}
                            onClick={() => setChosen([item.id])}>단독</button>}
                    </div>;
                })}
            </div>
            {items.length > 3 && <p>4개 이상을 함께 조합할 때는 요소별 단독 문장을 이어 씁니다.</p>}
            <h3>AI 예문 추가 <small>선택 사항</small></h3>
            {keyReady ? <>
                <OptionSelect label="예문 길이" value={prefs.length} options={lengthChoices} disabled={busy}
                    onChange={v => update({length: v as Length})} />
                <p>{aiModelLabel(model)} · {single.calls}회 요청 · 예상 {price}</p>
                <p>각 수준 조합에 예문을 2개씩 추가합니다. 아래 평가 계획에 개인정보가 없는지 확인하세요.</p>
                <details className="studio-evidence">
                    <summary>AI에 보낼 평가 계획 확인</summary>
                    <p>{subject} · {domain}</p>
                    <PhrasePlanDetails items={selected} />
                </details>
                <button className="work-button" disabled={busy} onClick={generate}>
                    {pending === 'ai' ? '예문 만드는 중…' : 'AI 예문 ' + rows.length * 2 + '개 추가'}
                </button>
            </> : <p>직접 작성한 문장으로 바로 조합할 수 있습니다. AI 예문을 추가하려면 AI 설정에서 교과평어용 키를 등록하세요.</p>}
        </aside>
        <section className="studio-sheet">
            <div className="studio-bar library-bar">
                <h3>{domain} <small>수준 조합 {rows.filter(row => value(row.key).trim()).length} / {rows.length}</small></h3>
                <button className="work-button phrase-all" aria-label="전체 영역 생성" aria-description={'예상 비용 ' + formatWon(estimate.cost)}
                    disabled={busy || !estimate.calls} onClick={() => setBatch({multiple: false,
                        requests: planPhrases(domains, model, prefs.length, hasText)})}>
                    전체 영역 생성 <span>예상 {formatWon(estimate.cost)}</span>
                </button>
                <button className="work-button phrase-multi" disabled={busy} onClick={() => openLibrary()}>
                    {pending === 'load' ? '불러오는 중…' : '과목 선택 생성'}
                </button>
                <button className="work-primary" disabled={busy || !dirty} onClick={save}>
                    {pending === 'save' ? '저장 중…' : '자료실 저장' + (dirty ? ' ' + count + '건' : '')}
                </button>
            </div>
            <p className="comment-note">{bySubject.size > 1 || (dirty && !bySubject.has(subject))
                ? '수정 중인 과목은 ' + [...bySubject.keys()].join(', ') + '입니다. 과목을 바꿔 검토한 뒤 한 번에 저장하세요.'
                : '한 줄에 한 문장씩 작성하세요. 빈칸은 자동 조합할 때 평가 기준을 활용합니다. 저장한 문장은 내 계정에서 같은 평가 계획에 다시 쓸 수 있습니다.'}</p>
            <div className="studio-scroll" key={rows[0]?.key}>
                {rows.map(({levels, key}) => {
                    const label = levels.map((g, i) => (levels.length > 1 ? (i + 1) + '. ' : '') + gradeLabels[g]).join(' · ');
                    return <div className="library-row" key={key}>
                        <h4>{label} {drafts[key] != null && <small>수정 중</small>}</h4>
                        <CommentField aria-label={label + ' 예문'} readOnly={busy} rows={Math.max(2, value(key).split('\n').length)}
                            value={value(key)} placeholder="예문을 입력하세요. 여러 표현은 줄을 바꿔 추가하세요."
                            onChange={e => edit(key, e.target.value)} />
                        <details className="studio-evidence">
                            <summary>평가 기준 보기</summary>
                            {levels.map((g, i) => <p key={i}>{i + 1}. {selected[i].criteria?.[g] || '등록한 기준이 없습니다.'}</p>)}
                        </details>
                    </div>;
                })}
            </div>
        </section>
        {batch && <PhraseBatchDialog subject={subject} semester={prefs.combined ? '1·2학기 통합' : scope.semester + '학기'}
            settings={settings} length={prefs.length} requests={batch.requests} multiple={batch.multiple}
            onResult={addResult}
            onClose={first => {
                if (first) showSubject(first.subject, first);
                setBatch(null);
            }} />}
    </div>;
}
