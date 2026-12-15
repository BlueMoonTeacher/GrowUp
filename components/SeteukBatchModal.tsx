import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import type { Student } from '../types';
import { aiModelLabel, estimateTaskCost, formatWon } from '../constants/aiModels.js';
import { StudentNumber } from './StudentNumber';
import './SeteukBatchModal.css';

interface SeteukBatchModalProps {
  students: Student[];
  subject: string;
  semester: string;
  model: string;
  keyWarning?: string;
  onConfirm: (count: number, ids: string[]) => void;
  onClose: () => void;
}

export default function SeteukBatchModal({
  students, subject, semester, model, keyWarning, onConfirm, onClose,
}: SeteukBatchModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [sentenceCount, setSentenceCount] = useState(2);
  const [selectedIds, setSelectedIds] = useState(() => new Set(students.map(student => student.id)));
  const targets = students.filter(student => selectedIds.has(student.id));

  useLayoutEffect(() => {
    const element = dialog.current!;
    // Native modal focus remains inside the dialog and returns to the opener on close.
    element.showModal();
    return () => element.close();
  }, []);

  function toggleStudent(studentId: string) {
    setSelectedIds(previous => {
      const next = new Set(previous);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }

  function confirm() {
    if (!targets.length || keyWarning) return;
    dialog.current?.close();
    onConfirm(sentenceCount, targets.map(student => student.id));
  }

  return (
    <dialog
      ref={dialog}
      className="seteuk-batch"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-warning`}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="seteuk-batch-body">
        <header>
          <h2 id={`${id}-title`}>세특 AI 생성 설정 <span>{semester}학기 {subject}</span></h2>
          <button type="button" aria-label="닫기" onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
          </button>
        </header>

        <div className="seteuk-batch-options" role="group" aria-label="학생별 문장 수">
          <strong>학생별 문장 수</strong>
          <div>
            {[2, 3, 4].map(count => (
              <button key={count} type="button" aria-pressed={sentenceCount === count} onClick={() => setSentenceCount(count)}>
                {count}문장
              </button>
            ))}
          </div>
        </div>

        <div className="seteuk-batch-cost" aria-live="polite" aria-atomic="true">
          <span>{aiModelLabel(model)}</span>
          <strong>{targets.length}명 예상 비용 {formatWon(estimateTaskCost('subject', model, targets.length, sentenceCount))}</strong>
        </div>

        <div className="seteuk-batch-selection">
          <h3 id={`${id}-students`}>학생 선택 <span aria-live="polite" aria-atomic="true"><b>{targets.length}</b> / {students.length}명</span></h3>
          <div>
            <button type="button" onClick={() => setSelectedIds(new Set(students.map(student => student.id)))}>전체 선택</button>
            <button type="button" onClick={() => setSelectedIds(new Set())}>전체 해제</button>
          </div>
        </div>
        <div className="seteuk-batch-list" role="group" aria-labelledby={`${id}-students`}>
          {students.map(student => (
            <label key={student.id}>
              <input type="checkbox" checked={selectedIds.has(student.id)} onChange={() => toggleStudent(student.id)} />
              <StudentNumber student={student} withUnit/>
              <strong>{student.name.hangul}</strong>
            </label>
          ))}
          {!students.length && <p>등록된 학생이 없습니다.</p>}
        </div>

        <footer>
          <p id={`${id}-warning`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10.3 4.3a2 2 0 0 1 3.4 0l8 13.8a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3v.1" />
            </svg>
            {keyWarning || '생성한 세특은 자동으로 저장되며 기존 내용을 덮어쓸 수 있습니다.'}
          </p>
          <div>
            <button type="button" className="work-button" onClick={onClose}>취소</button>
            <button type="button" className="work-primary" disabled={!targets.length || !!keyWarning} onClick={confirm} aria-describedby={`${id}-warning`}>
              {targets.length}명 생성 시작
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
