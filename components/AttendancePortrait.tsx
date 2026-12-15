import React from 'react';
import type { Student, AttendanceRecord } from '../types';
import { StudentNumber } from './StudentNumber';
import { AttendanceMark } from './AttendanceMark';
import './AttendancePortrait.css';

export function formatSchoolDay(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일 (${'일월화수목금토'[new Date(year, month - 1, day).getDay()]})`;
}

export function Arrow({ prev = false }: { prev?: boolean }) {
  return <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true">
    <path d={prev ? 'M15 5 8 12l7 7' : 'm9 5 7 7-7 7'} />
  </svg>;
}

export function RecordLabel({ type, category }: Pick<AttendanceRecord, 'type' | 'category'>) {
  return <span className="record-label"><AttendanceMark type={type} category={category}/>{type}</span>;
}

interface ToolbarProps {
  portrait: boolean;
  busy: boolean;
  pendingCount: number;
  onOverview: () => void;
  onJump: (section: 'cal' | 'history' | 'pending') => void;
}

export function AttendanceToolbar({ portrait, busy, pendingCount, onOverview, onJump }: ToolbarProps) {
  return <>
    <nav className="work-tabs" aria-label="출결관리 보기">
      <button aria-current="page" onClick={() => onJump('cal')}>개별</button>
      <button disabled={busy} onClick={onOverview}>전체</button>
    </nav>
    {portrait && <nav className="jump" aria-label="빠른 이동">
      <button onClick={() => onJump('cal')}>입력</button>
      <button onClick={() => onJump('history')}>이달 기록</button>
      <button onClick={() => onJump('pending')}>미제출 서류 <b>{pendingCount}</b></button>
    </nav>}
  </>;
}

interface StudentPickerProps {
  students: Student[];
  index: number;
  busy: boolean;
  date: string;
  onStudent: (student: Student) => void;
}

export function AttendanceStudentPicker({ students, index, busy, date, onStudent }: StudentPickerProps) {
  const current = students[index];
  return (
    <div className="work-actions att-student-picker">
      <button className="work-button" disabled={busy || index <= 0} aria-label="이전 학생" onClick={() => onStudent(students[index - 1])}><Arrow prev/></button>
      <select className="work-button mobile-students" value={current?.id ?? ''} data-gender={current?.gender?.trim()}
        disabled={busy} aria-label="학생 선택" onChange={e => {
          const next = students.find(s => s.id === e.target.value);
          if (next) onStudent(next);
        }}>
        {students.map(s => {
          const record = s.attendanceRecords?.find(r => r.date === date);
          return <option key={s.id} value={s.id} data-gender={s.gender?.trim()}>
            {s.number}번 {s.name.hangul}{s.gender ? ' · ' + s.gender : ''}{record ? ' · ' + record.type : ''}
          </option>;
        })}
      </select>
      <button className="work-button" disabled={busy || !students[index + 1]} aria-label="다음 학생" onClick={() => onStudent(students[index + 1])}><Arrow/></button>
    </div>
  );
}

export interface PendingDocument {
  student: Student;
  record: AttendanceRecord;
  index: number;
}

export function pendingDocuments(students: Student[], month: string): PendingDocument[] {
  return students.flatMap(student => (student.attendanceRecords ?? [])
    .filter(record => record.date.startsWith(month))
    .flatMap(record => (record.documents ?? []).flatMap((doc, index) =>
      doc.submitted ? [] : [{ student, record, index }])))
    .sort((a, b) => a.record.date.localeCompare(b.record.date));
}

interface FollowUpProps {
  student: Student;
  month: number;
  entries: AttendanceRecord[];
  totals: React.ReactNode;
  pending: PendingDocument[];
  mine: boolean;
  setMine: (value: boolean) => void;
  onOpen: (student: Student, date: string) => void;
  onReceive: (item: PendingDocument) => void;
}

export function AttendanceFollowUp({ student, month, entries, totals, pending, mine, setMine, onOpen, onReceive }: FollowUpProps) {
  return <>
    <section className="att-sheet history">
      <div className="att-toolbar">
        <h2>{student.name.hangul}의 {month}월 기록 <small>{entries.length}건</small></h2>
        <span className="caption">기록을 누르면 해당 날짜가 열립니다</span>
      </div>
      {entries.length ? <div className="rows">
        {entries.slice().reverse().map(record => (
          <button className="line history-row" key={record.date} onClick={() => onOpen(student, record.date)}>
            <strong>{formatSchoolDay(record.date)}</strong>
            <RecordLabel type={record.type} category={record.category}/>
            <span>{record.category === '인정' ? '출석인정' : record.category}</span>
            <span className="ellipsis">{record.note || '—'}</span>
            {!record.documents?.length ? <span className="caption">서류 없음</span>
              : record.documents.some(d => !d.submitted) ? <span className="due">서류 미제출</span>
              : <span className="done">제출 완료</span>}
            <Arrow/>
          </button>
        ))}
      </div> : <p className="empty">이달에 등록한 출결이 없습니다.</p>}
      {totals}
    </section>
    <section className="att-sheet pending">
      <div className="att-toolbar">
        <h2>{month}월 미제출 서류 <small className="due">{pending.length}건</small></h2>
        <div className="att-split">
          <button aria-pressed={!mine} onClick={() => setMine(false)}>학급 전체</button>
          <button aria-pressed={mine} onClick={() => setMine(true)}>선택 학생</button>
        </div>
      </div>
      {pending.length ? <div className="rows">
        {pending.map(item => {
          const { student: owner, record, index } = item;
          return <div className="pending-row" key={owner.id + '-' + record.date + '-' + index}>
            <button className="line" onClick={() => onOpen(owner, record.date)}>
              <strong><StudentNumber student={owner} withUnit/> {owner.name.hangul}</strong>
              <span>{formatSchoolDay(record.date)}</span>
              <span>{record.category === '인정' ? '출석인정' : record.category} {record.type}</span>
              <span>{record.documents[index].name}</span>
            </button>
            <button className="work-button" onClick={() => onReceive(item)}>제출 처리</button>
          </div>;
        })}
      </div> : <p className="empty">미제출 서류가 없습니다.</p>}
    </section>
  </>;
}
