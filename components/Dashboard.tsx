
import React, { useEffect, useMemo, useState } from 'react';
import { BehaviorRecord, Student } from '../types';
import StudentDetail from './StudentDetail';
import { StudentNumber } from './StudentNumber';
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
    selectedStudent: Student | null;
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
    activeTab, students, selectedStudent, onSelectStudent, onAddStudent, onEditStudent,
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
    const sortedStudents = useMemo(() => [...students].sort((a, b) =>
        sortOrder === 'number'
            ? (parseInt(a.number, 10) || Infinity) - (parseInt(b.number, 10) || Infinity)
            : a.name.hangul.localeCompare(b.name.hangul, 'ko')
    ), [students, sortOrder]);

    if (activeTab === 'evaluation') return <EvaluationManager students={sortedStudents} settings={settings} />;
    if (activeTab === 'planner') return <div className="workspace-pad"><ClassPlanner grade={settings.grade} /></div>;
    if (activeTab === 'schedule') return <div className="workspace-pad"><ScheduleManager appSettings={settings} /></div>;

    const isGrowth = activeTab === 'growth';
    const withStudent = isGrowth || attendanceView === 'individual';
    const portraitAttendance = !isGrowth && withStudent && portrait && !!selectedStudent;
    const prompt = <div className="student-prompt">
        <h2>{students.length ? '학생을 선택해 주세요' : '등록된 학생이 없습니다'}</h2>
        <p>{students.length ? (isGrowth ? '학생을 선택하면 기본 정보와 행동 발달 기록을 볼 수 있습니다.' : '학생을 선택하면 날짜별 출결을 기록할 수 있습니다.') : '학생을 추가하거나 메뉴에서 명단을 가져오세요.'}</p>
        {!students.length && <button className="work-primary" onClick={onAddStudent}>학생 추가</button>}
    </div>;
    return (
        <section className={`student-workspace${portraitAttendance ? ' att-portrait' : ''}`}>
            <div className="work-bar" ref={setToolbar}>
                <h1 className="work-title">{isGrowth ? '생활기록' : '출결관리'}</h1>
                {!isGrowth && !portraitAttendance && <nav className="work-tabs" aria-label="출결관리 보기">
                    <button aria-current={attendanceView === 'individual' ? 'page' : undefined} onClick={() => setAttendanceView('individual')}>개별</button>
                    <button aria-current={attendanceView === 'overview' ? 'page' : undefined} onClick={() => setAttendanceView('overview')}>전체</button>
                </nav>}
                {withStudent && !portraitAttendance && <div className="work-actions">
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
                    {isGrowth && <>
                        <span className="today-label">{new Date().toLocaleDateString('ko-KR', { month:'long', day:'numeric',weekday:'long' })}</span>
                        <button className="work-button lunch-toggle" aria-expanded={lunchOpen} onClick={() => setLunchOpen(v => !v)}>{lunchOpen ? '급식 닫기' : '급식'}</button>
                        <button className="work-button add-student" onClick={onAddStudent}>학생 추가</button>
                    </>}
                </div>}
            </div>
            <div className="student-area workspace-pad">
                {withStudent && !portraitAttendance && <aside className="roster">
                    <div className="roster-head">
                        <strong>학생 {students.length}명</strong>
                        <select aria-label="학생 정렬" value={sortOrder} onChange={e => setSortOrder(e.target.value === 'name' ? 'name' : 'number')}>
                            <option value="number">번호순</option><option value="name">이름순</option>
                        </select>
                    </div>
                    <div className="roster-list">
                        {sortedStudents.map(s => (
                            <button key={s.id} aria-pressed={selectedStudent?.id === s.id} onClick={() => onSelectStudent(s)}>
                                <StudentNumber student={s}/><b>{s.name.hangul}</b><small data-gender={s.gender?.trim()}>{s.gender}</small>
                            </button>
                        ))}
                    </div>
                </aside>}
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
                            settings={settings} toolbar={portraitAttendance ? toolbar : null}
                            onSelectStudent={onSelectStudent} onOverview={() => setAttendanceView('overview')} />
                    ) : prompt}
                </div>}
            </div>
        </section>
    );
};

export default Dashboard;
