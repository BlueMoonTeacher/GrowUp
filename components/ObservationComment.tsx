import React, { useState } from 'react';
import { gradeLabels } from '../utils/commentComposer';
import { observationExamples } from '../utils/observationExamples';
import { appendObservation, supports, type ObservationEvidence } from '../utils/observationComment';
import { CommentField } from './CommentField';
import './ObservationComment.css';

type FormatProps = {
    title: string;
    active: boolean;
    busy: boolean;
    onChange: (active: boolean) => void;
    regular: string;
};

export function CommentFormat({title, active, busy, onChange, regular}: FormatProps) {
    return <div className="ob-format" role="group" aria-label={title + ' 평어 형식'}>
        {[regular, '관찰 중심'].map((name, index) =>
            <button type="button" key={name} disabled={busy} aria-pressed={active === !!index}
                onClick={() => onChange(!!index)}>{name}</button>)}
    </div>;
}

type Props = {
    title: string;
    evidence: ObservationEvidence[];
    text: string;
    busy: boolean;
    onChange: (text: string) => void;
    draftFirst?: boolean;
};

export function ObservationComment({title, evidence, text, busy, onChange, draftFirst = false}: Props) {
    const field = <label className="ob-result">{draftFirst ? '관찰 평어 초안' : '관찰 평어'}
        <CommentField rows={draftFirst ? 3 : 2} value={text} readOnly={busy} aria-label={title + ' 관찰 평어'}
            placeholder="어떤 도움을 받았고 어디까지 직접 했는지 적어 주세요."
            onChange={e => onChange(e.currentTarget.value)} />
    </label>;
    const suggestions = <ObservationSuggestions {...{title, evidence, text, busy, onChange}}/>;
    return <div className="ob-editor">
        {draftFirst ? <>
            {field}
            {!busy && <details className="ob-source ob-optional">
                <summary>관찰 예시로 문장 추가</summary>
                {suggestions}
            </details>}
        </> : <>{suggestions}{field}</>}
    </div>;
}

function ObservationSuggestions({title, evidence, text, busy, onChange}: Props) {
    const [topic, setTopic] = useState('');
    const [support, setSupport] = useState('');
    const selected = evidence.find(e => e.item.id === topic) ?? evidence[0];
    const item = selected?.item;
    const examples = item ? observationExamples(item.subject,
        [item.evaluationElement, item.achievementStandard, item.criteria?.[selected.level]].filter(Boolean).join(' ')) : [];

    return <>
        {item && <>
            <div className="ob-selects">
                <label>평가 요소
                    <select disabled={busy} value={item.id} aria-label={title + ' 관찰 평가 요소'}
                        onChange={e => {setTopic(e.target.value); setSupport('');}}>
                        {evidence.map(({item: a}) => <option key={a.id} value={a.id}>
                            {a.semester}학기 · {a.evaluationElement || a.achievementStandard || a.domain}
                        </option>)}
                    </select>
                </label>
                <label>받은 도움 (선택)
                    <select disabled={busy} value={support} aria-label={title + ' 도움 표현'}
                        onChange={e => setSupport(e.target.value)}>
                        <option value="">추가 안 함</option>
                        {supports.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                </label>
            </div>
            <details className="ob-source">
                <summary>{item.domain} · 평가 기준 확인</summary>
                <p><b>{gradeLabels[selected.level]}</b>　{item.criteria?.[selected.level] || item.achievementStandard || '등록한 기준이 없습니다.'}</p>
            </details>
        </>}
        {!!examples.length && <div className="ob-examples" role="group" aria-label={title + ' 관찰 예시'}>
            <p>수업에서 실제로 본 행동만 골라 주세요. 선택한 도움 표현과 함께 한 문장씩 추가됩니다.</p>
            {examples.map(action => {
                const included = text.includes(action);
                return <button type="button" key={action} disabled={busy || included} onClick={() => {
                    onChange(appendObservation(text, action, support));
                    setSupport('');
                }}><span aria-hidden="true">{included ? '✓' : '+'}</span>{action}</button>;
            })}
        </div>}
    </>;
}
