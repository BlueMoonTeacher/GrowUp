import React from 'react';
import type { Student } from '../types';
import { StudentNumber } from './StudentNumber';
import { AttendanceMark } from './AttendanceMark';

export type StudentSort = 'name' | 'number';

interface StudentRosterProps {
    students: Student[];
    selected: Student;
    onSelect: (student: Student) => void;
    sortOrder: StudentSort;
    onSort: (order: StudentSort) => void;
    date?: string;
}

export function StudentRoster({ students, selected, onSelect, sortOrder, onSort, date }: StudentRosterProps) {
    const activeRow = React.useRef<HTMLButtonElement>(null);
    React.useEffect(() => {
        activeRow.current?.scrollIntoView({ block: 'nearest' });
    }, [selected.id, sortOrder]);

    const rows = students.map(student => ({
        student,
        record: date ? student.attendanceRecords?.find(r => r.date === date) : undefined,
    }));
    return <aside className="roster" aria-label="학생 명단">
        <div className="roster-head">
            <strong>학생 {students.length}명</strong>
            <select aria-label="학생 정렬" value={sortOrder} onChange={e => onSort(e.target.value === 'name' ? 'name' : 'number')}>
                <option value="number">번호순</option><option value="name">이름순</option>
            </select>
        </div>
        {date && <div className="roster-day">
            <strong>{Number(date.slice(5, 7))}월 {Number(date.slice(-2))}일</strong>
            <span>기록 {rows.filter(row => row.record).length}명</span>
        </div>}
        <div className="roster-list">
            {rows.map(({student, record}) => (
                <button key={student.id} ref={selected.id === student.id ? activeRow : null}
                    aria-pressed={selected.id === student.id} onClick={() => onSelect(student)}>
                    <StudentNumber student={student}/><b>{student.name.hangul}</b>
                    {record ? <small className="roster-record">
                        <AttendanceMark type={record.type} category={record.category}/>{record.type}
                    </small> : <small data-gender={student.gender?.trim()}>{student.gender}</small>}
                </button>
            ))}
        </div>
    </aside>;
}
