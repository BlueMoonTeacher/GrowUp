import './Attendance.css';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { StudentNumber } from './StudentNumber';
import { AttendanceMark } from './AttendanceMark';
import {
  Arrow, AttendanceFollowUp, PortraitToolbar, RecordLabel, formatSchoolDay,
  pendingDocuments, type PendingDocument,
} from './AttendancePortrait';
import type { Student, AttendanceRecord, AttendanceType, AttendanceCategory } from '../types';
import { ATTENDANCE_TYPES, CATEGORIES } from '../utils/attendanceUtils';
import type { AppSettings } from '../App';
import { useModal } from '../context/ModalContext';

interface AttendanceLogProps {
  student: Student;
  students: Student[];
  toolbar: HTMLDivElement | null;
  onSelectStudent: (student: Student) => void;
  onOverview: () => void;
  onUpdateStudent: (student: Student) => Promise<void>;
  settings: AppSettings;
}

const AUTHORIZED_SUB_TYPES = ['교외체험학습', '법정감염병', '대회참가', '경조사', '기타'];
const ABSENCE_FORM = '결석계(담임확인서)';
const MEDICAL_FORM = '진료확인서';

function documentsFor(category: AttendanceCategory, sub = AUTHORIZED_SUB_TYPES[0]) {
  let names: string[] = [];
  if (category === '질병') names = [ABSENCE_FORM];
  if (category === '인정') {
    names = sub === '교외체험학습' ? ['체험학습 신청서', '체험학습 보고서']
      : sub === '법정감염병' ? [MEDICAL_FORM] : ['출결인정서류'];
  }
  return names.map(name => ({ name, submitted: false }));
}

type FormFields = Pick<AttendanceRecord, 'category' | 'type' | 'note' | 'documents'> & { sub: string };

function readFields(record?: AttendanceRecord): FormFields {
  if (!record) return { type: '결석', category: '질병', sub: AUTHORIZED_SUB_TYPES[0], note: '', documents: documentsFor('질병') };
  const { type, category, note, documents = [] } = record;
  const names = documents.map(d => d.name).join(' ');
  const sub = names.includes('체험학습') ? '교외체험학습' : names.includes(MEDICAL_FORM) ? '법정감염병'
    : names.includes('대회') ? '대회참가' : names.includes('경조사') ? '경조사' : '기타';
  return { type, category, note: note || '', documents, sub };
}

interface Receipt {
  studentId: string;
  recordId: string;
  date: string;
  index: number;
  name: string;
}

function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

const AttendanceLog = ({
  student, students, toolbar, onSelectStudent, onOverview, onUpdateStudent, settings,
}: AttendanceLogProps): React.ReactElement => {
  const { showAlert, showConfirm, showToast } = useModal();
  const portrait = !!toolbar;
  const root = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDates, setSelectedDates] = useState<Set<string>>(() => new Set(portrait ? [dateKey(currentDate)] : []));
  const [multiple, setMultiple] = useState(false);
  const [dragStartDay, setDragStartDay] = useState<number | null>(null);
  const [dragEndDay, setDragEndDay] = useState<number | null>(null);
  const [draft, setDraft] = useState<FormFields | null>(null);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [isMobileCalendarOpen, setIsMobileCalendarOpen] = useState(true);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const prefix = dateKey(currentDate).slice(0, 7);
  const getDateStr = (day: number) => prefix + '-' + String(day).padStart(2, '0');
  const today = new Date();
  const currentDay = dateKey(today).startsWith(prefix) ? today.getDate() : 0;
  const selected = Array.from(selectedDates).sort();
  // 다중 선택은 가장 먼저 선택한 날짜를 기준으로 편집하고, 표시만 날짜순으로 정렬한다.
  const primary = selectedDates.values().next().value || getDateStr(currentDay || 1);
  const studentIndex = students.findIndex(s => s.id === student.id);
  const recordsMap = useMemo(() => Object.fromEntries((student.attendanceRecords ?? []).map(r => [r.date, r])), [student.attendanceRecords]);
  const monthEntries = Object.values(recordsMap).filter(record => record.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));
  const pending = useMemo(() => portrait ? pendingDocuments(mine ? [student] : students, prefix) : [],
    [portrait, mine, student, students, prefix]);

  const fields = draft ?? readFields(recordsMap[primary]);
  const { type: formType, category: formCategory, sub: authorizedSubCategory, note: formNote, documents: formDocs } = fields;
  const change = (next: Partial<FormFields>) => setDraft({ ...fields, ...next });
  const setFormType = (type: AttendanceType) => change({ type });
  const setFormNote = (note: string) => change({ note });
  const setFormDocs = (documents: AttendanceRecord['documents']) => change({ documents });
  const handleCategoryChange = (category: AttendanceCategory) => {
    if (category !== formCategory) change({ category, sub: AUTHORIZED_SUB_TYPES[0], documents: documentsFor(category) });
  };
  const handleSubCategoryChange = (sub: string) => {
    if (sub !== authorizedSubCategory) change({ sub, documents: documentsFor('인정', sub) });
  };
  const toggleDoc = (index: number) => setFormDocs(formDocs.map((doc, i) =>
    i === index ? { ...doc, submitted: !doc.submitted } : doc));

  // 학생을 바꿀 때는 날짜만 유지한다. 다른 학생의 입력값은 넘기지 않는다.
  useEffect(() => {
    setDraft(null);
    setMultiple(false);
    setDragStartDay(null);
    setDragEndDay(null);
    setIsMobileCalendarOpen(true);
    setSelectedDates(portrait ? new Set([primary]) : new Set());
  }, [student.id]);

  useEffect(() => {
    if (portrait) {
      if (!selected.length) setSelectedDates(new Set([primary]));
      setMultiple(selected.length > 1);
    }
  }, [portrait]);

  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(null), 6500);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  const mayLeave = async () => !saving && (!draft || await showConfirm(
    '저장하지 않은 출결 입력을 취소하고 이동할까요?', '출결 입력 중', '이동'
  ));
  const openOne = (date: string) => {
    setSelectedDates(new Set([date]));
    setMultiple(false);
    setDraft(null);
  };
  const jump = (section: 'cal' | 'history' | 'pending' | 'edit') => {
    root.current?.querySelector('.' + section)?.scrollIntoView({ block: section === 'edit' ? 'nearest' : 'start' });
  };
  const openRecord = async (owner: Student, date: string, reveal = false) => {
    if (!await mayLeave()) return;
    openOne(date);
    if (owner.id !== student.id) onSelectStudent(owner);
    if (reveal) requestAnimationFrame(() => jump('edit'));
  };
  const switchMonth = async (date: Date) => {
    if (portrait && !await mayLeave()) return;
    setCurrentDate(date);
    if (portrait) openOne(dateKey(date));
    else clear();
  };
  const clear = () => {
    setDraft(null);
    setSelectedDates(new Set());
    setIsMobileCalendarOpen(true);
  };
  const selectDate = (date: string) => {
    if (saving) return;
    if (portrait && !multiple) {
      if (primary !== date) void openRecord(student, date);
      return;
    }
    setIsMobileCalendarOpen(false);
    const next = new Set(selectedDates);
    if (next.has(date)) next.delete(date);
    else next.add(date);
    if (!next.size) {
      if (!portrait) clear();
      return;
    }
    setSelectedDates(next);
  };

  useEffect(() => {
    if (dragStartDay === null || dragEndDay === null) return;
    const finish = () => {
      const from = Math.min(dragStartDay, dragEndDay);
      const to = Math.max(dragStartDay, dragEndDay);
      const next = new Set(!portrait || multiple ? selectedDates : []);
      for (let d = from; d <= to; d++) next.add(getDateStr(d));
      setSelectedDates(next);
      setMultiple(portrait && next.size > 1);
      setIsMobileCalendarOpen(false);
      setDragStartDay(null);
      setDragEndDay(null);
    };
    window.addEventListener('mouseup', finish);
    return () => window.removeEventListener('mouseup', finish);
  }, [dragStartDay, dragEndDay, prefix, selectedDates, multiple, portrait]);

  const handleMouseDown = (day: number, e: React.MouseEvent) => {
    if (e.shiftKey && e.button === 0 && !saving) {
      e.preventDefault();
      setDragStartDay(day);
      setDragEndDay(day);
    }
  };
  const handleMouseEnter = (day: number) => {
    if (dragStartDay !== null) setDragEndDay(day);
  };

  const handleSave = async (nextStudent?: Student) => {
    if (saving || !selected.length) return;
    if (portrait && selected.length > 1 && selected.some(date => recordsMap[date]) &&
      !await showConfirm('선택한 날짜에 기존 기록이 있습니다. ' + selected.length + '일을 같은 내용으로 저장할까요?', '출결 일괄 저장', '저장')) return;
    const others = (student.attendanceRecords || []).filter(r => !selectedDates.has(r.date));
    const records = selected.map(date => ({
      ...recordsMap[date],
      id: recordsMap[date]?.id || Math.random().toString(36).slice(2, 11), date,
      type: formType, category: formCategory, note: formNote, documents: formDocs,
    }));
    setSaving(true);
    try {
      await onUpdateStudent({ ...student, attendanceRecords: [...others, ...records] });
      setDraft(null);
      if (receipt?.studentId === student.id && selectedDates.has(receipt.date)) setReceipt(null);
      if (portrait) {
        openOne(primary);
        showToast(student.name.hangul + ' · ' + (selected.length === 1 ? formatSchoolDay(primary) : selected.length + '일') + ' ' + formType + ' 저장됨');
        if (nextStudent) onSelectStudent(nextStudent);
      } else {
        await showAlert(`${selected.length}건의 출결 기록이 저장되었습니다.`);
      }
    } catch {
      await showAlert('출결을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (saving || !selected.length) return;
    const confirmed = await showConfirm(`선택한 ${selected.length}개의 날짜에 대한 출결 기록을 삭제하시겠습니까?`);
    if (!confirmed) return;
    setSaving(true);
    try {
      await onUpdateStudent({ ...student, attendanceRecords: (student.attendanceRecords || []).filter(r => !selectedDates.has(r.date)) });
      if (portrait) openOne(primary);
      else clear();
      setReceipt(null);
    } catch {
      await showAlert('출결 기록을 삭제하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  // 되돌리기도 현재 기록에서 해당 서류 한 건만 변경해 다른 입력을 보존한다.
  const updateDocument = async (target: Receipt, submitted: boolean) => {
    if (saving) return;
    const owner = students.find(s => s.id === target.studentId);
    const record = owner?.attendanceRecords?.find(r => r.id === target.recordId && r.date === target.date);
    const doc = record?.documents?.[target.index];
    if (!owner || !record || !doc || doc.name !== target.name || doc.submitted === submitted) {
      setReceipt(null);
      return;
    }
    if (owner.id === student.id && selectedDates.has(target.date) && draft) {
      await showAlert('이 날짜에 입력 중인 내용이 있습니다. 먼저 저장해 주세요.');
      return;
    }
    const attendanceRecords = owner.attendanceRecords.map(r => r !== record ? r : {
      ...r, documents: r.documents.map((d, i) => i === target.index ? { ...d, submitted } : d),
    });
    setSaving(true);
    try {
      await onUpdateStudent({ ...owner, attendanceRecords });
      setReceipt(submitted ? target : null);
      if (!submitted) showToast('제출 처리를 되돌렸습니다.');
    } catch {
      await showAlert('서류 제출 상태를 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };
  const receive = ({ student: owner, record, index }: PendingDocument) => updateDocument({
    studentId: owner.id, recordId: record.id, date: record.date, index, name: record.documents[index].name,
  }, true);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDay = new Date(year, month, 1).getDay();
  const cells = startDay + daysInMonth;
  const days = Array.from({ length: portrait ? Math.ceil(cells / 7) * 7 : cells },
    (_, i) => i < startDay || i >= cells ? null : i - startDay + 1);
  const schoolYear = Number(settings.schoolYear) || year;
  const annual = Object.values(recordsMap).filter(r => r.date >= schoolYear + '-03-01' && r.date < (schoolYear + 1) + '-03-01');
  const totals = (
    <table className="att-totals">
      <thead><tr><th>출결 현황</th>{ATTENDANCE_TYPES.map(t => <th key={t.type}>{t.label}</th>)}</tr></thead>
      <tbody>
        <tr><th>{month + 1}월</th>{ATTENDANCE_TYPES.map(t => <td key={t.type}>{monthEntries.filter(r => r.type === t.type).length}</td>)}</tr>
        <tr><th>{schoolYear}학년도 누계</th>{ATTENDANCE_TYPES.map(t => <td key={t.type}>{annual.filter(r => r.type === t.type).length}</td>)}</tr>
      </tbody>
    </table>
  );

  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, day: number) => {
    const offset: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!offset[event.key]) return;
    event.preventDefault();
    calendarRef.current?.querySelector<HTMLButtonElement>(`[data-date="${day + offset[event.key]}"]`)?.focus();
  };
  const save = () => void handleSave();
  const hotkey = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && selected.length) {
      event.preventDefault();
      if (!event.repeat) save();
    }
  };
  const calendar = (
    <div className={portrait ? 'att-sheet cal' : 'att-calendar att-sheet'}>
      <div className="att-toolbar">
        <div className="att-month">
          <button aria-label="이전 달" onClick={() => switchMonth(new Date(year, month - 1, 1))}><Arrow prev/></button>
          <h2 aria-live="polite">{year}년 {month + 1}월</h2>
          <button aria-label="다음 달" onClick={() => switchMonth(new Date(year, month + 1, 1))}><Arrow/></button>
        </div>
        <button className="work-button" onClick={() => switchMonth(new Date())}>{portrait ? '오늘' : '이번 달'}</button>
        {portrait ? <div className="mode">
          <button className="work-button" aria-pressed={multiple}
            onClick={() => {
              if (multiple) setSelectedDates(new Set([primary]));
              setMultiple(!multiple);
            }}>
            {multiple ? '여러 날짜 선택 중 · ' + selected.length + '일' : '여러 날짜 선택'}
          </button>
        </div> : selected.length > 0 && <button className="att-mobile work-button" onClick={() => setIsMobileCalendarOpen(false)}>선택 완료</button>}
      </div>
      <div className="att-week">{['일','월','화','수','목','금','토'].map(day => <span key={day}>{day}</span>)}</div>
      <div className="att-days" ref={calendarRef}>
        {days.map((day, i) => {
          if (!day) return <div key={`blank-${i}`} />;
          const date = getDateStr(day);
          const record = recordsMap[date];
          const inRange = dragStartDay !== null && dragEndDay !== null && day >= Math.min(dragStartDay, dragEndDay) && day <= Math.max(dragStartDay, dragEndDay);
          return <button key={date} type="button" data-date={day} data-day={day}
            aria-pressed={selectedDates.has(date) || inRange}
            aria-current={currentDay === day ? 'date' : undefined}
            aria-label={`${month + 1}월 ${day}일${record ? ' ' + record.category + ' ' + record.type : ''}`}
            title={record ? `${record.type} · ${record.category} ${record.note || ''}` : date}
            onMouseDown={event => handleMouseDown(day, event)}
            onMouseEnter={() => handleMouseEnter(day)}
            onClick={event => { if (!event.shiftKey || event.detail === 0) selectDate(date); }}
            onKeyDown={event => moveFocus(event, day)}>
            {portrait ? <span className="num"><span className="att-day">{day}</span>{currentDay === day && <small>오늘</small>}</span>
              : <span className="att-day">{day}</span>}
            {record && (portrait ? <RecordLabel type={record.type} category={record.category}/> :
              <span className="att-day-mark"><AttendanceMark type={record.type} category={record.category}/><span>{record.type}</span></span>)}
          </button>;
        })}
      </div>
      {!portrait && totals}
    </div>
  );

  const options = <>
    <fieldset><legend>{portrait ? '출결 유형' : '유형 선택'}</legend><div className="att-options">
      {ATTENDANCE_TYPES.map(t => <button key={t.type} aria-pressed={formType === t.type} onClick={() => setFormType(t.type)}>
        {!portrait && <AttendanceMark type={t.type} category={formCategory}/>}{t.label}
      </button>)}
    </div></fieldset>
    <fieldset><legend>사유 구분</legend><div className="att-options">
      {CATEGORIES.map(c => <button key={c.category} title={c.label} aria-pressed={formCategory === c.category} onClick={() => handleCategoryChange(c.category)}>
        {!portrait && <AttendanceMark type={formType} category={c.category}/>}{c.category === '인정' ? '출석인정' : c.category}
      </button>)}
    </div></fieldset>
    {formCategory === '인정' && (portrait ?
      <label className="att-note">인정 사유<select value={authorizedSubCategory} onChange={e => handleSubCategoryChange(e.target.value)}>
        {AUTHORIZED_SUB_TYPES.map(sub => <option key={sub}>{sub}</option>)}
      </select></label> :
      <fieldset><legend>인정 사유 상세</legend><div className="att-inline">
        {AUTHORIZED_SUB_TYPES.map(sub => <button key={sub} className="work-button" aria-pressed={authorizedSubCategory === sub} onClick={() => handleSubCategoryChange(sub)}>{sub}</button>)}
      </div></fieldset>)}
    <label className="att-note">상세 사유
      <input value={formNote} onChange={e => setFormNote(e.target.value)} placeholder={formCategory === '인정' ? '예시  가족체험학습' : '예시  감기, 병원 방문'} />
    </label>
  </>;
  const hasCert = formDocs.some(d => d.name === MEDICAL_FORM);
  const documents = (
    <div className={portrait ? 'docs' : undefined}>
      <div className="att-inline">
        <h4>{portrait ? '제출 서류' : '제출 서류 관리'}</h4>
        {!portrait && formCategory === '질병' && <button className="att-link" onClick={() =>
          setFormDocs([{ name: hasCert ? ABSENCE_FORM : MEDICAL_FORM, submitted: false }])}>
          {hasCert ? '3일 미만 (결석계)' : '3일 이상 (진료확인서)'}
        </button>}
      </div>
      {portrait && formCategory === '질병' && <div className="att-options">
        {[ABSENCE_FORM, MEDICAL_FORM].map((name, i) => <button key={name} aria-pressed={hasCert === Boolean(i)}
          onClick={() => { if (hasCert !== Boolean(i)) setFormDocs([{ name, submitted: false }]); }}>
          {i === 0 ? '3일 미만' : '3일 이상'}
        </button>)}
      </div>}
      {formDocs.length > 0 ? formDocs.map((doc, idx) => <label className="att-doc" key={idx}>
        <input type="checkbox" checked={doc.submitted} onChange={() => toggleDoc(idx)} />
        {doc.name}{doc.submitted ? <b>제출완료</b> : portrait && <b className="due">미제출</b>}
      </label>) : <p className="att-help">필요한 증빙 서류가 없습니다.</p>}
      {portrait && <div className="result" aria-live="polite">
        <span>기록할 내용</span><RecordLabel type={formType} category={formCategory}/><strong>{formCategory === '인정' ? '출석인정' : formCategory}</strong>
      </div>}
    </div>
  );

  if (toolbar) {
    const next = students[studentIndex + 1];
    return <>
      {createPortal(<PortraitToolbar students={students} index={studentIndex} busy={saving} pendingCount={pending.length}
        onStudent={owner => openRecord(owner, primary)} onJump={jump}
        onOverview={async () => { if (await mayLeave()) onOverview(); }} />, toolbar)}
      <div className="att-root att-stack" ref={root} onKeyDown={hotkey} aria-busy={saving} inert={saving}>
        {calendar}
        <section className="att-sheet edit">
          <div className="att-toolbar">
            <h2><StudentNumber student={student} withUnit/> {student.name.hangul}</h2>
            <strong className="date" aria-live="polite">{selected.length > 1 ?
              (month + 1) + '월 ' + selected.map(d => Number(d.slice(-2))).join('·') + '일' : formatSchoolDay(primary)}</strong>
            <div className="button-group">
              {selected.some(date => recordsMap[date]) && <button className="att-danger att-link" onClick={handleDelete}>기록 삭제</button>}
              {next && selected.length === 1 && <button className="work-button" onClick={() => handleSave(next)}>저장 후 다음 학생<Arrow/></button>}
              <button className="work-button work-primary" title="저장 (Ctrl / ⌘ + S)" onClick={save}>
                {saving ? '저장 중' : selected.length > 1 ? selected.length + '일 저장' : '저장'}
              </button>
            </div>
          </div>
          <div className="att-fields"><div className="edit-fields">{options}</div>{documents}</div>
        </section>
        <AttendanceFollowUp student={student} month={month + 1} entries={monthEntries} totals={totals}
          pending={pending} mine={mine} setMine={setMine} onOpen={(owner, date) => openRecord(owner, date, true)}
          onReceive={receive}/>
      </div>
      {receipt && <div className="notice" role="status">
        {students.find(s => s.id === receipt.studentId)?.name.hangul} · {receipt.name} 제출 처리됨
        <button disabled={saving} onClick={() => updateDocument(receipt, false)}>되돌리기</button>
      </div>}
    </>;
  }

  return (
    <div className="att-root" onKeyDown={hotkey}>
      <div className="att-layout" data-calendar={isMobileCalendarOpen || !selected.length}>
        {calendar}
        <section className="att-editor att-sheet">
          <div className="att-toolbar">
            <div><h3><StudentNumber student={student} withUnit/> {student.name.hangul}</h3>
            <p aria-live="polite">{selected.length > 1 ? `${selected.length}일 선택됨` : selected.length ? `${month + 1}월 ${Number(selected[0].slice(-2))}일 출결 기록` : `${month+1}월 출결 기록`}</p></div>
            <button className="work-button work-primary" disabled={!selected.length || saving} onClick={save} title="저장하기 (Ctrl / ⌘ + S)">
              <svg viewBox="0 0 24 24"><path d="M4 3h12l5 5v13H3V3zm3 0v6h9V3M7 21v-7h10v7"/></svg>
              {saving ? '저장 중' : '저장하기'}
            </button>
          </div>
          {!selected.length ? <div className="att-fields">
            <p>달력에서 출결을 입력할 날짜를 선택하세요.</p>
            <p className="att-help">여러 날짜를 누르거나 Shift 키를 누른 채 드래그하면 한 번에 입력할 수 있습니다.</p>
            <h4>이달의 기록 {monthEntries.length}건</h4>
            {monthEntries.map(record => <button key={record.date} className="att-entry" onClick={() => selectDate(record.date)}>
              <span>{month + 1}월 {Number(record.date.slice(-2))}일</span>
              <AttendanceMark type={record.type} category={record.category}/>
              <b>{record.type} · {record.category}</b>
              <svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>
            </button>)}
          </div> : <div className="att-fields">
            <div className="att-inline">
              <button className="att-mobile work-button" onClick={() => setIsMobileCalendarOpen(true)}>달력 열기</button>
              <button className="att-link" onClick={clear}>선택 해제</button>
              {selected.some(date => recordsMap[date]) && <button disabled={saving} className="att-link att-danger" onClick={handleDelete}>선택된 기록 삭제</button>}
            </div>
            {selected.length > 1 && <p className="att-help">{selected.map(d => Number(d.slice(-2)) + '일').join(', ')}</p>}
            {options}
            {documents}
          </div>}
        </section>
      </div>
    </div>
  );
};

export default AttendanceLog;
