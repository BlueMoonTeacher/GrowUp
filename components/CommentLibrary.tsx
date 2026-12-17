import React, { useLayoutEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../App';
import { aiModelLabel, formatWon } from '../constants/aiModels.js';
import { useModal } from '../context/ModalContext';
import { savePhrases } from '../services/commentStore';
import { generatePhraseLibrary } from '../services/geminiService';
import { hasModelKey, resolveTaskModel } from '../utils/aiSettings';
import { clause, gradeLabels, lengthChoices, levelCombinations, phraseKey, type Bank, type Length } from '../utils/commentComposer';
import { appendPhrases, phraseLines, planPhrases, summarizeRequests, type PhraseRequest } from '../services/phraseBatch';
import PhraseBatchDialog, { PhrasePlanDetails } from './PhraseBatchDialog';
import type { EditorProps } from './CommentStudio';
import { OptionSelect } from './SubjectSelect';
import { CommentField } from './CommentField';

interface LibraryProps extends EditorProps {
    settings: AppSettings;
    onBank: (bank: Bank) => void;
}

export default function CommentLibrary({scope, domains, prefs, bank, onBank, settings, update, setStatus}: LibraryProps) {
    const {showToast, showConfirm, showAlert} = useModal();
    const [domain, setDomain] = useState(() => [...domains.keys()][0]);
    const [chosen, setChosen] = useState<string[] | null>(null);
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [pending, setPending] = useState<'ai' | 'save' | null>(null);
    const [batch, setBatch] = useState<PhraseRequest[] | null>(null);
    const items = domains.get(domain) || [];
    const included = items.filter(a => !prefs.omitted.includes(a.id));
    const defaults = included.length ? included : items;
    const selected = chosen ? items.filter(a => chosen.includes(a.id)) : defaults.length > 3 ? defaults.slice(0, 1) : defaults;
    const rows = levelCombinations(selected.length).map(levels => ({levels, key: phraseKey(selected, levels)}));
    const value = (key: string) => drafts[key] ?? bank[key]?.join('\n') ?? '';
    const dirty = Object.keys(drafts).length > 0;
    const busy = !!pending || !!batch;
    const model = resolveTaskModel(settings, 'subject');
    const keyReady = hasModelKey(settings, model);
    const hasText = (key: string) => !!value(key).trim();
    const single = summarizeRequests(planPhrases(new Map([[domain, selected]]), model, prefs.length));
    const price = formatWon(single.cost);
    const estimate = useMemo(() => summarizeRequests(planPhrases(domains, model, prefs.length)), [domains, model, prefs.length]);
    useLayoutEffect(() => setStatus({dirty, busy}), [dirty, busy, setStatus]);

    const edit = (key: string, next: string) => setDrafts(prev => {
        const result = {...prev, [key]: next};
        if (next === (bank[key]?.join('\n') ?? '')) delete result[key];
        return result;
    });

    const save = async () => {
        if (busy || !dirty) return;
        const changes: Bank = {};
        for (const [key, text] of Object.entries(drafts)) {
            const sentences = phraseLines(text);
            const invalid = sentences.find(s => !clause(s));
            if (invalid) {
                await showAlert('“' + invalid.slice(0, 80) + '”\n한 줄에 한 문장씩, ‘설명함.’이나 ‘할 수 있음.’처럼 끝내 주세요.');
                return;
            }
            changes[key] = sentences;
        }
        const removed = Object.keys(changes).filter(k => bank[k]?.length && !changes[k].length).length;
        if (removed && !await showConfirm('비워 둔 수준 조합 ' + removed + '개의 문장을 자료실에서 삭제할까요? 기존 학생 평어는 유지됩니다.')) return;
        setPending('save');
        try {
            if (!await savePhrases(scope, bank, changes)) {
                await showAlert('다른 기기에서 자료실이 변경되었습니다. 수정한 문장을 복사해 두고 자료실을 다시 열어 주세요.');
                return;
            }
            onBank({...bank, ...changes});
            setDrafts({});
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
            setDrafts(prev => appendPhrases(prev, bank, selected, result));
            showToast('예문을 추가했습니다. 검토한 뒤 자료실에 저장해 주세요.');
        } catch (e) {
            await showAlert(e instanceof Error ? e.message : '예문을 만들지 못했습니다. AI 설정을 확인해 주세요.');
        } finally { setPending(null); }
    };

    return <div className="studio-layout">
        <aside className="studio-side">
            <h3>평가 영역</h3>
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
                    <p>{scope.subject} · {domain}</p>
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
                    disabled={busy || !estimate.calls} onClick={() => setBatch(planPhrases(domains, model, prefs.length, hasText))}>
                    전체 영역 생성 <span>예상 {formatWon(estimate.cost)}</span>
                </button>
                <button className="work-primary" disabled={busy || !dirty} onClick={save}>
                    {pending === 'save' ? '저장 중…' : '자료실 저장' + (dirty ? ' ' + Object.keys(drafts).length + '건' : '')}
                </button>
            </div>
            <p className="comment-note">한 줄에 한 문장씩 작성하세요. 빈칸은 자동 조합할 때 평가 기준을 활용합니다. 저장한 문장은 내 계정에서 같은 평가 계획에 다시 쓸 수 있습니다.</p>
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
        {batch && <PhraseBatchDialog subject={scope.subject} semester={prefs.combined ? '1·2학기 통합' : scope.semester + '학기'}
            settings={settings} length={prefs.length} requests={batch}
            onResult={(items, result) => setDrafts(prev => appendPhrases(prev, bank, items, result))}
            onClose={first => {
                if (first) {
                    setDomain(first.domain);
                    setChosen(first.items.map(a => a.id));
                }
                setBatch(null);
            }} />}
    </div>;
}
