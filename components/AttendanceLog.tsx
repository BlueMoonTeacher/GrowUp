
import './Attendance.css';
import { StudentNumber } from './StudentNumber';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Student, AttendanceRecord, AttendanceType, AttendanceCategory } from '../types';
import { getAttendanceSymbol, ATTENDANCE_TYPES, CATEGORIES } from '../utils/attendanceUtils';
import { AppSettings } from '../App';
import { useModal } from '../context/ModalContext';

interface AttendanceLogProps {
  student: Student;
  onUpdateStudent: (student: Student) => Promise<void>;
  settings: AppSettings;
}

const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();
const AUTHORIZED_SUB_TYPES = ['교외체험학습', '법정감염병', '대회참가', '경조사', '기타'];

const AttendanceLog = ({ student, onUpdateStudent, settings }: AttendanceLogProps): React.ReactElement => {
  const { showAlert, showConfirm } = useModal();
  const [currentDate, setCurrentDate] = useState(new Date());
  // Changed to Set for multi-selection
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set());
  
  // Selection Logic for Shift+Drag (Range Selection)
  const [dragStartDay, setDragStartDay] = useState<number | null>(null);
  const [dragEndDay, setDragEndDay] = useState<number | null>(null);
  
  // Form State
  const [formType, setFormType] = useState<AttendanceType>('결석');
  const [formCategory, setFormCategory] = useState<AttendanceCategory>('질병');
  const [authorizedSubCategory, setAuthorizedSubCategory] = useState<string>('교외체험학습');
  const [formNote, setFormNote] = useState('');
  const [formDocs, setFormDocs] = useState<{name: string, submitted: boolean}[]>([]);

  // Mobile Calendar Toggle State
  const calendarRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [isMobileCalendarOpen, setIsMobileCalendarOpen] = useState(true);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Reset selection when student changes
  useEffect(() => {
    setSelectedDates(new Set());
    setDragStartDay(null);
    setDragEndDay(null);
    setIsMobileCalendarOpen(true); // Always open calendar when student changes
  }, [student.id]);

  const getDateStr = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  // Global mouseup listener to commit drag selection
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (dragStartDay !== null && dragEndDay !== null) {
        const start = Math.min(dragStartDay, dragEndDay);
        const end = Math.max(dragStartDay, dragEndDay);
        
        setSelectedDates(prev => {
          const newSet = new Set<string>(prev);
          for (let i = start; i <= end; i++) {
            newSet.add(getDateStr(i));
          }
          return newSet;
        });
        setIsMobileCalendarOpen(false);
      }
      setDragStartDay(null);
      setDragEndDay(null);
    };

    if (dragStartDay !== null) {
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }

    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [dragStartDay, dragEndDay, year, month]);

  const suggestDocuments = (category: AttendanceCategory, subCategory: string) => {
      if (category === '질병') {
          return [{ name: '결석계(담임확인서)', submitted: false }];
      }
      if (category === '인정') {
          if (subCategory === '교외체험학습') {
               return [
                  { name: '체험학습 신청서', submitted: false },
                  { name: '체험학습 보고서', submitted: false }
              ];
          } else if (subCategory === '법정감염병') {
              return [{ name: '진료확인서', submitted: false }];
          } else {
              return [{ name: '출결인정서류', submitted: false }];
          }
      }
      return [];
  };

  const recordsMap = useMemo(() => {
      const map: Record<string, AttendanceRecord> = {};
      (student.attendanceRecords || []).forEach(r => {
          map[r.date] = r;
      });
      return map;
  }, [student.attendanceRecords]);

  const handlePrevMonth = () => {
      setCurrentDate(new Date(year, month - 1, 1));
      setSelectedDates(new Set()); // Clear selection on month change
  };

  const handleNextMonth = () => {
      setCurrentDate(new Date(year, month + 1, 1));
      setSelectedDates(new Set()); // Clear selection on month change
  };

  // Helper: Add or remove date to selection, and populate form if it's the first selection
  const selectDate = (dateStr: string) => {
      // On mobile, collapse calendar when a date is selected
      setIsMobileCalendarOpen(false);

      const next = new Set(selectedDates);
      const wasSelected = next.has(dateStr);
      if (wasSelected) next.delete(dateStr);
      else next.add(dateStr);
      setSelectedDates(next);
      // Removing an extra date from an in-progress batch must preserve the draft.
      if (!wasSelected && next.size === 1) {
        const existing = recordsMap[dateStr];
        if (existing) {
             setFormType(existing.type);
             setFormCategory(existing.category);
             setFormNote(existing.note);
             setFormDocs(existing.documents || []);

             if (existing.category === '인정') {
                const docNames = existing.documents?.map(d => d.name) || [];
                if (docNames.some(n => n.includes('체험학습'))) {
                    setAuthorizedSubCategory('교외체험학습');
                } else if (docNames.some(n => n.includes('진료확인서'))) {
                    setAuthorizedSubCategory('법정감염병');
                } else if (docNames.some(n => n.includes('대회'))) {
                    setAuthorizedSubCategory('대회참가');
                } else if (docNames.some(n => n.includes('경조사'))) {
                    setAuthorizedSubCategory('경조사');
                } else {
                    setAuthorizedSubCategory('기타');
                }
             } else {
                 setAuthorizedSubCategory('교외체험학습');
             }
        } else {
             // Reset form defaults for new entry
             setFormType('결석');
             setFormCategory('질병');
             setAuthorizedSubCategory('교외체험학습');
             setFormNote('');
             setFormDocs(suggestDocuments('질병', '교외체험학습'));
        }
      }
  };

  const handleMouseDown = (day: number, e: React.MouseEvent) => {
      if (e.shiftKey && e.button === 0) {
          e.preventDefault(); // Prevent text selection during drag
          setDragStartDay(day);
          setDragEndDay(day);
          if (!selectedDates.size) {
            selectDate(getDateStr(day));
            setIsMobileCalendarOpen(true);
          }
      }
  };

  const handleMouseEnter = (day: number) => {
      if (dragStartDay !== null) {
          setDragEndDay(day);
      }
  };

  const handleSave = async () => {
      if (selectedDates.size === 0) return;

      const datesToUpdate: string[] = Array.from(selectedDates);
      
      // 1. Filter out existing records for these dates to prevent duplicates
      let updatedRecords = (student.attendanceRecords || []).filter(r => !selectedDates.has(r.date));

      // 2. Create new records for all selected dates
      const newRecords: AttendanceRecord[] = datesToUpdate.map(date => ({
          id: recordsMap[date]?.id || Math.random().toString(36).substr(2, 9),
          date: date,
          type: formType,
          category: formCategory,
          note: formNote,
          documents: formDocs
      }));
      
      updatedRecords = [...updatedRecords, ...newRecords];

      setSaving(true);
      try {
        await onUpdateStudent({ ...student, attendanceRecords: updatedRecords });
        await showAlert(`${selectedDates.size}건의 출결 기록이 저장되었습니다.`);
      } catch {
        await showAlert('출결을 저장하지 못했습니다. 다시 시도해 주세요.');
      } finally {
        setSaving(false);
      }
  };

  const handleDelete = async () => {
      if (selectedDates.size === 0) return;
      
      const confirmed = await showConfirm(`선택한 ${selectedDates.size}개의 날짜에 대한 출결 기록을 삭제하시겠습니까?`);
      if (!confirmed) return;

      const updatedRecords = (student.attendanceRecords || []).filter(r => !selectedDates.has(r.date));
      await onUpdateStudent({ ...student, attendanceRecords: updatedRecords });
      
      setSelectedDates(new Set()); // Clear selection after delete
  };

  const handleCategoryChange = (cat: AttendanceCategory) => {
      setFormCategory(cat);
      
      let sub = authorizedSubCategory;
      if (cat === '인정') {
          sub = '교외체험학습'; // Default
          setAuthorizedSubCategory(sub);
      }
      setFormDocs(suggestDocuments(cat, sub));
  };

  const handleSubCategoryChange = (sub: string) => {
      setAuthorizedSubCategory(sub);
      setFormDocs(suggestDocuments('인정', sub));
  };

  const toggleDoc = (index: number) => {
      setFormDocs(prev => prev.map((doc, i) => i === index ? { ...doc, submitted: !doc.submitted } : doc));
  };

  // Calendar Rendering Logic
  const daysInMonth = getDaysInMonth(year, month);
  const startDay = getFirstDayOfMonth(year, month);
  const days = [];
  for (let i = 0; i < startDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);

  // Stats Calculation
  const { annualStats, monthlyStats } = useMemo(() => {
      const annual = { '결석': 0, '지각': 0, '조퇴': 0, '결과': 0 };
      const monthly = { '결석': 0, '지각': 0, '조퇴': 0, '결과': 0 };
      
      const schoolYearStr = settings.schoolYear || String(new Date().getFullYear());
      const schoolYear = parseInt(schoolYearStr, 10);
      const startOfYear = new Date(schoolYear, 2, 1); 
      const endOfYear = new Date(schoolYear + 1, 1, 29); 

      (student.attendanceRecords || []).forEach(r => {
          const rDate = new Date(r.date);
          
          if (!isNaN(rDate.getTime()) && rDate >= startOfYear && rDate <= endOfYear) {
             if (annual[r.type] !== undefined) annual[r.type]++;
          }

          if (!isNaN(rDate.getTime()) && rDate.getFullYear() === year && rDate.getMonth() === month) {
             if (monthly[r.type] !== undefined) monthly[r.type]++;
          }
      });
      return { annualStats: annual, monthlyStats: monthly };
  }, [student.attendanceRecords, settings.schoolYear, year, month]);


  const today = new Date();
  const currentDay = today.getFullYear() === year && today.getMonth() === month ? today.getDate() : 0;
  const monthEntries = Object.values(recordsMap).filter(record => record.date.startsWith(getDateStr(1).slice(0, 8)))
    .sort((a, b) => a.date.localeCompare(b.date));
  const selected = Array.from(selectedDates).sort();
  const clear = () => { setSelectedDates(new Set()); setIsMobileCalendarOpen(true); };
  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, day: number) => {
    const offset: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!offset[event.key]) return;
    event.preventDefault();
    calendarRef.current?.querySelector<HTMLButtonElement>(`[data-date="${day + offset[event.key]}"]`)?.focus();
  };
  const symbol = (type: AttendanceType, category: AttendanceCategory) => (
    <span className="att-mark" data-kind={category} aria-label={`${category} ${type}`}>{getAttendanceSymbol(type, category)}</span>
  );
  const save = () => { if (!saving && selectedDates.size) void handleSave(); };

  return (
    <div className="att-root" onKeyDown={event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && selectedDates.size) {
        event.preventDefault();
        if (!event.repeat) save();
      }
    }}>
      <div className="att-layout" data-calendar={isMobileCalendarOpen || !selected.length}>
        <div className="att-calendar att-sheet">
          <div className="att-toolbar">
            <div className="att-month">
              <button aria-label="이전 달" onClick={handlePrevMonth}><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>
              <h3 aria-live="polite">{year}년 {month + 1}월</h3>
              <button aria-label="다음 달" onClick={handleNextMonth}><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
            </div>
            <button className="work-button" onClick={() => { setCurrentDate(new Date()); clear(); }}>이번 달</button>
            {selected.length > 0 && <button className="att-mobile work-button" onClick={() => setIsMobileCalendarOpen(false)}>선택 완료</button>}
          </div>
          <div className="att-week">{['일','월','화','수','목','금','토'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="att-days" ref={calendarRef}>
            {days.map((day, i) => {
              if (!day) return <div key={`blank-${i}`} />;
              const date = getDateStr(day);
              const record = recordsMap[date];
              const inRange = dragStartDay !== null && dragEndDay !== null && day >= Math.min(dragStartDay, dragEndDay) && day <= Math.max(dragStartDay, dragEndDay);
              return <button key={date} type="button" data-date={day}
                aria-pressed={selectedDates.has(date) || inRange}
                aria-current={currentDay === day ? 'date' : undefined}
                aria-label={`${month + 1}월 ${day}일${record ? ' ' + record.category + ' ' + record.type : ''}`}
                title={record ? `${record.type} · ${record.category} ${record.note || ''}` : date}
                onMouseDown={event => handleMouseDown(day, event)}
                onMouseEnter={() => handleMouseEnter(day)}
                onClick={event => { if (!event.shiftKey || event.detail === 0) selectDate(date); }}
                onKeyDown={event => moveFocus(event, day)}>
                <span className="att-day">{day}</span>
                {record && <span className="att-day-mark">{symbol(record.type, record.category)}<span>{record.type}</span></span>}
              </button>;
            })}
          </div>
          <table className="att-totals">
            <thead><tr><th>출결 현황</th>{ATTENDANCE_TYPES.map(t => <th key={t.type}>{t.label}</th>)}</tr></thead>
            <tbody>
              <tr><th>{month + 1}월</th>{ATTENDANCE_TYPES.map(t => <td key={t.type}>{monthlyStats[t.type]}</td>)}</tr>
              <tr><th>{settings.schoolYear || year}학년도 누계</th>{ATTENDANCE_TYPES.map(t => <td key={t.type}>{annualStats[t.type]}</td>)}</tr>
            </tbody>
          </table>
        </div>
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
              {symbol(record.type, record.category)}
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
            <fieldset><legend>유형 선택</legend><div className="att-options">
              {ATTENDANCE_TYPES.map(t => <button key={t.type} aria-pressed={formType === t.type} onClick={() => setFormType(t.type)}>
                {symbol(t.type, formCategory)}{t.label}
              </button>)}
            </div></fieldset>
            <fieldset><legend>사유 구분</legend><div className="att-options">
              {CATEGORIES.map(c => <button key={c.category} title={c.label} aria-pressed={formCategory === c.category} onClick={() => handleCategoryChange(c.category)}>
                {symbol(formType, c.category)}{c.category}
              </button>)}
            </div></fieldset>
            {formCategory === '인정' && <fieldset><legend>인정 사유 상세</legend><div className="att-inline">
              {AUTHORIZED_SUB_TYPES.map(sub => <button key={sub} className="work-button" aria-pressed={authorizedSubCategory === sub} onClick={() => handleSubCategoryChange(sub)}>{sub}</button>)}
            </div></fieldset>}
            <label className="att-note">상세 사유
              <input value={formNote} onChange={e => setFormNote(e.target.value)} placeholder={formCategory === '인정' ? '예시  가족체험학습' : '예시  감기, 늦잠 등'} />
            </label>
            <div>
              <div className="att-inline">
                <h4>제출 서류 관리</h4>
                {formCategory === '질병' && <button className="att-link" onClick={() => {
                  const hasCert = formDocs.some(d => d.name === '진료확인서');
                  setFormDocs([{ name: hasCert ? '결석계(담임확인서)' : '진료확인서', submitted: false }]);
                }}>{formDocs.some(d => d.name === '진료확인서') ? '3일 미만 (결석계)' : '3일 이상 (진료확인서)'}</button>}
              </div>
              {formDocs.length > 0 ? formDocs.map((doc, idx) => <label className="att-doc" key={idx}>
                <input type="checkbox" checked={doc.submitted} onChange={() => toggleDoc(idx)} />
                {doc.name}{doc.submitted && <b>제출완료</b>}
              </label>) : <p className="att-help">필요한 증빙 서류가 없습니다.</p>}
            </div>
          </div>}
        </section>
      </div>
    </div>
  );
};

export default AttendanceLog;
