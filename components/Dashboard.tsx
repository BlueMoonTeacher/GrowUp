
import React, { useEffect, useMemo, useState } from 'react';
import { BehaviorRecord, Student } from '../types';
import StudentDetail from './StudentDetail';
import { StudentRoster } from './StudentRoster';
import { byStudentNumber } from '../utils/studentOrder';
import BehaviorLog from './BehaviorLog';
import { AppSettings } from '../App';
import LunchMenu from './LunchMenu';
import AttendanceLog from './AttendanceLog';
import AttendanceOverview from './AttendanceOverview';
import ClassPlanner from './ClassPlanner';
import ScheduleManager from './ScheduleManager';
import EvaluationManager from './EvaluationManager';

interface DashboardProps {
    activeTab: DashboardTab;
    onAddStudent: () => void;
    students: Student[];
    selectedStudentId?: string;
    onSelectStudent: (student: Student) => void;
    onEditStudent: (student: Student) => void;
    onDeleteStudent: (studentId: string) => void;
    onAddBehaviorRecord: (studentId: string, record: Omit<BehaviorRecord, 'id'>) => void;
    onDeleteBehaviorRecord: (studentId: string, recordId: string) => void;
    onUpdateStudent: (student: Student) => Promise<void>;
    onUpdateAttendance: (student: Student) => Promise<void>;
    settings: AppSettings;
}

export const dashboardTabs = [
    ['growth', '생활기록'], ['attendance', '출결관리'], ['evaluation', '학생평가'],
    ['planner', '수업계획'], ['schedule', '일정관리']
] as const;
export type DashboardTab = typeof dashboardTabs[number][0];

const Dashboard = ({
    activeTab, students, selectedStudentId, onSelectStudent, onAddStudent, onEditStudent,
    onDeleteStudent, onAddBehaviorRecord, onDeleteBehaviorRecord, onUpdateStudent, onUpdateAttendance, settings
}: DashboardProps): React.ReactElement => {
    const [sortOrder, setSortOrder] = useState<'number' | 'name'>('number');
    const [attendanceView, setAttendanceView] = useState<'individual' | 'overview'>('individual');
    const [showDetails, setShowDetails] = useState(false);
    const [lunchOpen, setLunchOpen] = useState(false);
    const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
    const [portrait, setPortrait] = useState(() => window.matchMedia('(orientation: portrait)').matches);
    useEffect(() => {
        const media = window.matchMedia('(orientation: portrait)');
        const update = () => setPortrait(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    const numbered = useMemo(() => [...students].sort(byStudentNumber), [students]);
    const selectedStudent = students.find(s => s.id === selectedStudentId) ?? numbered[0];
    const sortedStudents = useMemo(() => sortOrder === 'number'
        ? numbered
        : [...students].sort((a, b) => a.name.hangul.localeCompare(b.name.hangul, 'ko')),
    [students, numbered, sortOrder]);

    if (activeTab === 'evaluation') return <EvaluationManager students={sortedStudents} settings={settings} />;
    if (activeTab === 'planner') return <div className="workspace-pad"><ClassPlanner grade={settings.grade} /></div>;
    if (activeTab === 'schedule') return <div className="workspace-pad"><ScheduleManager appSettings={settings} /></div>;

    const isGrowth = activeTab === 'growth';
    const individual = !isGrowth && attendanceView === 'individual' && !!selectedStudent;
    const prompt = <div className="student-prompt">
        <h2>등록된 학생이 없습니다</h2>
        <p>학생을 추가하거나 메뉴에서 명단을 가져오세요.</p>
        <button className="work-primary" onClick={onAddStudent}>학생 추가</button>
    </div>;
    return (
        <section className={`student-workspace${individual && portrait ? ' att-portrait' : ''}`}>
            <div className="work-bar" ref={setToolbar}>
                <h1 className="work-title">{isGrowth ? '생활기록' : '출결관리'}</h1>
                {!isGrowth && !individual && <nav className="work-tabs" aria-label="출결관리 보기">
                    <button aria-current={attendanceView === 'individual' ? 'page' : undefined} onClick={() => setAttendanceView('individual')}>개별</button>
                    <button aria-current={attendanceView === 'overview' ? 'page' : undefined} onClick={() => setAttendanceView('overview')}>전체</button>
                </nav>}
                {isGrowth && <div className="work-actions">
                    <select className="work-button mobile-students" aria-label="학생 선택" value={selectedStudent?.id ?? ''}
                        data-gender={selectedStudent?.gender?.trim()}
                        onChange={e => {
                            const student = students.find(s => s.id === e.target.value);
                            if (student) onSelectStudent(student);
                        }}>
                        <option disabled value="">{students.length ? '학생 선택' : '학생 없음'}</option>
                        {sortedStudents.map(s => <option key={s.id} value={s.id} data-gender={s.gender?.trim()}>
                            {s.number}번 {s.name.hangul}{s.gender ? ' · ' + s.gender : ''}
                        </option>)}
                    </select>
                    <span className="today-label">{new Date().toLocaleDateString('ko-KR', { month:'long', day:'numeric',weekday:'long' })}</span>
                    <button className="work-button lunch-toggle" aria-expanded={lunchOpen} onClick={() => setLunchOpen(v => !v)}>{lunchOpen ? '급식 닫기' : '급식'}</button>
                    <button className="work-button add-student" onClick={onAddStudent}>학생 추가</button>
                </div>}
            </div>
            <div className="student-area workspace-pad">
                {isGrowth && selectedStudent && <StudentRoster students={sortedStudents} selected={selectedStudent}
                    sortOrder={sortOrder} onSort={setSortOrder} onSelect={onSelectStudent}/>}
                {isGrowth ? <div className="growth-area">
                    {selectedStudent ? <>
                        <button className="work-button detail-toggle" aria-expanded={showDetails} onClick={() => setShowDetails(v => !v)}>
                            {selectedStudent.name.hangul} 기본 정보 {showDetails ? '접기' : '보기'}
                        </button>
                        <div className="student-details" data-expanded={showDetails}>
                            <StudentDetail student={selectedStudent} onEdit={onEditStudent} onDelete={onDeleteStudent}/>
                        </div>
                        <div className="student-records">
                            <BehaviorLog student={selectedStudent}
                                onAddRecord={record => onAddBehaviorRecord(selectedStudent.id, record)}
                                onDeleteRecord={recordId => onDeleteBehaviorRecord(selectedStudent.id, recordId)}
                                onUpdateStudent={onUpdateStudent} settings={settings} />
                        </div>
                    </> : prompt}
                    <aside className="lunch-area" aria-label="급식" data-expanded={lunchOpen}>
                        <LunchMenu settings={settings}/>
                    </aside>
                </div> : <div className="attendance-area">
                    {attendanceView === 'overview' ? (
                        <AttendanceOverview students={students} settings={settings} onUpdateStudent={onUpdateAttendance}
                            onSelectStudent={student => { onSelectStudent(student); setAttendanceView('individual'); }} />
                    ) : selectedStudent ? (
                        <AttendanceLog student={selectedStudent} students={sortedStudents} onUpdateStudent={onUpdateAttendance}
                            settings={settings} toolbar={toolbar} portrait={portrait} sortOrder={sortOrder} onSort={setSortOrder}
                            onSelectStudent={onSelectStudent} onOverview={() => setAttendanceView('overview')} />
                    ) : prompt}
                </div>}
            </div>
        </section>
    );
};

export default Dashboard;
