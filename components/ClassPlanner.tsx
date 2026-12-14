
import './Planning.css';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { firestore, auth } from '../firebase';
import { ClassPlan, PeriodPlan, BasicSchedule, SubjectSetting, TeacherMode } from '../types';
import { useModal } from '../context/ModalContext';
import { SubjectSelect } from './SubjectSelect';

const PERIODS = [1, 2, 3, 4, 5, 6];
const DAYS_OF_WEEK = ['일', '월', '화', '수', '목', '금', '토'];
// Days for the timetable (Mon-Fri)
const SCHOOL_DAYS = [1, 2, 3, 4, 5];

const ALL_DEFAULT_SUBJECTS: SubjectSetting[] = [
    { name: '국어', color: 'bg-red-100 text-red-800 border-red-200' },
    { name: '수학', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    { name: '사회', color: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    { name: '과학', color: 'bg-green-100 text-green-800 border-green-200' },
    { name: '영어', color: 'bg-purple-100 text-purple-800 border-purple-200' },
    { name: '음악', color: 'bg-pink-100 text-pink-800 border-pink-200' },
    { name: '미술', color: 'bg-orange-100 text-orange-800 border-orange-200' },
    { name: '체육', color: 'bg-teal-100 text-teal-800 border-teal-200' },
    { name: '실과', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
    { name: '도덕', color: 'bg-gray-100 text-gray-800 border-gray-200' },
    { name: '창체', color: 'bg-lime-100 text-lime-800 border-lime-200' },
    { name: '안전', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    // 1-2학년 과목 추가
    { name: '바생', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    { name: '슬생', color: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
    { name: '즐생', color: 'bg-rose-100 text-rose-800 border-rose-200' },
];

const SUBJECTS_BY_GRADE: Record<string, string[]> = {
    '1': ['국어', '수학', '바생', '슬생', '즐생', '창체', '안전'],
    '2': ['국어', '수학', '바생', '슬생', '즐생', '창체', '안전'],
    '3': ['국어', '수학', '사회', '과학', '영어', '도덕', '음악', '미술', '체육', '창체'],
    '4': ['국어', '수학', '사회', '과학', '영어', '도덕', '음악', '미술', '체육', '창체'],
    '5': ['국어', '수학', '사회', '과학', '영어', '도덕', '음악', '미술', '체육', '실과', '창체'],
    '6': ['국어', '수학', '사회', '과학', '영어', '도덕', '음악', '미술', '체육', '실과', '창체'],
};

const normalizeGrade = (grade?: string) => grade?.match(/[1-6]/)?.[0] || '';

const getDefaultSubjectsForGrade = (grade?: string) => {
    const subjectNames = SUBJECTS_BY_GRADE[normalizeGrade(grade)];
    return subjectNames
        ? ALL_DEFAULT_SUBJECTS.filter(subject => subjectNames.includes(subject.name))
        : ALL_DEFAULT_SUBJECTS;
};

const getInitialSubjects = (initialSchedule: BasicSchedule, grade?: string) => {
    const storedSubjects = initialSchedule.subjectSettings;
    if (!storedSubjects?.length) return getDefaultSubjectsForGrade(grade);

    const gradeSubjects = new Set(SUBJECTS_BY_GRADE[normalizeGrade(grade)] || ALL_DEFAULT_SUBJECTS.map(subject => subject.name));
    const systemSubjects = new Set(ALL_DEFAULT_SUBJECTS.map(subject => subject.name));
    const scheduledSubjects = new Set<string>();
    SCHOOL_DAYS.forEach(day => {
        initialSchedule[String(day)]?.periods?.forEach((period: PeriodPlan) => {
            if (period.subject) scheduledSubjects.add(period.subject);
        });
    });

    return storedSubjects.filter(subject =>
        !systemSubjects.has(subject.name) || gradeSubjects.has(subject.name) || scheduledSubjects.has(subject.name)
    );
};

const SUBJECT_COLOR_HEX: Record<string, string> = {
    red: '#EF4444', orange: '#F97316', amber: '#F59E0B', yellow: '#EAB308', lime: '#84CC16',
    green: '#22C55E', emerald: '#10B981', teal: '#14B8A6', cyan: '#06B6D4', sky: '#0EA5E9',
    blue: '#3B82F6', indigo: '#6366F1', violet: '#8B5CF6', purple: '#A855F7', fuchsia: '#D946EF',
    pink: '#EC4899', rose: '#F43F5E', slate: '#64748B', gray: '#6B7280', white: '#FFFFFF',
};

const getSubjectHex = (subject?: SubjectSetting) => {
    if (subject?.customColor && /^#[0-9a-f]{6}$/i.test(subject.customColor)) return subject.customColor;
    const colorName = subject?.color.match(/bg-([a-z]+)(?:-|$)/)?.[1] || 'slate';
    return SUBJECT_COLOR_HEX[colorName] || SUBJECT_COLOR_HEX.slate;
};

const getSubjectStyle = (subject?: SubjectSetting): React.CSSProperties | undefined => {
    if (!subject?.customColor) return undefined;
    const hex = getSubjectHex(subject);
    const red = parseInt(hex.slice(1, 3), 16);
    const green = parseInt(hex.slice(3, 5), 16);
    const blue = parseInt(hex.slice(5, 7), 16);
    return {
        backgroundColor: `rgba(${red}, ${green}, ${blue}, 0.18)`,
        color: `rgb(${Math.round(red * 0.42)}, ${Math.round(green * 0.42)}, ${Math.round(blue * 0.42)})`,
    };
};

const getTodayString = () => new Date().toLocaleDateString('en-CA');

const BasicScheduleModal = ({ initialSchedule, grade, onSave, onClose }: { initialSchedule: BasicSchedule, grade?: string, onSave: (s: BasicSchedule) => Promise<void>, onClose: () => void }) => {
    const [schedule, setSchedule] = useState<BasicSchedule>(JSON.parse(JSON.stringify(initialSchedule)));
    const [subjects, setSubjects] = useState<SubjectSetting[]>(() => getInitialSubjects(initialSchedule, grade));
    const [draggedSubject, setDraggedSubject] = useState<string | null>(null);

    // New Subject State
    const [newSubjectName, setNewSubjectName] = useState('');

    // Calculate Statistics
    const statistics = useMemo(() => {
        const stats: Record<string, number> = {};
        let totalHours = 0;
        let specialistHours = 0;

        SCHOOL_DAYS.forEach(day => {
            const dayStr = String(day);
            const periods = schedule[dayStr]?.periods || [];
            periods.forEach(p => {
                if (p.subject && !p.disabled) {
                    stats[p.subject] = (stats[p.subject] || 0) + 1;
                    totalHours++;

                    // 전담만 담임 시수에서 제외
                    if (p.teacherMode === 'specialist' || p.isSpecialist) {
                        specialistHours++;
                    }
                    // 원어민(native)과 스강(sports)은 담임 시수에 포함 (제외하지 않음)
                }
            });
        });

        return {
            subjectCounts: stats,
            totalHours,
            specialistHours,
            homeroomHours: totalHours - specialistHours
        };
    }, [schedule]);

    const getSubjectColor = (subjectName: string) => {
        const found = subjects.find(s => s.name === subjectName);
        return found ? found.color : 'bg-white border-base-300 text-base-content';
    };

    const getCurrentSubjectStyle = (subjectName: string) =>
        getSubjectStyle(subjects.find(subject => subject.name === subjectName));

    const handleDragStart = (subjectName: string) => {
        setDraggedSubject(subjectName);
    };

    const handleDrop = (day: string, period: number) => {
        if (!draggedSubject) return;

        setSchedule(prev => {
            const newSchedule = { ...prev };
            if (!newSchedule[day]) {
                newSchedule[day] = { periods: [] };
            }
            if (!newSchedule[day].periods) {
                newSchedule[day].periods = [];
            }

            let periodIndex = newSchedule[day].periods.findIndex((p: PeriodPlan) => p.period === period);

            if (periodIndex === -1) {
                const newPeriod: PeriodPlan = {
                    period,
                    subject: draggedSubject,
                    topic: '',
                    materialLink: '',
                    isSpecialist: false,
                    teacherMode: 'general',
                    disabled: false
                };
                newSchedule[day].periods.push(newPeriod);
            } else {
                newSchedule[day].periods[periodIndex] = {
                    ...newSchedule[day].periods[periodIndex],
                    subject: draggedSubject,
                    teacherMode: 'general', // Reset mode on new drop
                    isSpecialist: false,
                    disabled: false
                };
            }
            return newSchedule;
        });
        setDraggedSubject(null);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
    };

    const cycleTeacherMode = (day: string, period: number, subject: string) => {
        setSchedule(prev => {
            const newSchedule = { ...prev };
            const periods = newSchedule[day]?.periods;
            if (periods) {
                const idx = periods.findIndex((p: PeriodPlan) => p.period === period);
                if (idx !== -1) {
                    const currentMode = periods[idx].teacherMode || 'general';
                    let nextMode: TeacherMode = 'general';

                    if (subject === '영어') {
                        // 일반 -> 전담 -> 원어민 -> 일반
                        if (currentMode === 'general') nextMode = 'specialist';
                        else if (currentMode === 'specialist') nextMode = 'native';
                        else nextMode = 'general';
                    } else if (subject === '체육') {
                        // 일반 -> 전담 -> 스강 -> 일반
                        if (currentMode === 'general') nextMode = 'specialist';
                        else if (currentMode === 'specialist') nextMode = 'sports';
                        else nextMode = 'general';
                    } else {
                        // 일반 -> 전담 -> 일반
                        if (currentMode === 'general') nextMode = 'specialist';
                        else nextMode = 'general';
                    }

                    periods[idx] = {
                        ...periods[idx],
                        teacherMode: nextMode,
                        isSpecialist: nextMode === 'specialist' // Sync legacy flag
                    };
                }
            }
            return newSchedule;
        });
    };

    const removeSubject = (day: string, period: number) => {
        setSchedule(prev => {
            const newSchedule = { ...prev };
            const periods = newSchedule[day]?.periods;
            if (periods) {
                newSchedule[day].periods = periods.filter((p: PeriodPlan) => p.period !== period);
            }
            return newSchedule;
        });
    };

    const getPeriodData = (day: string, period: number) => {
        return schedule[day]?.periods?.find((p: PeriodPlan) => p.period === period);
    };

    const handleAddSubject = () => {
        if (!newSubjectName.trim()) return;
        if (subjects.some(s => s.name === newSubjectName.trim())) {
            alert('이미 존재하는 과목입니다.');
            return;
        }
        const newSub: SubjectSetting = {
            name: newSubjectName.trim(),
            color: 'bg-white text-base-content border-gray-300'
        };
        setSubjects([...subjects, newSub]);
        setNewSubjectName('');
    };

    const handleDeleteSubject = (name: string) => {
        if (confirm(`'${name}' 과목을 목록에서 삭제하시겠습니까?`)) {
            if (draggedSubject === name) setDraggedSubject(null);
            setSubjects(subjects.filter(s => s.name !== name));
        }
    };

    const handleColorChange = (subjectName: string, color: string) => {
        setSubjects(prev => prev.map(subject => subject.name === subjectName
            ? { ...subject, customColor: color.toUpperCase() }
            : subject
        ));
    };

    const handleSave = () => {
        const scheduleToSave = {
            ...schedule,
            subjectSettings: subjects
        };
        onSave(scheduleToSave);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing && !(e.target as HTMLElement).closest('button')) {
            handleSave();
        }
    };

    return (
        <div className="basic-plan fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
            <div
                className="flex max-h-[92vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
                onClick={e => e.stopPropagation()}
                onKeyDown={handleKeyDown}
            >
                <div className="flex shrink-0 items-center justify-between gap-4 border-b border-base-200 bg-white px-5 py-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-extrabold text-base-content">기초 시간표 설정</h3>
                            {normalizeGrade(grade) && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{normalizeGrade(grade)}학년 교과</span>}
                        </div>
                        <p className="mt-1 text-sm text-base-content-secondary">과목을 끌어 놓거나 과목과 교시를 차례로 선택하세요. 배치한 과목을 누르면 수업 유형이 바뀝니다.</p>
                    </div>
                    <button aria-label="시간표 닫기" onClick={onClose} className="text-gray-500 hover:text-gray-800">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                <div className="basic-plan-body flex-1 flex overflow-hidden">
                    {/* Left: Subjects Palette */}
                    <div className="flex w-52 shrink-0 flex-col gap-3 overflow-y-auto border-r border-base-200 bg-base-50 p-3 custom-scrollbar">
                        <div className="flex-1 space-y-1.5 overflow-y-auto pb-2 custom-scrollbar">
                            <h4 className="font-bold text-base-content mb-2 text-sm flex items-center gap-1">
                                과목 목록 및 색상
                            </h4>
                            {subjects.map((subj) => (
                                <div key={subj.name} className="flex items-center gap-2 group relative">
                                    <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-white shadow-sm ring-1 ring-base-300 transition-transform hover:scale-110" title={`${subj.name} 색상 변경`}>
                                        <span className="pointer-events-none absolute inset-0" style={{ backgroundColor: getSubjectHex(subj) }} />
                                        <input
                                            type="color"
                                            value={getSubjectHex(subj)}
                                            onChange={(event) => handleColorChange(subj.name, event.target.value)}
                                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                            aria-label={`${subj.name} 색상 선택`}
                                        />
                                    </label>

                                    <button type="button" aria-pressed={draggedSubject === subj.name} title={subj.name}
                                        onClick={() => setDraggedSubject(prev => prev === subj.name ? null : subj.name)}
                                        onDragEnd={() => setDraggedSubject(null)}
                                        draggable
                                        onDragStart={() => handleDragStart(subj.name)}
                                        style={getSubjectStyle(subj)}
                                        className={`
                                             min-w-0 flex-1 px-2 py-1.5 rounded-md border font-bold text-center cursor-grab active:cursor-grabbing
                                            ${subj.color}
                                        `}
                                    >
                                        {subj.name}
                                    </button>

                                    <button
                                        onClick={() => handleDeleteSubject(subj.name)}
                                        className="planning-remove"
                                        aria-label={subj.name + " 과목 삭제"}
                                        title="과목 삭제"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414 1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                        </svg>
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="pt-3 border-t border-gray-200">
                            <label className="text-xs font-bold text-gray-500 mb-1 block">새 과목 추가</label>
                            <div className="flex gap-1">
                                <input
                                    type="text"
                                    value={newSubjectName}
                                    onChange={(e) => setNewSubjectName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.stopPropagation();
                                            handleAddSubject();
                                        }
                                    }}
                                    className="flex-1 p-2 border border-base-300 rounded-md text-sm focus:ring-2 focus:ring-primary focus:border-primary"
                                    placeholder="과목명"
                                />
                                <button
                                    onClick={handleAddSubject}
                                    className="bg-base-200 hover:bg-base-300 text-base-content p-2 rounded-md transition-colors"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Center: Timetable Grid */}
                    <div className="relative flex-1 overflow-auto bg-slate-50 p-4 custom-scrollbar">
                        <div className="flex h-[540px] min-w-[580px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
                            {/* Header */}
                            <div className="grid grid-cols-6 border-b-2 border-slate-300 bg-slate-100">
                                <div className="border-r border-slate-300 py-2 text-center text-sm font-bold text-gray-500">교시</div>
                                {SCHOOL_DAYS.map((dayIdx, idx) => (
                                    <div key={dayIdx} className={`text-center font-bold text-sm py-2 border-slate-300 text-gray-700 ${idx !== SCHOOL_DAYS.length - 1 ? 'border-r' : ''}`}>
                                        {DAYS_OF_WEEK[dayIdx]}요일
                                    </div>
                                ))}
                            </div>

                            {/* Body */}
                            <div className="flex-1 grid grid-cols-6 grid-rows-6">
                                {PERIODS.map((period, pIdx) => (
                                    <React.Fragment key={period}>
                                        <div className={`flex items-center justify-center font-bold text-gray-500 bg-white border-r border-slate-300 ${pIdx !== PERIODS.length - 1 ? 'border-b border-slate-200' : ''}`}>
                                            {period}교시
                                        </div>

                                        {SCHOOL_DAYS.map((dayIdx, dIdx) => {
                                            const dayStr = String(dayIdx);
                                             const plan = getPeriodData(dayStr, period);
                                             const hasSubject = plan && plan.subject;
                                             const colorClass = hasSubject ? getSubjectColor(plan.subject) : 'bg-white';
                                             const colorStyle = hasSubject ? getCurrentSubjectStyle(plan.subject) : undefined;
                                            const teacherMode = plan?.teacherMode || 'general';

                                            return (
                                                <div
                                                    key={`${dayIdx}-${period}`}
                                                    onDrop={() => handleDrop(dayStr, period)}
                                                     onDragOver={handleDragOver}
                                                     style={colorStyle}
                                                    className={`
                                                        relative flex flex-col items-center justify-center p-1 transition-all group
                                                        ${colorClass}
                                                        ${!hasSubject ? 'hover:bg-primary/5' : 'cursor-pointer hover:brightness-95'}
                                                        ${dIdx !== SCHOOL_DAYS.length - 1 ? 'border-r border-slate-200' : ''}
                                                        ${pIdx !== PERIODS.length - 1 ? 'border-b border-slate-200' : ''}
                                                    `}
                                                    onClick={() => draggedSubject ? handleDrop(dayStr, period) : hasSubject && cycleTeacherMode(dayStr, period, plan.subject)}
                                                    title={hasSubject ? "클릭하여 모드 변경 (일반/전담/원어민/스강)" : ""}
                                                >
                                                    <button type="button" className="basic-plan-slot" aria-label={DAYS_OF_WEEK[dayIdx] + "요일 " + period + "교시 " + (draggedSubject ? draggedSubject + " 배치" : hasSubject ? plan.subject + " 수업 유형 변경" : "빈 시간")} disabled={!draggedSubject && !hasSubject} />
                                                    {hasSubject ? (
                                                        <>
                                                            <span className="basic-course-name" title={plan.subject}>{plan.subject}</span>

                                                            {/* Controls Overlay (Delete) */}
                                                            <div className="absolute top-1 right-1 flex flex-col gap-1">
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); removeSubject(dayStr, period); }}
                                                                    className="planning-remove"
                                                                    aria-label={DAYS_OF_WEEK[dayIdx] + "요일 " + period + "교시 삭제"}
                                                                    title="삭제"
                                                                >
                                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                                                        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414 1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                                                    </svg>
                                                                </button>
                                                            </div>

                                                            {/* Mode Badge */}
                                                            {teacherMode !== 'general' && (
                                                                <div className="absolute bottom-1 right-1 pointer-events-none">
                                                                    {teacherMode === 'specialist' && (
                                                                        <span className="text-[10px] bg-purple-600 text-white px-1.5 py-0.5 rounded font-bold shadow-sm opacity-90">전담</span>
                                                                    )}
                                                                    {teacherMode === 'native' && (
                                                                        <span className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.5 rounded font-bold shadow-sm opacity-90">원어민</span>
                                                                    )}
                                                                    {teacherMode === 'sports' && (
                                                                        <span className="text-[10px] bg-cyan-600 text-white px-1.5 py-0.5 rounded font-bold shadow-sm opacity-90">스강</span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-200 font-bold text-3xl select-none group-hover:text-primary/30">+</span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </React.Fragment>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right: Statistics Panel */}
                    <div className="flex w-52 shrink-0 flex-col gap-4 overflow-y-auto border-l border-base-200 bg-base-50 p-3 custom-scrollbar">
                        {/* Summary */}
                        <div className="rounded-xl border border-base-200 bg-white p-3 shadow-sm">
                            <h4 className="mb-2 border-b pb-2 text-sm font-bold text-base-content">주당 수업 시수</h4>
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-600">총 수업 시수</span>
                                    <span className="font-bold text-base-content">{statistics.totalHours}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-600">전담 수업 시수</span>
                                    <span className="font-bold text-purple-600">{statistics.specialistHours}</span>
                                </div>
                                <div className="border-t pt-2 mt-2 flex justify-between items-center bg-green-50 p-2 rounded -mx-2">
                                    <span className="text-green-800 font-bold">담임 수업 시수</span>
                                    <span className="font-extrabold text-green-700 text-lg">{statistics.homeroomHours}</span>
                                </div>
                                <p className="text-sm text-base-content-secondary mt-1 leading-snug text-right">
                                    * 원어민/스포츠강사는 담임 시수에 포함됩니다.
                                </p>
                            </div>
                        </div>

                        {/* Detail Table */}
                        <div className="flex-1">
                            <h4 className="font-bold text-base-content mb-2 text-sm">과목별 주당 시수</h4>
                            <div className="border border-base-300 rounded-lg overflow-hidden bg-white shadow-sm">
                                <table className="w-full text-sm">
                                    <thead className="bg-base-100 text-gray-500 font-bold border-b border-base-200">
                                        <tr>
                                            <th className="py-2 px-3 text-left">과목</th>
                                            <th className="py-2 px-3 text-right">시수</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-base-100">
                                        {Object.entries(statistics.subjectCounts)
                                            // Fix: Explicitly cast to number to resolve TypeScript arithmetic operation error
                                            .sort(([, a], [, b]) => (b as number) - (a as number))
                                            .map(([subject, count]) => (
                                                <tr key={subject} className="hover:bg-base-50">
                                                    <td className="px-3 py-1.5 font-medium text-gray-700">{subject}</td>
                                                    <td className="px-3 py-1.5 text-right font-bold text-gray-900">{count}</td>
                                                </tr>
                                            ))}
                                        {Object.keys(statistics.subjectCounts).length === 0 && (
                                            <tr>
                                                <td colSpan={2} className="py-4 text-center text-gray-400 text-xs">수업이 없습니다.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="basic-plan-actions flex shrink-0 items-center justify-between border-t border-base-200 bg-white px-5 py-3">
                    <p className="text-xs text-base-content-secondary">
                        * 시간표의 과목을 클릭하여 <strong>전담, 원어민(영어), 스강(체육)</strong> 모드를 변경할 수 있습니다.
                    </p>
                    <div className="flex gap-3">
                        <button onClick={onClose} className="work-button">
                            취소
                        </button>
                        <button
                            onClick={() => handleSave()}
                            className="work-primary"
                        >
                            저장하기 (Enter)
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ClassPlanner = ({ grade }: { grade?: string }): React.ReactElement => {
    const { showAlert } = useModal();
    const [selectedDate, setSelectedDate] = useState(getTodayString());
    const [loading, setLoading] = useState(false);
    const [plans, setPlans] = useState<PeriodPlan[]>([]);
    const [calendarDate, setCalendarDate] = useState(new Date());

    // Basic Schedule State
    const [basicSchedule, setBasicSchedule] = useState<BasicSchedule>({});
    const [isBasicScheduleModalOpen, setIsBasicScheduleModalOpen] = useState(false);

    const subjectNames = useMemo(
        () => getInitialSubjects(basicSchedule, grade).map(subject => subject.name),
        [basicSchedule, grade]
    );

    const [isMobileCalendarOpen, setIsMobileCalendarOpen] = useState(true);

    const getEmptyPlans = (): PeriodPlan[] => {
        return PERIODS.map(p => ({
            period: p,
            subject: '',
            topic: '',
            materialLink: '',
            isSpecialist: false,
            teacherMode: 'general',
            teacherMemo: '',
            disabled: false
        }));
    };

    useEffect(() => {
        const fetchBasicSchedule = async () => {
            const user = auth.currentUser;
            if (!user) return;
            try {
                const docRef = firestore.collection('users').doc(user.uid).collection('appData').doc('basicSchedule');
                const doc = await docRef.get();
                if (doc.exists) {
                    setBasicSchedule(doc.data() as BasicSchedule);
                }
            } catch (e) {
                console.error("Error loading basic schedule", e);
            }
        };
        fetchBasicSchedule();
    }, []);

    useEffect(() => {
        fetchPlan(selectedDate);
    }, [selectedDate, basicSchedule]);

    const fetchPlan = async (dateStr: string) => {
        const user = auth.currentUser;
        if (!user) return;

        setLoading(true);
        try {
            const docRef = firestore.collection('users').doc(user.uid).collection('classPlans').doc(dateStr);
            const doc = await docRef.get();

            if (doc.exists) {
                const data = doc.data() as ClassPlan;
                const mergedPlans = getEmptyPlans().map(defaultPlan => {
                    const existing = data.periods.find(p => p.period === defaultPlan.period);
                    if (existing) {
                        // Backward compatibility for isSpecialist
                        if (existing.isSpecialist && !existing.teacherMode) {
                            existing.teacherMode = 'specialist';
                        }
                        return { ...defaultPlan, ...existing };
                    }
                    return defaultPlan;
                });
                setPlans(mergedPlans);
            } else {
                const dayOfWeek = new Date(dateStr).getDay();
                const daySchedule = basicSchedule[String(dayOfWeek)];

                let initialPlans = getEmptyPlans();

                if (daySchedule && daySchedule.periods) {
                    initialPlans = initialPlans.map(p => {
                        const basicPeriod = (daySchedule.periods as PeriodPlan[]).find(bp => bp.period === p.period);
                        if (basicPeriod) {
                            return {
                                ...p,
                                subject: basicPeriod.subject,
                                teacherMode: basicPeriod.teacherMode || (basicPeriod.isSpecialist ? 'specialist' : 'general'),
                                isSpecialist: basicPeriod.isSpecialist || false,
                                disabled: basicPeriod.disabled || false
                            };
                        }
                        return p;
                    });
                }
                setPlans(initialPlans);
            }
        } catch (error) {
            console.error("Error fetching class plan:", error);
            await showAlert("수업 계획을 불러오는 중 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        const user = auth.currentUser;
        if (!user) return;

        setLoading(true);
        try {
            const docRef = firestore.collection('users').doc(user.uid).collection('classPlans').doc(selectedDate);
            const planData: ClassPlan = {
                date: selectedDate,
                periods: plans
            };

            await docRef.set(planData, { merge: true });
            await showAlert("수업 계획이 저장되었습니다.");
        } catch (error) {
            console.error("Error saving class plan:", error);
            await showAlert("저장 중 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    const handleSaveBasicSchedule = async (newSchedule: BasicSchedule) => {
        const user = auth.currentUser;
        if (!user) return;
        try {
            const docRef = firestore.collection('users').doc(user.uid).collection('appData').doc('basicSchedule');
            await docRef.set(newSchedule);
            setBasicSchedule(newSchedule);
            setIsBasicScheduleModalOpen(false);
            await showAlert("기초 시간표와 과목 설정이 저장되었습니다.\n새로운 날짜 선택 시 적용됩니다.");
        } catch (e) {
            console.error(e);
            await showAlert("기초 시간표 저장 중 오류가 발생했습니다.");
        }
    };

    const updatePlan = (index: number, field: keyof PeriodPlan, value: any) => {
        setPlans(prev => {
            const newPlans = [...prev];
            if (field === 'teacherMode') {
                // Sync legacy flag
                newPlans[index] = {
                    ...newPlans[index],
                    teacherMode: value,
                    isSpecialist: value === 'specialist'
                };
            } else {
                newPlans[index] = { ...newPlans[index], [field]: value };
            }
            return newPlans;
        });
    };

    const handleOpenLink = (url: string) => {
        if (!url) return;
        let targetUrl = url;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            targetUrl = 'https://' + url;
        }
        window.open(targetUrl, '_blank');
    };

    const handleDateSelect = (dateStr: string) => {
        setSelectedDate(dateStr);
        if (window.innerWidth < 1024) {
            setIsMobileCalendarOpen(false);
        }
    };

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDay = new Date(year, month, 1).getDay();
    const days = [];
    for (let i = 0; i < startDay; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);

    const handlePrevMonth = () => setCalendarDate(new Date(year, month - 1, 1));
    const handleNextMonth = () => setCalendarDate(new Date(year, month + 1, 1));

    const getDateStr = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    const currentDayOfWeek = new Date(selectedDate).getDay();
    const isWeekend = currentDayOfWeek === 0 || currentDayOfWeek === 6;

    return (
        <div className="lesson-workspace h-full min-h-0 flex flex-col md:flex-row overflow-auto">
            <div className={`lesson-book order-2 min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:order-1 ${isMobileCalendarOpen ? 'hidden md:flex' : 'flex'}`}>
                <div className="planning-tools flex flex-wrap justify-between items-center shrink-0 gap-2">

                    <button
                        onClick={() => setIsMobileCalendarOpen(true)}
                        className="md:hidden flex items-center gap-2 text-base-content hover:bg-base-200 p-2 rounded-lg -ml-2"
                    >
                        <div className="text-left">
                            <div className="text-sm text-base-content-secondary">날짜 선택</div>
                            <div className="font-bold">{selectedDate}</div>
                        </div>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 ml-1" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                    </button>

                    <div className="items-center gap-3 hidden md:flex">
                        <div>
                            <h2 className="text-lg font-bold text-base-content flex items-center gap-2">
                                수업 계획
                                {isWeekend && <span className="text-xs text-red-500 bg-red-50 px-2 py-0.5 rounded-full border border-red-100">주말</span>}
                            </h2>
                            <p className={`text-xs font-medium ${currentDayOfWeek === 0 ? 'text-red-500' : currentDayOfWeek === 6 ? 'text-blue-500' : 'text-base-content-secondary'}`}>
                                {selectedDate} ({DAYS_OF_WEEK[currentDayOfWeek]})
                            </p>
                        </div>
                    </div>
                    <div className="lesson-actions flex gap-2 justify-end">
                        <button
                            onClick={() => setIsBasicScheduleModalOpen(true)}
                            className="work-button"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            기초 시간표
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={loading}
                            className="work-primary disabled:opacity-50"
                        >
                            {loading ? (
                                <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                            )}
                            저장하기
                        </button>
                    </div>
                </div>

                <div className="lesson-list flex min-h-0 flex-1 flex-col overflow-y-auto">
                    {isWeekend && (
                        <div className="bg-orange-50 border border-orange-100 rounded-xl p-3 text-center shrink-0">
                            <p className="text-orange-800 font-bold text-sm">오늘은 수업이 없는 주말입니다</p>
                            <p className="text-orange-600 text-[10px] mt-1">필요하다면 기록을 남길 수 있어요.</p>
                        </div>
                    )}

                    {plans.map((plan, index) => {
                        if (plan.disabled) {
                            return (
                                <button type="button"
                                    key={plan.period}
                                    onClick={() => updatePlan(index, 'disabled', false)}
                                    className="group flex w-full shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-base-300 bg-base-100/50 p-2 transition-all hover:border-primary/50 hover:bg-primary/5 min-h-[44px] cursor-pointer"
                                >
                                    <div className="flex items-center gap-2 text-base-content-secondary group-hover:text-primary font-bold transition-colors">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110 2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                                        </svg>
                                        <span>{plan.period}교시 수업 추가</span>
                                    </div>
                                </button>
                            );
                        }

                        // A saved lesson can refer to a course removed from the basic timetable.
                        const subjectOptions = plan.subject && !subjectNames.includes(plan.subject)
                            ? [...subjectNames, plan.subject]
                            : subjectNames;
                        const teacherMode = plan.teacherMode || (plan.isSpecialist ? 'specialist' : 'general');

                        // 전담, 원어민, 스강은 모두 'Specialist View' (메모 모드)를 사용하지만
                        // 배지는 다르게 표시함
                        const isSpecialistView = teacherMode !== 'general';

                        return (
                            <div
                                key={plan.period}
                                className="lesson-row" data-specialist={isSpecialistView}
                            >
                                <button
                                    onClick={() => updatePlan(index, 'disabled', true)}
                                    className="lesson-remove planning-remove"
                                    title={`${plan.period}교시 삭제`}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                    </svg>
                                </button>

                                <div className="lesson-period">
                                    <span className={`text-xs font-bold px-2 py-1 rounded-md border
                            ${isSpecialistView ? 'bg-purple-100 text-purple-700 border-purple-200 shadow-sm' : 'bg-secondary text-secondary-content border-green-100'}
                        `}>
                                        {plan.period}교시
                                    </span>
                                    {teacherMode === 'specialist' && <span className="text-[10px] bg-purple-600 text-white px-1.5 py-0.5 rounded mt-1 font-bold shadow-sm">전담</span>}
                                    {teacherMode === 'native' && <span className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.5 rounded mt-1 font-bold shadow-sm">원어민</span>}
                                    {teacherMode === 'sports' && <span className="text-[10px] bg-cyan-600 text-white px-1.5 py-0.5 rounded mt-1 font-bold shadow-sm">스강</span>}
                                </div>

                                <div className="lesson-fields">
                                    <div>
                                        <span className="lesson-field-label" aria-hidden="true">과목</span>
                                        <SubjectSelect
                                            label={plan.period + '교시 과목'}
                                            value={plan.subject}
                                            onChange={value => updatePlan(index, 'subject', value)}
                                            options={subjectOptions}
                                            placeholder="선택"
                                            className="lesson-subject"
                                        />
                                    </div>

                                    {isSpecialistView ? (
                                        <div className="lesson-memo">
                                            <label className="lesson-field-label" htmlFor={'lesson-memo-' + plan.period}>
                                                전달사항 (준비물/알림)
                                            </label>
                                            <input
                                                type="text"
                                                id={'lesson-memo-' + plan.period} aria-label={plan.period + "교시 전달사항"} value={plan.teacherMemo || ''}
                                                onChange={(e) => updatePlan(index, 'teacherMemo', e.target.value)}
                                                placeholder="학생들에게 전달할 내용이나 메모를 입력하세요 (예: 준비물, 체육복)"
                                                className="w-full p-2 bg-purple-50/50 border border-purple-200 rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-purple-400 transition-all text-xs text-purple-900 placeholder-purple-300 shadow-sm"
                                            />
                                        </div>
                                    ) : (
                                        <>
                                            <div className="lesson-topic">
                                                <label className="lesson-field-label" htmlFor={'lesson-topic-' + plan.period}>학습 주제</label>
                                                <input
                                                    type="text"
                                                    id={'lesson-topic-' + plan.period} aria-label={plan.period + "교시 학습 주제"} value={plan.topic}
                                                    onChange={(e) => updatePlan(index, 'topic', e.target.value)}
                                                    placeholder="오늘 배울 내용을 입력하세요"
                                                    className="w-full p-2 bg-white border border-base-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all text-xs text-base-content placeholder-base-300 shadow-sm"
                                                />
                                            </div>

                                            <div className="lesson-link">
                                                <label className="lesson-field-label" htmlFor={'lesson-link-' + plan.period}>수업 자료 (링크)</label>
                                                <div className="flex gap-1.5">
                                                    <input
                                                        type="text"
                                                        id={'lesson-link-' + plan.period} aria-label={plan.period + "교시 수업 자료 링크"} value={plan.materialLink}
                                                        onChange={(e) => updatePlan(index, 'materialLink', e.target.value)}
                                                        placeholder="https://"
                                                        className="w-full p-2 bg-white border border-base-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all text-xs text-blue-600 placeholder-base-300 shadow-sm"
                                                    />
                                                    {plan.materialLink && (
                                                        <button
                                                            onClick={() => handleOpenLink(plan.materialLink)}
                                                            className="bg-base-100 hover:bg-base-200 text-primary p-2.5 rounded-lg border border-base-300 transition-colors shadow-sm"
                                                            title="링크 열기"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                                            </svg>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    <div className="lesson-mode">
                                        <label className="flex items-center gap-1 cursor-pointer">
                                            <input
                                                type="radio"
                                                name={`mode-${index}`}
                                                checked={teacherMode === 'general'}
                                                onChange={() => updatePlan(index, 'teacherMode', 'general')}
                                                className="radio radio-xs radio-primary"
                                            />
                                            <span>담임</span>
                                        </label>
                                        <label className="flex items-center gap-1 cursor-pointer">
                                            <input
                                                type="radio"
                                                name={`mode-${index}`}
                                                checked={teacherMode === 'specialist'}
                                                onChange={() => updatePlan(index, 'teacherMode', 'specialist')}
                                                className="radio radio-xs radio-secondary"
                                            />
                                            <span>전담</span>
                                        </label>
                                        {plan.subject === '영어' && (
                                            <label className="flex items-center gap-1 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name={`mode-${index}`}
                                                    checked={teacherMode === 'native'}
                                                    onChange={() => updatePlan(index, 'teacherMode', 'native')}
                                                    className="radio radio-xs radio-accent"
                                                />
                                                <span>원어민</span>
                                            </label>
                                        )}
                                        {plan.subject === '체육' && (
                                            <label className="flex items-center gap-1 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name={`mode-${index}`}
                                                    checked={teacherMode === 'sports'}
                                                    onChange={() => updatePlan(index, 'teacherMode', 'sports')}
                                                    className="radio radio-xs radio-info"
                                                />
                                                <span>스강</span>
                                            </label>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>

            <div className={`lesson-calendar shrink-0 flex-col order-1 md:order-2 min-h-0 ${!isMobileCalendarOpen ? 'hidden md:flex' : 'flex'}`}>
                <div className="planning-tools flex items-center">
                    <h3 className="font-bold text-base-content flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-base-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        날짜 선택
                    </h3>
                </div>
                <div className="p-4">
                    <div className="flex justify-between items-center mb-4">
                        <button aria-label="이전 달" onClick={handlePrevMonth} className="p-1 hover:bg-base-100 rounded-full"><svg className="w-5 h-5 text-base-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg></button>
                        <span className="font-bold text-base-content text-sm">{year}년 {month + 1}월</span>
                        <button aria-label="다음 달" onClick={handleNextMonth} className="p-1 hover:bg-base-100 rounded-full"><svg className="w-5 h-5 text-base-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg></button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 mb-2 text-center text-xs font-bold text-base-content-secondary">
                        <div className="text-red-500">일</div>
                        <div>월</div><div>화</div><div>수</div><div>목</div><div>금</div>
                        <div className="text-blue-500">토</div>
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                        {days.map((day, i) => {
                            if (!day) return <div key={`empty-${i}`}></div>;

                            const dateStr = getDateStr(day);
                            const isSelected = dateStr === selectedDate;
                            const isToday = dateStr === getTodayString();
                            const date = new Date(year, month, day);
                            const dayOfWeek = date.getDay();
                            const isSun = dayOfWeek === 0;
                            const isSat = dayOfWeek === 6;

                            return (
                                <button
                                    key={day}
                                    aria-label={dateStr} aria-pressed={isSelected}
                                    onClick={() => handleDateSelect(dateStr)}
                                    className={`
                                h-8 w-8 mx-auto rounded-full flex items-center justify-center text-xs font-bold transition-all
                                ${isSelected
                                            ? 'bg-primary text-primary-content shadow-md scale-110'
                                            : 'hover:bg-base-200 text-base-content'
                                        }
                                ${isToday && !isSelected ? 'ring-1 ring-primary text-primary' : ''}
                                ${!isSelected && isSun ? 'text-red-500' : ''}
                                ${!isSelected && isSat ? 'text-blue-500' : ''}
                            `}
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="p-4 border-t border-base-200 bg-base-50/50 rounded-b-xl flex-1 flex items-end">
                    <p className="text-xs text-base-content-secondary leading-relaxed w-full">
                        <span className="font-bold text-primary">기초 시간표</span>를 설정하면 날짜 선택 시 자동으로 과목이 채워집니다.
                    </p>
                </div>
            </div>

            {isBasicScheduleModalOpen && (
                <BasicScheduleModal
                    initialSchedule={basicSchedule}
                    grade={grade}
                    onSave={handleSaveBasicSchedule}
                    onClose={() => setIsBasicScheduleModalOpen(false)}
                />
            )}
        </div>
    );
};

export default ClassPlanner;
