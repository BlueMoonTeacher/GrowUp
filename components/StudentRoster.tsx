import React from 'react';
import type { Student } from '../types';
import { StudentNumber } from './StudentNumber';
import { AttendanceMark } from './AttendanceMark';
import { OptionSelect } from './SubjectSelect';

export type StudentSort = 'name' | 'number';

interface StudentRosterProps {
    students: Student[];
    selected: Student;
    onSelect: (student: Student) => void;
    sortOrder: StudentSort;
    onSort: (order: StudentSort) => void;
    date?: string;
}

interface StudentSelectProps extends Pick<StudentRosterProps, 'students' | 'date' | 'onSelect'> {
    selected?: Student;
    disabled?: boolean;
}

export function StudentSelect({ students, selected, date, onSelect, disabled }: StudentSelectProps) {
    return <OptionSelect label={students.length ? '학생 선택' : '학생 없음'} className="work-button mobile-students"
        value={selected?.id ?? ''} disabled={disabled}
        onChange={value => {
            const next = students.find(s => s.id === value);
            if (next) onSelect(next);
        }}
        options={students.map(s => {
            const gender = s.gender?.trim();
            const record = date ? s.attendanceRecords?.find(r => r.date === date) : undefined;
            const text = [`${s.number}번 ${s.name.hangul}`, gender, record?.type].filter(Boolean).join(' · ');
            return { value: s.id, text, gender };
        })} />;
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
            <OptionSelect label="학생 정렬" value={sortOrder} onChange={value => onSort(value === 'name' ? 'name' : 'number')}
                options={[{ value: 'number', text: '번호순' }, { value: 'name', text: '이름순' }]} />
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
