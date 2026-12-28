
import './Evaluation.css';
import './EvaluationReview.css';
import CommentStudio, { type StudioMode } from './CommentStudio';
import { loadSubjectComments, saveComments } from '../services/commentStore';
import { OptionSelect, SubjectSelect, SubjectSettingsContext } from './SubjectSelect';
import { subjectStyle } from '../utils/subjectColors';
import { byStudentNumber } from '../utils/studentOrder';
import { entryOptions } from '../utils/evaluationEntry';
import CommentCopyDialog from './CommentCopyDialog';
import CommentPolishDialog from './CommentPolishDialog';
import ObservationReviewDialog from './ObservationReviewDialog';
import { observationReviewRows } from '../utils/observationReview';
import { CommentFormat, ObservationComment } from './ObservationComment';
import { observationEvidence, suggestObservation, type ObservationDraft } from '../utils/observationComment';
import { applyScores, copyScores, isUnrecorded, planPaste, type EntryChange } from '../utils/evaluationCopy';
import { useBasicSchedule } from '../hooks/useBasicSchedule';
import { StudentNumber } from './StudentNumber';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { firestore, auth } from '../firebase';
import { Student, Assessment, EvaluationRecord, EvaluationLevel, EvaluationExceptionReason } from '../types';
import { AppSettings } from '../App';
import { useModal } from '../context/ModalContext';
import { extractAssessmentPlanFromFile } from '../services/geminiService';
import { aiModelLabel } from '../constants/aiModels.js';
import { hasModelKey, resolveTaskModel } from '../utils/aiSettings';

interface EvaluationManagerProps {
  students: Student[];
  settings: AppSettings;
}

type Tab = 'setup' | 'entry' | 'missing' | 'seteuk';

const EVALUATION_EXCEPTION_LABELS: Record<EvaluationExceptionReason, string> = {
    longAbsence: '장기결석으로 인한 평가 미참여',
    transfer: '전입으로 인한 평가 미참여',
    koreanBeginner: '한글 미해득으로 인한 평가 미참여',
    separateEntry: '별도 입력',
    other: '기타 사유',
};

// --- Constants & Helpers ---

const SUBJECT_ORDER = ['국어', '수학', '사회', '과학', '음악', '미술', '도덕', '실과', '체육', '영어'];

const sortSubjects = (a: string, b: string) => {
    const indexA = SUBJECT_ORDER.indexOf(a);
    const indexB = SUBJECT_ORDER.indexOf(b);

    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    
    return a.localeCompare(b);
};

const sortAssessments = (a: Assessment, b: Assessment) => {
    if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
    const subCompare = sortSubjects(a.subject, b.subject);
    if (subCompare !== 0) return subCompare;
    const getMonth = (timing: string) => {
        if (!timing) return 99;
        const match = timing.match(/(\d+)월/);
        return match ? parseInt(match[1]) : 99;
    };
    const timeA = getMonth(a.timing || '');
    const timeB = getMonth(b.timing || '');
    if (timeA !== timeB) {
        const normalize = (m: number) => m < 3 ? m + 12 : m;
        return normalize(timeA) - normalize(timeB);
    }
    return a.evaluationElement.localeCompare(b.evaluationElement);
};

const getCurrentSemester = () => {
    const month = new Date().getMonth() + 1; // 1-12
    // 3~8월: 1학기, 9~2월: 2학기
    return (month >= 3 && month <= 8) ? '1' : '2';
};

type SemesterFilter = 'all' | '1' | '2';
type SubjectGroupFilter = 'all' | 'core' | 'arts' | 'others';

const SUBJECT_GROUP_FILTERS: { id: SubjectGroupFilter; label: string; subjects?: string[] }[] = [
    { id: 'all', label: '전체' },
    { id: 'core', label: '국·수·사', subjects: ['국어', '수학', '사회'] },
    { id: 'arts', label: '음·미·체', subjects: ['음악', '미술', '체육'] },
    { id: 'others', label: '그 외' },
];

const getSubjectGroup = (subject: string): Exclude<SubjectGroupFilter, 'all'> => {
    const normalized = (subject || '').replace(/\s/g, '');
    const matches = (id: SubjectGroupFilter) =>
        SUBJECT_GROUP_FILTERS.find(group => group.id === id)?.subjects?.some(name => normalized.startsWith(name));
    if (matches('core')) return 'core';
    if (matches('arts')) return 'arts';
    return 'others';
};

const SETUP_FILTER_STORAGE_KEY = 'growup.assessmentSetupFilter';

const loadSetupFilter = (): { semester: SemesterFilter; group: SubjectGroupFilter; hideExcluded: boolean } => {
    const fallback = { semester: 'all' as SemesterFilter, group: 'all' as SubjectGroupFilter, hideExcluded: false };
    try {
        const saved = JSON.parse(localStorage.getItem(SETUP_FILTER_STORAGE_KEY) || '{}');
        return {
            semester: ['all', '1', '2'].includes(saved.semester) ? saved.semester : fallback.semester,
            group: SUBJECT_GROUP_FILTERS.some(group => group.id === saved.group) ? saved.group : fallback.group,
            hideExcluded: Boolean(saved.hideExcluded),
        };
    } catch {
        return fallback;
    }
};

// --- Sub-Components ---

const AssessmentPreviewModal = ({ 
    previewData, 
    onClose, 
    onSave 
}: { 
    previewData: Omit<Assessment, 'id' | 'createdAt' | 'schoolYear'>[], 
    onClose: () => void, 
    onSave: (data: Omit<Assessment, 'id' | 'createdAt' | 'schoolYear'>[]) => Promise<void> 
}) => {
    const [editableData, setEditableData] = useState(previewData);
    const [isSaving, setIsSaving] = useState(false);

    const handleChange = (index: number, field: string, value: any) => {
        setEditableData(prev => {
            const newData = [...prev];
            newData[index] = { ...newData[index], [field]: value };
            return newData;
        });
    };

    const handleSave = async () => {
        setIsSaving(true);
        await onSave(editableData);
        setIsSaving(false);
    };

    const handleDeleteRow = (index: number) => {
        setEditableData(prev => prev.filter((_, i) => i !== index));
    };

    const inputClass = "w-full text-center bg-white text-gray-900 border border-gray-300 focus:outline-none focus:ring-1 focus:ring-primary rounded h-7 text-sm";
    const domainInputClass = "w-full min-h-[3.5rem] resize-none overflow-hidden text-center bg-white text-gray-900 border border-gray-300 focus:outline-none focus:ring-1 focus:ring-primary rounded px-2 py-1 text-sm leading-tight [align-content:center]";

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            if (editableData.length > 0 && !isSaving) {
                handleSave();
            }
        }
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
            <div 
                className="bg-white rounded-xl shadow-2xl w-full max-w-[min(96vw,1400px)] max-h-[90vh] flex flex-col border border-base-300" 
                onClick={e => e.stopPropagation()}
                onKeyDown={handleKeyDown}
            >
                <div className="p-4 border-b border-base-200 bg-base-50 flex justify-between items-center rounded-t-xl">
                    <h3 className="text-xl font-bold text-base-content flex items-center gap-2">
                        추출된 평가 계획 확인
                    </h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                
                <div className="flex-1 overflow-auto custom-scrollbar p-4 bg-base-100">
                    <div className="alert bg-blue-50 border-blue-200 text-blue-800 text-sm mb-4">
                        AI가 추출한 내용을 확인하세요. <strong>교과, 학기, 내용</strong>이 올바르지 않다면 직접 수정할 수 있습니다. <br/>
                        확인이 완료되면 우측 하단의 <strong>'저장하기'</strong> 버튼을 눌러주세요. (Enter)
                    </div>
                    <table className="w-full min-w-[1120px] text-sm border-collapse table-fixed">
                        <thead>
                            <tr className="bg-base-200 text-left text-gray-700 font-bold">
                                <th className="p-2 border w-12 text-center">학기</th>
                                <th className="p-2 border w-16 text-center">시기</th>
                                <th className="p-2 border w-24 text-center">교과</th>
                                <th className="p-2 border w-56 text-center">영역</th>
                                <th className="p-2 border">평가요소 / 성취기준</th>
                                <th className="p-2 border w-12 text-center">삭제</th>
                            </tr>
                        </thead>
                        <tbody>
                            {editableData.map((item, index) => (
                                <tr key={index} className="hover:bg-base-50">
                                    <td className="p-1 border bg-white">
                                        <input 
                                            value={item.semester} 
                                            onChange={e => handleChange(index, 'semester', e.target.value)} 
                                            className={`${inputClass} text-gray-900`}
                                        />
                                    </td>
                                    <td className="p-1 border bg-white">
                                        <input 
                                            value={item.timing || ''} 
                                            onChange={e => handleChange(index, 'timing', e.target.value)} 
                                            className={`${inputClass} text-gray-900`}
                                            placeholder="시기"
                                        />
                                    </td>
                                    <td className="p-1 border bg-white">
                                        <input 
                                            value={item.subject} 
                                            onChange={e => handleChange(index, 'subject', e.target.value)} 
                                            className={`${inputClass} text-gray-900`}
                                        />
                                    </td>
                                    <td className="p-1 border bg-white align-top">
                                        <textarea 
                                            value={item.domain} 
                                            onChange={e => handleChange(index, 'domain', e.target.value)} 
                                            className={domainInputClass}
                                            rows={2}
                                        />
                                    </td>
                                    <td className="p-1 border bg-white">
                                        <input 
                                            value={item.evaluationElement} 
                                            onChange={e => handleChange(index, 'evaluationElement', e.target.value)} 
                                            className="w-full bg-white text-gray-900 border border-gray-300 focus:outline-none focus:ring-1 focus:ring-primary rounded mb-1 px-2 py-1 font-bold"
                                            placeholder="평가요소"
                                        />
                                        <input 
                                            value={item.achievementStandard} 
                                            onChange={e => handleChange(index, 'achievementStandard', e.target.value)} 
                                            className="w-full bg-white text-gray-900 border border-gray-200 focus:outline-none focus:ring-1 focus:ring-primary rounded text-xs px-2 py-1"
                                            placeholder="성취기준"
                                        />
                                    </td>
                                    <td className="p-1 border text-center bg-white">
                                        <button onClick={() => handleDeleteRow(index)} className="text-red-500 hover:text-red-700">
                                            <svg className="w-5 h-5 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="p-4 border-t border-base-200 bg-base-50 rounded-b-xl flex justify-end gap-3">
                    <button onClick={onClose} className="px-5 py-2 rounded-lg font-bold text-gray-600 hover:bg-gray-200 transition-colors">
                        취소
                    </button>
                    <button 
                        onClick={handleSave} 
                        disabled={isSaving || editableData.length === 0}
                        className="px-6 py-2 rounded-lg font-bold text-white bg-primary hover:bg-primary-focus shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        {isSaving ? <span className="loading loading-spinner loading-sm"></span> : null}
                        {editableData.length}건 저장하기 (Enter)
                    </button>
                </div>
            </div>
        </div>
    );
};

const AssessmentSetup = ({ 
    assessments, 
    onAdd, 
    onUpdate, 
    onDelete, 
    onDeleteSemester,
    schoolYear,
    settings
}: { 
    assessments: Assessment[], 
    onAdd: (a: any) => Promise<void>, 
    onUpdate: (id: string, a: any) => Promise<void>,
    onDelete: (id: string) => void, 
    onDeleteSemester: (semester: string) => Promise<void>,
    schoolYear: string,
    settings: AppSettings
}) => {
    const { showAlert } = useModal();
    const subjectSettings = React.useContext(SubjectSettingsContext);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [processingProgress, setProcessingProgress] = useState(0);
    const [processingMessage, setProcessingMessage] = useState('');
    const [processingDetail, setProcessingDetail] = useState('');
    const [previewData, setPreviewData] = useState<Omit<Assessment, 'id' | 'createdAt' | 'schoolYear'>[]>([]);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [semesterFilter, setSemesterFilter] = useState<SemesterFilter>(() => loadSetupFilter().semester);
    const [groupFilter, setGroupFilter] = useState<SubjectGroupFilter>(() => loadSetupFilter().group);
    const [hideExcluded, setHideExcluded] = useState(() => loadSetupFilter().hideExcluded);
    const [searchQuery, setSearchQuery] = useState('');
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);
    // Below the lg breakpoint (portrait tablets) the form is shown as a bottom sheet instead of a side column.
    const [isFormSheetOpen, setIsFormSheetOpen] = useState(false);
    const createInitialFormState = () => ({
        semester: (semesterFilter === 'all' ? getCurrentSemester() : semesterFilter) as string,
        subject: '국어',
        domain: '',
        achievementStandard: '',
        evaluationElement: '',
        timing: '',
        criteria: { high: '', middle: '', low: '' }
    });
    const [formData, setFormData] = useState(createInitialFormState);

    useEffect(() => {
        try {
            localStorage.setItem(SETUP_FILTER_STORAGE_KEY, JSON.stringify({ semester: semesterFilter, group: groupFilter, hideExcluded }));
        } catch {
            // 저장 공간을 쓸 수 없는 환경에서는 필터를 기억하지 않는다.
        }
    }, [semesterFilter, groupFilter, hideExcluded]);

    const sortedAssessments = useMemo(() => {
        return [...assessments].sort(sortAssessments);
    }, [assessments]);

    const searchedAssessments = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return sortedAssessments.filter(a => {
            if (hideExcluded && a.isExcluded) return false;
            if (!query) return true;
            return [a.subject, a.domain, a.evaluationElement, a.achievementStandard, a.timing]
                .some(value => (value || '').toLowerCase().includes(query));
        });
    }, [sortedAssessments, searchQuery, hideExcluded]);

    const semesterCounts = useMemo(() => {
        const inGroup = searchedAssessments.filter(a => groupFilter === 'all' || getSubjectGroup(a.subject) === groupFilter);
        return {
            all: inGroup.length,
            '1': inGroup.filter(a => a.semester === '1').length,
            '2': inGroup.filter(a => a.semester === '2').length,
        } as Record<SemesterFilter, number>;
    }, [searchedAssessments, groupFilter]);

    const groupCounts = useMemo(() => {
        const inSemester = searchedAssessments.filter(a => semesterFilter === 'all' || a.semester === semesterFilter);
        const counts: Record<SubjectGroupFilter, number> = { all: inSemester.length, core: 0, arts: 0, others: 0 };
        inSemester.forEach(a => { counts[getSubjectGroup(a.subject)] += 1; });
        return counts;
    }, [searchedAssessments, semesterFilter]);

    const visibleAssessments = useMemo(() => searchedAssessments.filter(a =>
        (semesterFilter === 'all' || a.semester === semesterFilter)
        && (groupFilter === 'all' || getSubjectGroup(a.subject) === groupFilter)
    ), [searchedAssessments, semesterFilter, groupFilter]);

    const visibleExcludedCount = visibleAssessments.filter(a => a.isExcluded).length;
    const allVisibleExcluded = visibleAssessments.length > 0 && visibleExcludedCount === visibleAssessments.length;
    const hasActiveFilter = semesterFilter !== 'all' || groupFilter !== 'all' || hideExcluded || searchQuery.trim() !== '';

    const handleResetFilters = () => {
        setSemesterFilter('all');
        setGroupFilter('all');
        setHideExcluded(false);
        setSearchQuery('');
    };

    const handleBulkExclude = async () => {
        if (visibleAssessments.length === 0) return;
        const nextExcluded = !allVisibleExcluded;
        const targets = visibleAssessments.filter(a => Boolean(a.isExcluded) !== nextExcluded);
        setIsBulkUpdating(true);
        try {
            await Promise.all(targets.map(a => onUpdate(a.id, { isExcluded: nextExcluded })));
        } catch {
            await showAlert("일괄 변경 중 오류가 발생했습니다.");
        } finally {
            setIsBulkUpdating(false);
        }
    };

    useEffect(() => {
        if (!isFormSheetOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsFormSheetOpen(false);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isFormSheetOpen]);

    const handleOpenNewForm = () => {
        handleResetForm();
        setIsFormSheetOpen(true);
    };

    const handleCloseFormSheet = () => {
        setIsFormSheetOpen(false);
        handleResetForm();
    };

    const handleSelectAssessment = (assessment: Assessment) => {
        setIsFormSheetOpen(true);
        setEditingId(assessment.id);
        setFormData({
            semester: assessment.semester,
            subject: assessment.subject,
            domain: assessment.domain,
            achievementStandard: assessment.achievementStandard,
            evaluationElement: assessment.evaluationElement,
            timing: assessment.timing || '',
            criteria: { ...assessment.criteria }
        });
    };

    const handleResetForm = () => {
        setEditingId(null);
        setFormData(createInitialFormState());
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingId) {
                await onUpdate(editingId, { ...formData });
                await showAlert("평가 계획이 수정되었습니다.");
            } else {
                await onAdd({ ...formData, schoolYear, createdAt: Date.now() });
                await showAlert("평가 계획이 추가되었습니다.");
            }
            handleResetForm();
            setIsFormSheetOpen(false);
        } catch (e) {
            await showAlert("오류가 발생했습니다.");
        }
    };

    const assessmentModel = resolveTaskModel(settings, 'assessment');
    const chooseAssessmentFile = () => {
        if (!hasModelKey(settings, assessmentModel)) {
            void showAlert(`AI 설정에서 ${aiModelLabel(assessmentModel)}에 사용할 API 키를 등록해 주세요.`);
            return;
        }
        fileInputRef.current?.click();
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsProcessing(true);
        setProcessingProgress(0);
        setProcessingMessage("파일을 읽고 있습니다...");
        setProcessingDetail('');
        // Creeps toward the end of the current section so long AI calls still show movement.
        let progressCap = 90;
        const progressInterval = setInterval(() => {
            setProcessingProgress(prev => Math.min(prev + Math.random() * 2, progressCap));
        }, 400);

        try {
            const { plans: extractedPlans, failedPages } = await extractAssessmentPlanFromFile(
                file,
                undefined,
                assessmentModel,
                (completed, total) => {
                    if (total <= 1) return;
                    progressCap = Math.min(95, 5 + (90 * (completed + 1)) / total);
                    setProcessingProgress(prev => Math.max(prev, 5 + (90 * completed) / total));
                    setProcessingDetail(`문서를 ${total}개 구간으로 나누어 분석 중 (${completed}/${total} 완료)`);
                }
            );
            clearInterval(progressInterval);
            setProcessingProgress(100);
            if (extractedPlans.length === 0) {
                setIsProcessing(false);
                await showAlert("문서에서 평가 계획을 추출하지 못했습니다. 표가 선명하게 보이는 PDF 또는 이미지인지 확인해 주세요.");
                return;
            }
            setTimeout(async () => {
                setPreviewData(extractedPlans);
                setIsPreviewOpen(true);
                setIsProcessing(false);
                if (failedPages.length > 0) {
                    await showAlert(`일부 구간(${failedPages.join(', ')})은 분석하지 못했습니다. 미리보기에서 누락된 항목을 확인해 주세요.`);
                }
            }, 500);
        } catch (err) {
            clearInterval(progressInterval);
            setIsProcessing(false);
            const reason = err instanceof Error && err.message ? `\n${err.message}` : '';
            await showAlert(`파일 처리 중 오류가 발생했습니다.${reason}`);
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    useEffect(() => {
        if (!isProcessing) return;
        if (processingProgress < 30) setProcessingMessage("AI 서버로 문서를 전송하고 있습니다...");
        else if (processingProgress < 70) setProcessingMessage(`${aiModelLabel(assessmentModel)} · 문서를 분석하고 있습니다...`);
        else setProcessingMessage("평가 요소와 기준을 추출하여 구조화하고 있습니다...");
    }, [processingProgress, isProcessing, assessmentModel]);

    const handleSavePreview = async (data: Omit<Assessment, 'id' | 'createdAt' | 'schoolYear'>[]) => {
        try {
            let addedCount = 0;
            for (const plan of data) {
                const sem = plan.semester ? plan.semester.replace(/[^1-2]/g, '') : formData.semester;
                await onAdd({
                    schoolYear,
                    semester: sem || '1',
                    subject: plan.subject || '미지정',
                    domain: plan.domain || '',
                    timing: plan.timing || '',
                    achievementStandard: plan.achievementStandard || '',
                    evaluationElement: plan.evaluationElement || '추출된 평가 요소',
                    criteria: {
                        high: plan.criteria?.high || '',
                        middle: plan.criteria?.middle || '',
                        low: plan.criteria?.low || ''
                    },
                    createdAt: Date.now()
                });
                addedCount++;
            }
            setIsPreviewOpen(false);
            setPreviewData([]);
            await showAlert(`${addedCount}건의 평가 계획이 저장되었습니다.`);
        } catch (e) {
            console.error(e);
            await showAlert("저장 중 오류가 발생했습니다.");
        }
    };

    const inputClass = "w-full p-2 rounded border border-base-300 bg-white text-gray-900 focus:ring-primary focus:border-primary placeholder-gray-400";

    return (
        <div className="h-full flex flex-col lg:flex-row gap-4 p-3 sm:p-4 overflow-y-auto lg:overflow-hidden pb-20 lg:pb-0">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept="image/*,application/pdf" />
            {isPreviewOpen && (
                <AssessmentPreviewModal 
                    previewData={previewData} 
                    onClose={() => setIsPreviewOpen(false)} 
                    onSave={handleSavePreview} 
                />
            )}
            
            <div className="flex-1 overflow-y-auto custom-scrollbar border border-base-300 rounded-xl relative bg-white flex flex-col min-h-[400px]">
                 {isProcessing && (
                    <div className="absolute inset-0 bg-black/60 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl p-8 max-w-sm w-full shadow-2xl flex flex-col items-center animate-[scaleIn_0.3s_ease-out]">
                            <h3 className="text-xl font-bold text-gray-800 mb-2">AI 분석 진행 중</h3>
                            <div className="w-full bg-gray-200 rounded-full h-2.5 mb-4 overflow-hidden">
                                <div className="bg-primary h-2.5 rounded-full transition-all duration-300 ease-out" style={{ width: `${processingProgress}%` }}></div>
                            </div>
                            <p className="text-sm text-gray-600 text-center font-medium min-h-[3rem] flex items-center justify-center">{processingMessage}</p>
                            {processingDetail && <p className="text-xs text-gray-500 text-center">{processingDetail}</p>}
                        </div>
                    </div>
                 )}
                 <div className="px-3 pt-3 pb-2 border-b border-base-200 bg-base-50 shrink-0 space-y-2">
                     <div className="flex flex-wrap justify-between items-center gap-2">
                         <span className="text-sm font-bold text-gray-700">
                             등록된 계획 목록
                             <span className="ml-1.5 text-xs font-medium text-gray-400">총 {assessments.length}건</span>
                         </span>
                         <div className="flex flex-wrap items-center gap-1.5">
                            <button type="button" onClick={handleOpenNewForm} className="lg:hidden text-xs bg-primary text-white hover:bg-primary-focus px-3 py-1.5 rounded-lg font-bold shadow-sm transition-colors">+ 새 계획</button>
                            <button type="button" onClick={chooseAssessmentFile} title={aiModelLabel(assessmentModel)} className="lg:hidden text-xs bg-white border border-base-300 hover:bg-base-100 px-3 py-1.5 rounded-lg font-bold shadow-sm text-gray-700 transition-colors">PDF/이미지</button>
                            <button onClick={() => onDeleteSemester('1')} className="text-[11px] text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-md font-bold transition-colors">1학기 초기화</button>
                            <button onClick={() => onDeleteSemester('2')} className="text-[11px] text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-md font-bold transition-colors">2학기 초기화</button>
                         </div>
                     </div>
                     <div className="flex flex-wrap items-center gap-2">
                         <div className="inline-flex rounded-lg bg-white border border-base-300 p-0.5 shadow-sm" role="group" aria-label="학기 선택">
                             {(['all', '1', '2'] as SemesterFilter[]).map(value => (
                                 <button
                                     key={value}
                                     type="button"
                                     onClick={() => setSemesterFilter(value)}
                                     aria-pressed={semesterFilter === value}
                                     className={`px-3 py-1 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${semesterFilter === value ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-base-100'}`}
                                 >
                                     {value === 'all' ? '전체 학기' : `${value}학기`}
                                     <span className={`ml-1 font-medium ${semesterFilter === value ? 'text-white/80' : 'text-gray-400'}`}>{semesterCounts[value]}</span>
                                 </button>
                             ))}
                         </div>
                         <div className="inline-flex rounded-lg bg-white border border-base-300 p-0.5 shadow-sm" role="group" aria-label="교과 묶음 선택">
                             {SUBJECT_GROUP_FILTERS.map(group => (
                                 <button
                                     key={group.id}
                                     type="button"
                                     onClick={() => setGroupFilter(group.id)}
                                     aria-pressed={groupFilter === group.id}
                                     title={group.subjects ? group.subjects.join(', ') : group.id === 'others' ? '국·수·사, 음·미·체를 제외한 교과' : undefined}
                                     className={`px-3 py-1 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${groupFilter === group.id ? 'bg-gray-800 text-white shadow-sm' : 'text-gray-600 hover:bg-base-100'}`}
                                 >
                                     {group.label}
                                     <span className={`ml-1 font-medium ${groupFilter === group.id ? 'text-white/70' : 'text-gray-400'}`}>{groupCounts[group.id]}</span>
                                 </button>
                             ))}
                         </div>
                         <div className="relative flex-1 min-w-[10rem]">
                             <svg className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" /></svg>
                             <input
                                 type="search"
                                 value={searchQuery}
                                 onChange={e => setSearchQuery(e.target.value)}
                                 placeholder="평가요소·성취기준 검색"
                                 className="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg border border-base-300 bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary"
                             />
                         </div>
                     </div>
                     <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                         <div className="flex items-center gap-3 text-gray-500">
                             <span>
                                 <strong className="text-gray-800">{visibleAssessments.length}</strong>건 표시
                                 {visibleExcludedCount > 0 && <span className="ml-1">(입력 제외 {visibleExcludedCount})</span>}
                             </span>
                             <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                 <input type="checkbox" checked={hideExcluded} onChange={e => setHideExcluded(e.target.checked)} className="w-3.5 h-3.5 accent-primary" />
                                 입력 제외 숨기기
                             </label>
                             {hasActiveFilter && (
                                 <button type="button" onClick={handleResetFilters} className="text-primary font-bold hover:underline">필터 초기화</button>
                             )}
                         </div>
                         <button
                             type="button"
                             onClick={handleBulkExclude}
                             disabled={visibleAssessments.length === 0 || isBulkUpdating}
                             title="현재 목록에 보이는 평가 계획의 입력 제외를 한 번에 바꿉니다 (전담 교과 등)"
                             className="px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-amber-700 font-bold hover:bg-amber-100 transition-colors disabled:opacity-40"
                         >
                             {isBulkUpdating ? '변경 중...' : allVisibleExcluded ? '표시된 항목 입력 제외 해제' : '표시된 항목 모두 입력 제외'}
                         </button>
                     </div>
                 </div>
                 {/* iPad Fix: Added pb-40 */}
                 <div className="overflow-auto custom-scrollbar flex-1 pb-40">
                    <table className="w-full text-sm">
                        <thead className="bg-white sticky top-0 z-10 text-xs text-gray-500 shadow-sm">
                            <tr>
                                {semesterFilter === 'all' && <th className="px-2 py-2 w-16 text-center border-b font-bold">학기</th>}
                                <th className="px-2 py-2 w-20 text-center border-b font-bold">교과</th>
                                <th className="px-2 py-2 text-left border-b font-bold">평가요소 / 성취기준</th>
                                <th className="px-2 py-2 w-16 text-center border-b font-bold whitespace-nowrap">입력 제외</th>
                                <th className="px-2 py-2 w-12 text-center border-b font-bold">삭제</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-base-200">
                            {visibleAssessments.map(a => (
                                <tr 
                                    key={a.id} 
                                    className={`hover:bg-base-50 cursor-pointer transition-colors ${editingId === a.id ? 'bg-primary/5 border-l-4 border-l-primary' : ''} ${a.isExcluded ? 'opacity-55 bg-gray-50' : ''}`}
                                    onClick={() => handleSelectAssessment(a)}
                                >
                                    {semesterFilter === 'all' && (
                                        <td className="px-2 py-2.5 text-center">
                                            <span className="inline-block px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-bold text-xs border border-gray-200 whitespace-nowrap badge-no-wrap">
                                                {a.semester}학기
                                            </span>
                                        </td>
                                    )}
                                    <td className="px-2 py-2.5 text-center">
                                        <span className="subject-label" style={subjectStyle(a.subject, subjectSettings)}>
                                            {a.subject}
                                        </span>
                                        {a.timing && <div className="text-[10px] text-gray-500 mt-1 font-bold">{a.timing}</div>}
                                    </td>
                                    <td className="px-2 py-2.5">
                                        {a.domain && <div className="text-[11px] font-medium text-gray-400 leading-tight mb-0.5 truncate">{a.domain}</div>}
                                        <div className="font-bold text-gray-800 leading-snug">{a.evaluationElement}</div>
                                        <div className="text-xs text-gray-500 mt-0.5 line-clamp-2" title={a.achievementStandard}>{a.achievementStandard}</div>
                                    </td>
                                    <td className="px-2 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                                        <label className="cursor-pointer flex items-center justify-center group" title="전담 교사 담당 등으로 평가 입력 제외 시 체크">
                                            <input 
                                                type="checkbox" 
                                                checked={a.isExcluded || false} 
                                                onChange={(e) => onUpdate(a.id, { isExcluded: e.target.checked })}
                                                className="checkbox checkbox-sm checkbox-warning border-base-300" 
                                            />
                                        </label>
                                    </td>
                                    <td className="px-2 py-2.5 text-center">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); onDelete(a.id); }} 
                                            className="text-red-500 hover:bg-red-50 p-1.5 rounded transition-colors"
                                            title="삭제"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {assessments.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-base-content-secondary">등록된 평가 계획이 없습니다. PDF/이미지 버튼으로 평가 계획 문서를 불러올 수 있습니다.</td></tr>}
                            {assessments.length > 0 && visibleAssessments.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="p-8 text-center text-gray-500">
                                        조건에 맞는 평가 계획이 없습니다.
                                        <button type="button" onClick={handleResetFilters} className="ml-2 text-primary font-bold hover:underline">필터 초기화</button>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                 </div>
            </div>
            {/* iPad Fix: Added pb-32 to form container scroll */}
            {isFormSheetOpen && (
                <div className="lg:hidden fixed inset-0 z-[110] bg-black/40 backdrop-blur-[1px]" onClick={handleCloseFormSheet} aria-hidden="true" />
            )}
            <div
                className={`${isFormSheetOpen ? 'fixed inset-x-0 bottom-0 z-[111] max-h-[88vh] rounded-t-2xl shadow-2xl flex pb-8' : 'hidden'} lg:static lg:z-auto lg:flex lg:max-h-full lg:h-fit lg:rounded-xl lg:shadow-inner lg:pb-32 w-full lg:w-96 shrink-0 bg-base-50 p-4 border border-base-300 overflow-y-auto custom-scrollbar flex-col`}
                role={isFormSheetOpen ? 'dialog' : undefined}
                aria-modal={isFormSheetOpen ? true : undefined}
            >
                <div className="lg:hidden mx-auto -mt-1 mb-3 h-1.5 w-10 rounded-full bg-gray-300" aria-hidden="true" />
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-lg flex items-center gap-2 text-base-content">
                        {editingId ? <span className="text-primary">평가 계획 수정</span> : <span className="text-primary">+ 평가 계획 등록</span>}
                    </h3>
                    <div className="flex items-center gap-1.5">
                        {!editingId && (
                            <button type="button" onClick={chooseAssessmentFile} title={aiModelLabel(assessmentModel)} className="hidden lg:flex text-xs bg-white border border-base-300 hover:bg-base-100 px-3 py-1.5 rounded-lg font-bold items-center gap-1 shadow-sm text-gray-700">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                PDF/이미지
                            </button>
                        )}
                        <button type="button" onClick={handleCloseFormSheet} className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:bg-base-200" aria-label="닫기">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                </div>
                <form onSubmit={handleSubmit} className="space-y-3 flex-1">
                    {/* ... Form inputs ... */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-xs font-bold mb-1 text-gray-600">학기</label>
                            <OptionSelect label="학기" className="w-full" value={formData.semester}
                                onChange={semester => setFormData({...formData, semester})}
                                options={[{ value: '1', text: '1학기' }, { value: '2', text: '2학기' }]} />
                        </div>
                        <div>
                            <label className="block text-xs font-bold mb-1 text-gray-600">교과</label>
                            <input className={inputClass} value={formData.subject} onChange={e => setFormData({...formData, subject: e.target.value})} placeholder="예: 국어" required />
                        </div>
                    </div>
                    {/* ... other inputs ... */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-xs font-bold mb-1 text-gray-600">영역</label>
                            <input className={inputClass} value={formData.domain} onChange={e => setFormData({...formData, domain: e.target.value})} placeholder="예: 읽기" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold mb-1 text-gray-600">평가 시기</label>
                            <input className={inputClass} value={formData.timing} onChange={e => setFormData({...formData, timing: e.target.value})} placeholder="예: 4월" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold mb-1 text-gray-600">성취기준</label>
                        <input className={inputClass} value={formData.achievementStandard} onChange={e => setFormData({...formData, achievementStandard: e.target.value})} placeholder="예: [6국01-02] 의견을 제시하고..." required />
                    </div>
                    <div>
                        <label className="block text-xs font-bold mb-1 text-gray-600">평가요소</label>
                        <input className={`${inputClass} font-bold`} value={formData.evaluationElement} onChange={e => setFormData({...formData, evaluationElement: e.target.value})} placeholder="예: 토의 주제를 파악하고..." required />
                    </div>
                    <div className="bg-white p-3 rounded border border-base-200 space-y-2">
                        <label className="block text-xs font-bold text-center border-b pb-1 text-gray-700">평가 기준 (채점 가이드)</label>
                        <div>
                            <span className="text-xs font-bold text-green-600">잘함</span>
                            <textarea className={`${inputClass} border-green-100 text-sm`} rows={4} value={formData.criteria.high} onChange={e => setFormData({...formData, criteria: {...formData.criteria, high: e.target.value}})} placeholder="내용..." />
                        </div>
                        <div>
                            <span className="text-xs font-bold text-yellow-600">보통</span>
                            <textarea className={`${inputClass} border-yellow-100 text-sm`} rows={4} value={formData.criteria.middle} onChange={e => setFormData({...formData, criteria: {...formData.criteria, middle: e.target.value}})} placeholder="내용..." />
                        </div>
                        <div>
                            <span className="text-xs font-bold text-red-600">노력요함</span>
                            <textarea className={`${inputClass} border-red-100 text-sm`} rows={4} value={formData.criteria.low} onChange={e => setFormData({...formData, criteria: {...formData.criteria, low: e.target.value}})} placeholder="내용..." />
                        </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                         {editingId && (
                            <button type="button" onClick={handleResetForm} className="flex-1 py-2 bg-base-300 text-base-content font-bold rounded shadow hover:bg-gray-400 text-sm">
                                취소 (새로 등록)
                            </button>
                        )}
                        <button type="submit" className="flex-1 py-2 bg-primary text-primary-content font-bold rounded shadow hover:bg-primary-focus text-sm">
                            {editingId ? '수정 저장' : '저장하기'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const evaluationTabs: Record<Tab, string> = {
    entry: '평가 입력', missing: '미입력 현황', seteuk: '세특 관리', setup: '평가 계획 설정'
};
const grades = [['high', '잘함'], ['middle', '보통'], ['low', '노력요함'], ['none', '미실시']] as const;

const EvalIcon = ({ name }: { name: 'save' | 'book' | 'down' | 'close' | 'check' | 'copy' }) => (
    <svg className="ev-icon" aria-hidden="true" viewBox="0 0 24 24">
        <path d={{
            save: 'M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm2 0v6h9V3M7 21v-8h10v8',
            copy: 'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1',
            book: 'M2 4q6-1 10 2 4-3 10-2v15q-5-1-10 2-5-3-10-2ZM12 6v15',
            down: 'm5.5 9 6.5 6.5L18.5 9', close: 'M6 6l12 12M18 6 6 18', check: 'm5 12 4.8 4.8L19 7'
        }[name]} />
    </svg>
);

const EvaluationBar = ({active, navigate, children}: {
    active: Tab, navigate: (tab: Tab) => void, children?: React.ReactNode
}) => (
    <div className="work-bar ev-bar">
        <h1 className="work-title">학생평가</h1>
        <nav className="work-tabs" aria-label="학생평가">
            {(Object.keys(evaluationTabs) as Tab[]).map(tab =>
                <button key={tab} onClick={() => navigate(tab)} aria-current={tab === active ? 'page' : undefined}>{evaluationTabs[tab]}</button>
            )}
        </nav>
        {children && <div className="work-actions">{children}</div>}
    </div>
);

type CopiedEvaluation = {
    assessmentId: string;
    source: string;
    entries: ReadonlyMap<string, EntryChange>;
};

function groupEntryStudents(students: Student[]) {
    const boys: Student[] = [], girls: Student[] = [], unassigned: Student[] = [];
    for (const student of students) {
        const gender = student.gender?.trim();
        if (gender?.startsWith('남')) boys.push(student);
        else if (gender?.startsWith('여')) girls.push(student);
        else unassigned.push(student);
    }
    return [
        { title: '남학생', members: boys },
        { title: '여학생', members: girls },
        { title: '성별 미지정', members: unassigned },
    ];
}

const EvaluationEntry = ({ students, assessments, evaluations, onSave, navigateToAssessmentId, navigate }: {
    students: Student[],
    assessments: Assessment[],
    evaluations: Record<string, Record<string, EvaluationRecord>>,
    onSave: (aid: string, updates: {studentId: string, level: EvaluationLevel, exceptionReason?: EvaluationExceptionReason}[]) => Promise<void>,
    navigateToAssessmentId?: string, navigate: (tab: Tab) => void
}) => {
    const {showAlert, showConfirm, showToast} = useModal();
    const entry = assessments.find(a => a.id === navigateToAssessmentId);
    const [semester, setSemester] = useState(entry?.semester || getCurrentSemester());
    const [subject, setSubject] = useState(entry?.subject);
    const [domain, setDomain] = useState(entry ? entry.domain || '영역 없음' : undefined);
    const [assessmentId, setAssessmentId] = useState(entry?.id);
    const [changes, setChanges] = useState<Record<string, EntryChange>>({});
    const [copied, setCopied] = useState<CopiedEvaluation | null>(null);
    const [overwrite, setOverwrite] = useState(false);
    const [saving, setSaving] = useState(false);
    const [missingOnly, setMissingOnly] = useState(() => !!entry && students.some(s => isUnrecorded(evaluations[entry.id]?.[s.id])));
    const [criteria, setCriteria] = useState<boolean | null>(null);
    const [wide, setWide] = useState(() => window.matchMedia('(min-width:1600px)').matches);
    const [twoColumns, setTwoColumns] = useState(false);
    const [activeStudent, setActiveStudent] = useState('');
    const roster = useRef<HTMLDivElement>(null);
    const criteriaToggle = useRef<HTMLButtonElement>(null);
    const open = criteria ?? wide;

    const available = useMemo(() => assessments.filter(a => a.semester === semester && !a.isExcluded), [assessments, semester]);
    const subjects = [...new Set(available.map(a => a.subject))].sort(sortSubjects);
    const currentSubject = subjects.find(s => s === subject) || subjects[0];
    const { domains, currentDomain, topics } = useMemo(() =>
        entryOptions(available, currentSubject, domain), [available, currentSubject, domain]);
    const selected = topics.find(a => a.id === assessmentId) || topics[0];
    const saved = evaluations[selected?.id] || {};
    const dirty = Object.keys(changes).length;
    const sorted = useMemo(() => [...students].sort(byStudentNumber), [students]);
    const score = (id: string): EntryChange | undefined => changes[id] || saved[id];
    const isMissing = ({id}: Student) => isUnrecorded(score(id));
    const missing = sorted.filter(isMissing);
    const visible = missingOnly ? missing : sorted;
    const paste = copied && selected && copied.assessmentId !== selected.id
        ? planPaste(visible, copied.entries, saved, changes) : null;
    const replacements = missingOnly ? [] : paste?.replace ?? [];
    const pendingPaste = paste ? [...paste.insert, ...(overwrite ? replacements : [])] : [];
    const pasteHint = !paste ? '붙여넣을 영역과 평가 요소를 선택하세요.'
        : missingOnly ? '미입력 학생에게 붙여넣을 결과가 없습니다.'
        : dirty ? '결과를 확인한 뒤 저장해 주세요.' : '복사한 평가와 결과가 같습니다.';
    const highlightedId = visible.find(s => s.id === activeStudent)?.id ?? visible[0]?.id;
    const sections = useMemo(() => groupEntryStudents(sorted), [sorted]);
    // 미입력 학생이 한쪽에만 남아도 기존 열을 유지한다.
    const paired = twoColumns && sections[0].members.length > 0 && sections[1].members.length > 0;
    const groups = sections.map(({ title, members }) => ({
        title, members: missingOnly ? members.filter(isMissing) : members,
    })).filter(({ members }, index) => members.length || (paired && index < 2));
    const rowOrder = groups.flatMap(group => group.members);

    useEffect(() => {
        setOverwrite(false);
    }, [selected?.id, copied, changes, missingOnly]);

    useEffect(() => {
        const query = window.matchMedia('(min-width:1600px)');
        const sync = () => setWide(query.matches);
        query.addEventListener('change', sync);
        return () => query.removeEventListener('change', sync);
    }, []);
    useEffect(() => {
        if (!roster.current) return;
        const observer = new ResizeObserver(([{contentRect}]) => {
            setTwoColumns(contentRect.width >= 940 && contentRect.width > contentRect.height * .85);
        });
        observer.observe(roster.current);
        return () => observer.disconnect();
    }, [selected?.id]);
    useEffect(() => {
        if (!open) return;
        const close = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { setCriteria(false); criteriaToggle.current?.focus(); }
        };
        document.addEventListener('keydown', close);
        return () => document.removeEventListener('keydown', close);
    }, [open]);

    const leave = async (action: () => void) => {
        if (saving || (dirty && !await showConfirm('저장하지 않은 변경 ' + dirty + '건을 취소하시겠습니까?'))) return;
        setChanges({});
        setActiveStudent('');
        setMissingOnly(false);
        roster.current?.scrollTo(0, 0);
        action();
    };
    const selectDomain = (value?: string) => {
        setDomain(value);
        setAssessmentId(undefined);
    };
    const save = async () => {
        if (!selected || !dirty || saving) return;
        const invalid = sorted.find(s => changes[s.id]?.exceptionReason === '');
        if (invalid) {
            await showAlert(invalid.name.hangul + ' 학생의 평가 미실시 사유를 선택해 주세요.');
            roster.current?.querySelector<HTMLButtonElement>('[role=combobox][aria-invalid=true]')?.focus();
            return;
        }
        setSaving(true);
        try {
            await onSave(selected.id, Object.entries(changes).map(([studentId, value]) =>
                ({studentId, level: value.level, exceptionReason: value.exceptionReason || undefined})
            ));
            setChanges({});
            return true;
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };
    const update = (id: string, value: EntryChange) => {
        setActiveStudent(id);
        setChanges(prev => applyScores(saved, prev, [[id, value]]));
    };
    const batch = (level: EvaluationLevel) => {
        setChanges(prev => applyScores(saved, prev, visible.map(({id}) => [id, {level}])));
    };
    const copyEvaluation = async () => {
        if (!selected || saving) return;
        if (dirty) {
            const confirmed = await showConfirm(
                '다른 평가로 이동하기 전에 현재 평가의 변경 ' + dirty + '건을 저장하고 복사할까요?',
                '평가 복사', '저장 후 복사'
            );
            if (!confirmed || !await save()) return;
        }
        setCopied({
            assessmentId: selected.id,
            source: [semester + '학기', currentSubject, currentDomain,
                selected.evaluationElement || selected.achievementStandard || '평가 요소 없음'].join(' · '),
            entries: copyScores(sorted, score),
        });
    };
    const pasteEvaluation = () => {
        if (saving || !pendingPaste.length) return;
        setChanges(prev => applyScores(saved, prev, pendingPaste));
        setMissingOnly(false);
        setActiveStudent(pendingPaste[0][0]);
        roster.current?.scrollTo(0, 0);
        showToast(pendingPaste.length + '명의 평가를 붙여넣었습니다. 확인 후 저장해 주세요.');
    };
    const focusGrade = (student: Student, column: number, offset: number) => {
        const cells = roster.current?.querySelectorAll<HTMLButtonElement>('button[data-grade="' + column + '"]');
        const target = cells?.[rowOrder.indexOf(student) + offset];
        target?.focus();
        return !!target;
    };
    const advanceAfterInput = (student: Student, column: number) => {
        if (missingOnly && !focusGrade(student, column, 1)) focusGrade(student, column, -1);
    };
    const row = (student: Student) => {
        const {id, number, name} = student;
        const current = score(id);
        const except = current?.level === 'none' && current.exceptionReason !== undefined;
        const title = number + '번 ' + name.hangul;
        return <div role="group" aria-label={title} key={id}
            className={'ev-line' + (highlightedId === id ? ' ev-active' : '')}
            onFocus={() => setActiveStudent(id)}>
            <StudentNumber student={student}/>
            <strong title={title}><span>{name.hangul}</span>{isMissing(student) && <small>미입력</small>}</strong>
            {grades.map(([level, label], i) => {
                const checked = level === 'none' ? except : current?.level === level;
                return <button key={level} disabled={saving} aria-label={title + ' ' + label}
                    aria-pressed={checked} title={checked ? label + ' 취소' : label} data-grade={i}
                    onKeyDown={e => {
                        const direction: Record<string, [number,number]> = {ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
                        if (!direction[e.key]) return;
                        e.preventDefault();
                        const [dy, dx] = direction[e.key];
                        focusGrade(student, i + dx, dy);
                    }}
                    onClick={() => {
                        update(id, checked ? {level:'none'} : level === 'none' ? {level, exceptionReason:''} : {level});
                        if (level !== 'none') advanceAfterInput(student, i);
                    }}>
                    <span>{checked && <EvalIcon name="check"/>}</span>
                </button>;
            })}
            {except && <OptionSelect required disabled={saving} label={title + ' 미실시 사유'} value={current.exceptionReason || ''}
                onChange={value => {
                    const reason = value as EvaluationExceptionReason | '';
                    update(id, {level:'none', exceptionReason:reason});
                    if (reason) advanceAfterInput(student, grades.length - 1);
                }}
                options={[{ value: '', text: '미실시 사유 선택' },
                    ...Object.entries(EVALUATION_EXCEPTION_LABELS).map(([value, text]) => ({value, text}))]} />}
        </div>;
    };

    return <>
        <EvaluationBar active="entry" navigate={tab => { if (tab !== 'entry') void leave(() => navigate(tab)); }}>
            {dirty > 0 && <>
                <span className="ev-dirty" role="status">저장 전 {dirty}건</span>
                <button className="work-button" disabled={saving} onClick={() => leave(() => {})}>취소</button>
            </>}
            <button className="work-button work-primary" disabled={!dirty || saving} onClick={save}>
                <EvalIcon name="save"/>{saving ? '저장 중' : '저장하기'}
            </button>
        </EvaluationBar>
        <section className="ev-entry">
            <div className="ev-filters">
                <OptionSelect label="학기" className="ev-select" menuClassName="ev-options ev-short-options"
                    value={semester} disabled={saving} onChange={value => void leave(() => { setSemester(value); selectDomain(); })}
                    options={[{ value: '1', text: '1학기' }, { value: '2', text: '2학기' }]} />
                {selected && <>
                    <SubjectSelect label="과목" className="ev-subject" value={currentSubject}
                        options={subjects} disabled={saving} onChange={value => void leave(() => { setSubject(value); selectDomain(); })} />
                    <OptionSelect label="영역" className="ev-select" menuClassName="ev-options"
                        value={currentDomain} disabled={saving} onChange={value => void leave(() => selectDomain(value))}
                        options={domains.map(value => ({ value, text: value }))} />
                    <OptionSelect label="평가 요소" className="ev-select ev-topic" menuClassName="ev-options ev-topics"
                        value={selected.id} disabled={saving} onChange={value => void leave(() => setAssessmentId(value))}
                        options={topics.map(a => ({
                            value: a.id,
                            text: a.evaluationElement || a.achievementStandard || '평가 요소 없음',
                            detail: [a.timing, a.evaluationElement && a.achievementStandard].filter(Boolean).join(' · '),
                        }))} />
                    <button className="work-button ev-toggle" ref={criteriaToggle} aria-expanded={open}
                        aria-controls="ev-criteria" onClick={() => setCriteria(!open)}>
                        <EvalIcon name="book"/>평가 기준 {open ? '접기' : '보기'}
                    </button>
                </>}
            </div>
            {!selected ? <div className="ev-empty">
                <p>{semester}학기에 입력할 평가가 없습니다.</p>
                <button className="work-button" onClick={() => navigate('setup')}>평가 계획 설정</button>
            </div> : <div className="ev-layout">
                <div className="ev-book">
                    <div className="ev-status">
                        <div className="ev-count" aria-live="polite">입력 현황 <b>{sorted.length - missing.length}</b><span>/ {sorted.length}명</span></div>
                        <progress value={sorted.length - missing.length} max={sorted.length || 1} aria-label="평가 입력 현황"/>
                        <label><input type="checkbox" checked={missingOnly} onChange={e => {
                            setMissingOnly(e.currentTarget.checked);
                            roster.current?.scrollTo(0, 0);
                        }}/>미입력 {missing.length}명만 보기</label>
                        <div className="ev-entry-actions">
                            <button className="work-button" aria-expanded={!!copied}
                                disabled={saving || (!copied && sorted.length === missing.length)}
                                onClick={() => copied ? setCopied(null) : void copyEvaluation()}>
                                <EvalIcon name={copied ? 'close' : 'copy'}/>{copied ? '복사 종료' : '평가 복사'}
                            </button>
                            <OptionSelect label={missingOnly ? '미입력 일괄 입력' : '일괄 입력'}
                                className="ev-select" menuClassName="ev-options ev-short-options"
                                value="" disabled={saving || !visible.length} onChange={value => batch(value as EvaluationLevel)}
                                options={[
                                    ...grades.slice(0, 3).map(([value, label]) => ({ value, text: `${visible.length}명 ${label}` })),
                                    ...(missingOnly ? [] : [{ value: 'none', text: '전체 초기화' }]),
                                ]} />
                        </div>
                    </div>
                    {copied && <div className="ev-paste" role="group" aria-label="평가 붙여넣기">
                        <div className="ev-paste-source" role="status">
                            <strong>복사한 평가 {copied.entries.size}명</strong>
                            <span title={copied.source}>{copied.source}</span>
                        </div>
                        {!pendingPaste.length && !replacements.length ? <p>{pasteHint}</p> :
                            <div className="ev-entry-actions">
                                {replacements.length > 0 && <label>
                                    <input type="checkbox" checked={overwrite} disabled={saving}
                                        onChange={e => setOverwrite(e.currentTarget.checked)}/>
                                    기존 평가 {replacements.length}명 덮어쓰기
                                </label>}
                                <button className="work-button work-primary" onClick={pasteEvaluation}
                                    disabled={saving || !pendingPaste.length}>
                                    {pendingPaste.length > 0 && pendingPaste.length + '명 '}붙여넣기
                                </button>
                            </div>}
                    </div>}
                    <div className={'ev-roster' + (paired ? ' ev-paired' : '')} ref={roster}>
                        {visible.length ? groups.map(({ title, members }) => <section className="ev-sheet" key={title} aria-label={title}>
                            <div className="ev-line ev-keys">
                                <h3 data-gender={title}>{title} {members.length}명</h3>
                                {grades.map(([level, label]) => <span key={level}>{label}</span>)}
                            </div>
                            {members.map(row)}
                        </section>) : <div className="ev-empty">
                            {sorted.length ? <>모든 학생의 평가를 입력했습니다.
                                <button className="work-button" onClick={() => setMissingOnly(false)}>전체 명단 보기</button>
                            </> : '등록된 학생이 없습니다.'}
                        </div>}
                    </div>
                </div>
                {open && <aside className="ev-criteria" id="ev-criteria" aria-label="평가 기준">
                    <header><h2>평가 기준</h2>
                        <button aria-label="평가 기준 닫기" onClick={() => { setCriteria(false); criteriaToggle.current?.focus(); }}>
                            <EvalIcon name="close"/>
                        </button>
                    </header>
                    <div className="ev-detail">
                        <h3>{selected.evaluationElement}</h3>
                        {selected.timing && <small>평가 시기　{selected.timing}</small>}
                        {selected.achievementStandard && <p>{selected.achievementStandard}</p>}
                    </div>
                    {grades.map(([level, label]) => <div className="ev-detail" key={level}>
                        <h4>{label}<span>{sorted.filter(s => score(s.id)?.level === level && !isMissing(s)).length}명</span></h4>
                        {level !== 'none' && <p>{selected.criteria?.[level] || '등록된 기준이 없습니다.'}</p>}
                    </div>)}
                </aside>}
            </div>}
        </section>
    </>;
};

type EvaluationData = {
    students: Student[];
    assessments: Assessment[];
    evaluations: Record<string, Record<string, EvaluationRecord>>;
};

const SemesterSwitch = ({ value, onChange, disabled }: {
    value: string; onChange: (semester: string) => void; disabled?: boolean;
}) => (
    <div className="ev-semester" role="group" aria-label="학기">
        {['1','2'].map(semester =>
            <button key={semester} disabled={disabled} aria-pressed={semester === value}
                onClick={() => onChange(semester)}>{semester}학기</button>
        )}
    </div>
);

const inlineRosterQuery = '(max-width: 1150px), (max-height: 530px)';

const MissingEvaluationView = ({ students, assessments, evaluations, onNavigateToEntry }:
    EvaluationData & { onNavigateToEntry: (id: string) => void }
) => {
    const [semester, setSemester] = useState(getCurrentSemester);
    const [subject, setSubject] = useState('');
    const subjectSettings = React.useContext(SubjectSettingsContext);
    const [selectedId, setSelectedId] = useState<string | null>('');
    const [onlyMissing, setOnlyMissing] = useState(false);
    const [inline, setInline] = useState(() => window.matchMedia(inlineRosterQuery).matches);

    useEffect(() => {
        const media = window.matchMedia(inlineRosterQuery);
        const update = () => setInline(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    const rows = useMemo(() => {
        const roster = [...students].sort(byStudentNumber);
        return assessments.filter(a => a.semester === semester && !a.isExcluded).sort(sortAssessments)
            .map(assessment => {
                const records = evaluations[assessment.id] || {};
                const missing = roster.filter(student => isUnrecorded(records[student.id]));
                const exceptions = roster.flatMap(student => {
                    const record = records[student.id];
                    return record?.level === 'none' && record.exceptionReason
                        ? [{student, reason: record.exceptionReason}] : [];
                });
                return { assessment, missing, exceptions };
            });
    }, [students, assessments, semester, evaluations]);

    const subjects = [...new Set(rows.map(row => row.assessment.subject))];
    const current = subjects.includes(subject) ? subject : '';
    const filtered = rows.filter(row => !current || row.assessment.subject === current);
    const pending = filtered.filter(row => row.missing.length);
    const shown = onlyMissing ? pending : filtered;
    const active = inline && selectedId === null ? undefined : shown.find(row => row.assessment.id === selectedId) ||
        pending.find(row => row.missing.length < students.length) || shown[0];

    const roster = active && (
        <section className="review-detail" key={active.assessment.id} aria-label="선택한 평가의 학생 명단">
            <header>
                <p><strong className="subject-label" style={subjectStyle(active.assessment.subject, subjectSettings)}>
                    {active.assessment.subject}
                </strong>{active.assessment.domain && <span>{active.assessment.domain}</span>}</p>
                <h2>{active.assessment.evaluationElement || active.assessment.achievementStandard}</h2>
            </header>
            <div className="review-names">
                <h3>미입력 학생 <b>{active.missing.length}명</b></h3>
                {active.missing.length ? (
                    <ol>{active.missing.map(s =>
                        <li key={s.id}><StudentNumber student={s}/>{s.name.hangul}</li>
                    )}</ol>
                ) : <p>{students.length ? '모든 학생의 평가를 입력했습니다.' : '등록된 학생이 없습니다.'}</p>}
                {active.exceptions.length > 0 && <>
                    <h3>미실시 사유 기록 <b>{active.exceptions.length}명</b></h3>
                    {active.exceptions.map(({student, reason}) => (
                        <p key={student.id}><strong><StudentNumber student={student} withUnit/> {student.name.hangul}</strong> · {EVALUATION_EXCEPTION_LABELS[reason]}</p>
                    ))}
                </>}
            </div>
            <footer>
                <button className="work-primary" onClick={() => onNavigateToEntry(active.assessment.id)}>
                    {active.missing.length ? '미입력 ' + active.missing.length + '명 평가하기' : '평가 입력 확인'}
                </button>
            </footer>
        </section>
    );

    if (!students.length) return <section className="ev-review">
        <div className="ev-empty">등록된 학생이 없습니다.</div>
    </section>;

    return <section className="ev-review">
        <div className="review-toolbar">
            <SemesterSwitch value={semester} onChange={v => { setSemester(v); setSubject(''); setSelectedId(''); }} />
            <SubjectSelect className="review-subject" label="과목" value={current} options={subjects} placeholder="전체 과목"
                onChange={v => { setSubject(v); setSelectedId(''); }} />
            <div className="review-summary" aria-live="polite">
                미입력 평가 <strong>{pending.length}건</strong><span>완료 {filtered.length - pending.length}건</span>
            </div>
            <label className="review-check">
                <input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} />미입력만 보기
            </label>
        </div>
        {!shown.length ? <div className="ev-empty">
            {filtered.length ? '모든 평가를 입력했습니다.' : semester + '학기에 등록된 평가가 없습니다.'}
        </div> : <div className="review-layout" data-inline={inline}>
            <div className="review-list" key={semester + current + onlyMissing}>
                <div className="review-row review-head" aria-hidden="true">
                    <span>과목</span><span>평가 요소</span><span>시기</span><span>입력 현황</span>
                    <span className="review-preview">미입력 학생</span><span>미입력</span>
                </div>
                {shown.map(row => {
                    const {assessment: a, missing, exceptions} = row;
                    const selected = row === active;
                    const done = students.length - missing.length;
                    return <React.Fragment key={a.id}>
                        <button className="review-row" style={subjectStyle(a.subject, subjectSettings)}
                            aria-pressed={inline ? undefined : selected}
                            aria-expanded={inline ? selected : undefined}
                            onClick={event => {
                                const button = event.currentTarget;
                                setSelectedId(inline && selected ? null : a.id);
                                if (inline && !selected) requestAnimationFrame(() => {
                                    button.nextElementSibling?.scrollIntoView({block:'nearest'});
                                    button.scrollIntoView({block:'nearest'});
                                });
                            }}>
                            <strong className="subject-label">{a.subject}</strong>
                            <span className="review-topic">{a.evaluationElement || a.achievementStandard}
                                {exceptions.length > 0 && <small>미실시 사유 {exceptions.length}건</small>}
                            </span>
                            <span className="review-time">{a.timing || '미정'}</span>
                            <span className="review-progress">
                                <progress value={done} max={students.length || 1} aria-label="입력 인원"/>
                                {done} / {students.length}
                            </span>
                            <span className="review-preview">
                                {missing.length === 0 ? '—' : missing.length === students.length ? '전원' :
                                    missing.slice(0, 3).map(s => s.name.hangul).join(', ') +
                                    (missing.length > 3 ? ' 외 ' + (missing.length - 3) + '명' : '')}
                            </span>
                            <span className="review-number">
                                {missing.length ? <b>{missing.length}명</b> : '완료'}
                                <EvalIcon name="down" />
                            </span>
                        </button>
                        {inline && selected && <div className="review-inline">{roster}</div>}
                    </React.Fragment>;
                })}
            </div>
            {!inline && <div className="review-side">{roster}</div>}
        </div>}
    </section>;
};

const SubjectCommentManager = ({ students, assessments, evaluations, settings, navigate }:
    EvaluationData & { settings: AppSettings; navigate: (tab: Tab) => void }
) => {
    const { showAlert, showConfirm, showToast } = useModal();
    const [studio, setStudio] = useState<StudioMode | null>(null);
    const studioGuard = useRef({ dirty: false, busy: false });
    const [semester, setSemester] = useState(getCurrentSemester);
    const [chosenSubject, setSubject] = useState('');
    const [comments, setComments] = useState<Record<string, string>>({});
    const [loadState, setLoadState] = useState<'loading' | 'error' | 'ready'>('loading');
    const [retry, setRetry] = useState(0);
    const [draft, setDraft] = useState<{ id: string; text: string; observation: ObservationDraft } | null>(null);
    const [pending, setPending] = useState<'save' | 'delete' | 'copy' | null>(null);
    const [copySubjects, setCopySubjects] = useState(false);
    const [review, setReview] = useState<{mode: 'polish' | 'observation'; scope: string} | null>(null);
    const [manualSubject, setManualSubject] = useState('');
    const copyDialog = useRef<HTMLDialogElement>(null);
    const copyField = useRef<HTMLTextAreaElement>(null);
    const [onlyBlank, setOnlyBlank] = useState(false);
    const semesterSubjects = useMemo(() => [...new Set(assessments
        .filter(a => a.semester === semester && !a.isExcluded)
        .map(a => a.subject))].sort(sortSubjects), [assessments, semester]);
    // A combined comment belongs to its destination semester even if the only
    // assessment for the subject was given in the other semester.
    const combinedSubjects = useMemo(() => [...new Set(assessments
        .filter(a => !a.isExcluded && !semesterSubjects.includes(a.subject))
        .map(a => a.subject))].sort(sortSubjects), [assessments, semesterSubjects]);
    const subjects = [...semesterSubjects, ...combinedSubjects];
    const subject = subjects.includes(chosenSubject) ? chosenSubject : subjects[0] || '';
    const busy = !!pending;
    const scope = {uid: auth.currentUser?.uid || '', subject, semester, schoolYear: settings.schoolYear || ''};
    const ready = !!subject && loadState === 'ready';
    const sorted = useMemo(() => [...students].sort(byStudentNumber), [students]);
    const studentIds = useMemo(() => new Set(students.map(s => s.id)), [students]);
    const blank = sorted.filter(s => !comments[s.id]?.trim());
    const canReview = ready && !!scope.uid && !onlyBlank && blank.length < sorted.length;
    const scopeKey = JSON.stringify(scope);
    const reviewMode = canReview && review?.scope === scopeKey ? review.mode : null;
    const closeReview = (refresh: boolean) => {
        setReview(null);
        if (refresh) setRetry(n => n + 1);
    };
    const applyReviewedComments = (saved: Record<string, string>) => {
        setComments(prev => ({...prev, ...saved}));
        showToast(Object.keys(saved).length + (reviewMode === 'observation' ? '명의 관찰 평어' : '명의 평어') + '를 저장했습니다.');
    };
    const visible = onlyBlank ? blank : sorted;
    const half = Math.ceil(visible.length / 2);
    const dirty = draft && (draft.text !== (comments[draft.id] || '') || !!draft.observation.text.trim());
    const draftText = draft?.observation.enabled ? draft.observation.text.trim() : draft?.text ?? '';
    const subjectItems = useMemo(() => assessments.filter(a => a.subject === subject &&
        !a.isExcluded && (a.semester === semester || !semesterSubjects.includes(subject))).sort(sortAssessments),
        [assessments, semester, semesterSubjects, subject]);
    const reviewRows = useMemo(() => canReview
        ? observationReviewRows(sorted, comments, subjectItems, evaluations) : [],
        [canReview, sorted, comments, subjectItems, evaluations]);

    const openSubject = (next: string, mode: StudioMode | null) => {
        if (next !== subject) {
            // A subject offered only in the other semester can appear in the combined library.
            if (studio === 'library' && !semesterSubjects.includes(next)) setSemester(semester === '1' ? '2' : '1');
            setLoadState('loading');
            setSubject(next);
        }
        setStudio(mode);
    };

    const leave = async (action: () => void) => {
        if (busy || studioGuard.current.busy) return;
        if ((dirty || studioGuard.current.dirty) && !await showConfirm('저장하지 않은 수정 내용을 버리고 이동할까요?')) return;
        setDraft(null);
        action();
    };

    useEffect(() => {
        let cancelled = false;
        setDraft(null);
        setReview(null);
        setComments({});
        setLoadState('loading');
        if (!subject) return;
        const fetchComments = async () => {
            const user = auth.currentUser;
            if (!user) return setLoadState('error');
            try {
                const loaded = await loadSubjectComments({uid: user.uid, semester, subject, schoolYear: settings.schoolYear || ''}, studentIds);
                if (cancelled) return;
                setComments(loaded);
                setLoadState('ready');
            } catch (error) {
                console.error(error);
                if (!cancelled) setLoadState('error');
            }
        };
        void fetchComments();
        return () => { cancelled = true; };
    }, [scope.uid, settings.schoolYear, semester, subject, studentIds, retry]);

    const handleSave = async (student: Student) => {
        if (busy || !draft || draft.id !== student.id) return;
        const expected = comments[student.id] || '';
        if (draft.observation.enabled && !draftText) return;
        const deleting = expected && !draftText.trim();
        const replacing = draft.observation.enabled && expected && expected !== draftText;
        const otherDraft = draft.observation.enabled
            ? draft.text !== expected && draft.text.trim() !== draftText
            : draft.observation.text.trim() && draft.observation.text.trim() !== draftText.trim();
        if (deleting || replacing || otherDraft) {
            const message = deleting ? '작성된 평어를 지울까요?' : replacing
                ? '기존 평어를 지금 작성한 관찰 평어로 바꿀까요?' : '화면에 보이는 평어를 저장할까요?';
            const warning = otherDraft ? '\n다른 형식에서 편집한 내용은 사라집니다.' : '';
            if (!await showConfirm(message + warning, deleting ? '평어 삭제' : draft.observation.enabled
                ? '관찰 평어 저장' : '평어 저장', deleting ? '삭제' : '저장')) return;
        }
        setPending('save');
        try {
            const saved = await saveComments(scope, [{ student, comment: draftText }], { expected });
            if (!saved.length) {
                await showAlert('다른 기기에서 작성했거나 다른 학년도의 평어가 있어 저장하지 않았습니다. 수정 내용을 복사해 두고 다시 열어 주세요.');
                return;
            }
            setComments(prev => ({ ...prev, [student.id]: draftText }));
            setDraft(null);
            showToast(student.name.hangul + ' 학생의 세특을 저장했습니다.');
        } catch {
            await showAlert('세특을 저장하지 못했습니다. 작성 내용을 확인하고 다시 시도해 주세요.');
        } finally {
            setPending(null);
        }
    };
    const handleDeleteAllComments = async () => {
        const user = auth.currentUser;
        if (!user || !subject) return;
        if (busy || draft || onlyBlank) return;
        setPending('delete');
        try {
            const snapshot = await firestore.collection('users').doc(user.uid).collection('subjectComments')
                .where('semester', '==', semester)
                .where('subject', '==', subject)
                .where('schoolYear', '==', settings.schoolYear)
                .get();
            const targets = snapshot.docs.filter(doc => studentIds.has(doc.data().studentId));
            if (!targets.length) {
                await showAlert("삭제할 데이터가 없습니다.");
                return;
            }
            const className = settings.grade && settings.class ? settings.grade + '학년 ' + settings.class + '반' : '현재 학급';
            const confirmMsg = `${settings.schoolYear}학년도 ${semester}학기 ${className}의 ${subject} 세특 ${targets.length}건을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`;
            if (!(await showConfirm(confirmMsg, '세특 전체 삭제', '삭제'))) return;
            const batch = firestore.batch();
            targets.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
            setRetry(n => n + 1);
            await showAlert("삭제되었습니다.");
        } catch (error) {
            console.error("Error deleting all comments:", error);
            await showAlert("삭제 중 오류가 발생했습니다.");
        } finally {
            setPending(null);
        }
    };

    const copy = async (text: string, course?: string) => {
        if (busy) return false;
        setPending('copy');
        try {
            await navigator.clipboard.writeText(text);
            if (!course) showToast('세특을 복사했습니다.');
            return true;
        } catch {
            if (!copyField.current || !copyDialog.current) return false;
            setManualSubject(course || subject);
            copyField.current.value = text;
            copyDialog.current.showModal();
            copyField.current.select();
            return false;
        } finally { setPending(null); }
    };

    const renderStudent = (student: Student) => {
        const {id, number, name} = student;
        const text = comments[id] || '';
        const filled = !!text.trim();
        const title = number + '번 ' + name.hangul;
        const edit = () => leave(() => {
            const suggested = suggestObservation(observationEvidence(subjectItems, evaluations, id));
            setDraft({ id, text, observation: { enabled: suggested && (!filled || /수\s*있음/.test(text)), text: '' } });
        });
        return <article key={id} className="comment-row" aria-label={title}>
            <h3><StudentNumber student={student}/>{name.hangul}</h3>
            {draft?.id === id ? <div className="comment-editor">
                <CommentFormat title={title} busy={busy} regular="직접 작성" active={draft.observation.enabled}
                    onChange={enabled => setDraft({...draft, observation: {...draft.observation, enabled}})} />
                {draft.observation.enabled ? <>
                    {filled && <details className="ob-source ob-note" open>
                        <summary>기존 평어</summary><p>{text}</p>
                    </details>}
                    <ObservationComment title={title} evidence={observationEvidence(subjectItems, evaluations, id)}
                        busy={busy} text={draft.observation.text}
                        onChange={value => setDraft({...draft, observation: {enabled: true, text: value}})} />
                </> : <textarea autoFocus rows={4} aria-label={title + ' 세특'} value={draft.text} readOnly={busy}
                    placeholder="학생의 성취 수준과 수업 중 관찰한 특징을 적어 주세요."
                    onChange={e => setDraft({ ...draft, text: e.currentTarget.value })}
                    onKeyDown={e => {
                        if (e.nativeEvent.isComposing || busy) return;
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void handleSave(student);
                        }
                        if (e.key === 'Escape') setDraft(null);
                    }} />}
                <div className="comment-actions">
                    <span>{draftText.length}자</span>
                    <button className="work-button" disabled={busy} onClick={() => setDraft(null)}>취소</button>
                    <button className="work-primary" disabled={busy || (draft.observation.enabled && !draftText)}
                        title={draft.observation.enabled ? undefined : '⌘ 또는 Ctrl + Enter'} onClick={() => handleSave(student)}>
                        {pending === 'save' ? '저장 중…' : '저장'}
                    </button>
                </div>
            </div> : <>
                {filled ? <button className="comment-text" onClick={() => copy(text)} title="클릭하여 복사">{text}</button>
                    : <span className="comment-blank">미작성</span>}
                <div className="comment-actions">
                    {filled && <button className="comment-copy" onClick={() => copy(text)}>복사</button>}
                    <button className="work-button" disabled={busy} onClick={edit}>{filled ? '수정' : '작성'}</button>
                </div>
            </>}
        </article>;
    };

    return <>
        <EvaluationBar active="seteuk" navigate={tab => {
            if (tab !== 'seteuk') void leave(() => navigate(tab));
        }}/>
        <section className="ev-review">
            {studio && (studio === 'library' || ready) ? <CommentStudio key={JSON.stringify(scope)} mode={studio} scope={scope} settings={settings}
                assessments={assessments.filter(a => !a.isExcluded).sort((a, b) =>
                    sortSubjects(a.subject, b.subject) || sortAssessments(a, b))}
                evaluations={evaluations} students={sorted} written={new Set(sorted.filter(s => comments[s.id]?.trim()).map(s => s.id))}
                guard={studioGuard} onBack={next => leave(() => { openSubject(next, null); setRetry(n => n + 1); })}
                onMode={openSubject}
                onSaved={next => { openSubject(next, null); setOnlyBlank(false); setRetry(n => n + 1); }} /> : <>
            <div className="review-toolbar">
                <SemesterSwitch value={semester} disabled={busy}
                    onChange={v => { if (v !== semester) void leave(() => setSemester(v)); }} />
                <OptionSelect className="review-subject" label="과목" subjectColors
                    options={subjects.map(value => ({value, text: value,
                        group: combinedSubjects.includes(value) ? '1·2학기 통합 평가' : undefined}))}
                    disabled={busy} value={subject} onChange={v => void leave(() => setSubject(v))} />
                {canReview && <button className="work-button ob-review-open" disabled={busy || !!draft}
                    aria-haspopup="dialog" onClick={() => setReview({mode: 'observation', scope: scopeKey})}>
                    관찰 중심 재조합 <span>{reviewRows.length}명</span>
                </button>}
                {ready && <>
                    <div className="review-summary" aria-live="polite">
                        작성 <strong>{students.length - blank.length} / {students.length}명</strong>
                    </div>
                    <label className="review-check">
                        <input type="checkbox" checked={onlyBlank} disabled={busy} onChange={e => {
                            const checked = e.currentTarget.checked;
                            void leave(() => setOnlyBlank(checked));
                        }}/>미작성만 보기
                    </label>
                </>}
            </div>
            {!subject ? <div className="ev-empty">{semester}학기에 등록된 평가가 없습니다.</div>
                : loadState === 'error' ? <div className="ev-empty">
                    세특을 불러오지 못했습니다.
                    <button className="work-button" onClick={() => setRetry(n => n + 1)}>다시 시도</button>
                </div> : !ready ? <div className="ev-empty" role="status">세특을 불러오는 중입니다.</div>
                : <div className="comment-book">
                    <header data-polish={canReview}>
                        <h2>{subject} 성취수준 및 특기사항</h2>
                        {!onlyBlank && <button className="comment-delete" disabled={busy || !!draft || !Object.keys(comments).length}
                            onClick={handleDeleteAllComments}>전체 삭제</button>}
                        {canReview && <button className="work-button" disabled={busy || !!draft}
                            aria-haspopup="dialog" onClick={() => setReview({mode: 'polish', scope: scopeKey})}>어미 다듬기</button>}
                        <button className="work-button neis-copy" disabled={busy || !!draft || !students.length}
                            aria-haspopup="dialog" onClick={() => setCopySubjects(true)}>
                            <EvalIcon name="copy" />나이스용 복사
                        </button>
                        <button className="work-button" disabled={busy || !!draft}
                            onClick={() => setStudio('library')}>평어 자료실</button>
                        <button className="work-primary" disabled={busy || !!draft || !sorted.length}
                            onClick={() => setStudio('compose')}>자동 조합</button>
                    </header>
                    {!visible.length ? <div className="ev-empty">
                        {students.length ? '모든 학생의 세특을 작성했습니다.' : '등록된 학생이 없습니다.'}
                    </div> : <div className="comment-list" key={semester + subject + onlyBlank}>
                        <div>{visible.slice(0, half).map(renderStudent)}</div>
                        {visible.length > half && <div>{visible.slice(half).map(renderStudent)}</div>}
                    </div>}
                </div>}
            {reviewMode === 'observation' && <ObservationReviewDialog scope={scope}
                candidates={reviewRows} combined={combinedSubjects.includes(subject)}
                onSaved={applyReviewedComments} onClose={closeReview} />}
            {reviewMode === 'polish' && <CommentPolishDialog scope={scope} students={sorted} comments={comments}
                onSaved={applyReviewedComments} onClose={closeReview} />}
            {copySubjects && <CommentCopyDialog key={JSON.stringify([scope.uid, scope.schoolYear, semester])}
                scope={scope} subjects={subjects} students={students} studentIds={studentIds}
                busy={busy} onCopy={copy} onClose={() => setCopySubjects(false)} />}
            <dialog className="comment-clipboard" ref={copyDialog} aria-labelledby="comment-clipboard-title"
                onClose={() => { if (copyField.current) copyField.current.value = ''; }}>
                <h2 id="comment-clipboard-title">{semester}학기 {manualSubject} 평어 복사</h2>
                <p>브라우저에서 자동 복사를 허용하지 않았습니다. 선택된 내용을 직접 복사해 주세요.</p>
                <textarea ref={copyField} readOnly aria-label="복사할 평어" rows={8} />
                <div className="comment-actions">
                    <button className="work-button" onClick={() => {copyField.current?.focus(); copyField.current?.select();}}>전체 선택</button>
                    <button className="work-primary" onClick={() => copyDialog.current?.close()}>닫기</button>
                </div>
            </dialog>
            </>}
        </section>
    </>;
};

const EvaluationManager = ({ students, settings }: EvaluationManagerProps): React.ReactElement => {
  const { showAlert, showConfirm } = useModal();
  const [basicSchedule] = useBasicSchedule();
  const [activeTab, setActiveTab] = useState<Tab>('entry');
  const [entryTargetAssessmentId, setEntryTargetAssessmentId] = useState<string | undefined>(undefined);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, Record<string, EvaluationRecord>>>({});
  const [loading, setLoading] = useState(true);

  // Fetch data
  useEffect(() => {
    const fetchData = async () => {
      const user = auth.currentUser;
      if (!user) return;
      setLoading(true);
      try {
        const assessSnap = await firestore.collection('users').doc(user.uid).collection('assessments').get();
        const loadedAssessments = assessSnap.docs
            .map((doc: any) => ({ id: doc.id, ...doc.data() } as Assessment))
            .filter((a: any) => !a.schoolYear || a.schoolYear === settings.schoolYear);

        setAssessments(loadedAssessments);

        const evalSnap = await firestore.collection('users').doc(user.uid).collection('evaluations').get();
            
        const loadedEvaluations: Record<string, Record<string, EvaluationRecord>> = {};
        evalSnap.docs.forEach((doc: any) => {
            const data = doc.data() as EvaluationRecord;
            // @ts-ignore
            if (data.schoolYear && data.schoolYear !== settings.schoolYear) return;

            if (!loadedEvaluations[data.assessmentId]) {
                loadedEvaluations[data.assessmentId] = {};
            }
            loadedEvaluations[data.assessmentId][data.studentId] = data;
        });
        setEvaluations(loadedEvaluations);

      } catch (error) {
        console.error("Error fetching evaluation data:", error);
        await showAlert("데이터를 불러오는 중 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [settings.schoolYear]);

  // Handlers
  const handleAddAssessment = async (data: any) => {
      const user = auth.currentUser;
      if (!user) return;
      const docRef = await firestore.collection('users').doc(user.uid).collection('assessments').add(data);
      setAssessments(prev => [...prev, { ...data, id: docRef.id }]);
  };

  const handleUpdateAssessment = async (id: string, data: any) => {
      const user = auth.currentUser;
      if (!user) return;
      await firestore.collection('users').doc(user.uid).collection('assessments').doc(id).update(data);
      setAssessments(prev => prev.map(a => a.id === id ? { ...a, ...data } : a));
  };

  const handleDeleteAssessment = async (id: string) => {
      const user = auth.currentUser;
      if (!user) return;
      if (await showConfirm("이 평가 계획을 삭제하시겠습니까?\n입력된 학생들의 평가 결과도 함께 삭제됩니다.")) {
          await firestore.collection('users').doc(user.uid).collection('assessments').doc(id).delete();
          setAssessments(prev => prev.filter(a => a.id !== id));
          
          const evalSnap = await firestore.collection('users').doc(user.uid).collection('evaluations').where('assessmentId', '==', id).get();
          const batch = firestore.batch();
          evalSnap.docs.forEach((doc: any) => batch.delete(doc.ref));
          await batch.commit();

          setEvaluations(prev => {
              const next = { ...prev };
              delete next[id];
              return next;
          });
      }
  };

  const handleDeleteSemester = async (semester: string) => {
      const user = auth.currentUser;
      if (!user) return;
      if (await showConfirm(`${semester}학기 평가 계획을 모두 초기화하시겠습니까?`)) {
          const targetIds = assessments.filter(a => a.semester === semester).map(a => a.id);
          const batch = firestore.batch();
          
          targetIds.forEach(id => {
              const ref = firestore.collection('users').doc(user.uid).collection('assessments').doc(id);
              batch.delete(ref);
          });
          
          await batch.commit();
          setAssessments(prev => prev.filter(a => a.semester !== semester));
          await showAlert("초기화되었습니다.");
      }
  };

  const handleSaveEvaluations = async (assessmentId: string, updates: { studentId: string, level: EvaluationLevel, exceptionReason?: EvaluationExceptionReason }[]) => {
      const user = auth.currentUser;
      if (!user) throw new Error('로그인 정보가 없습니다.');

      const batch = firestore.batch();
      const newEvalsForAssessment = { ...(evaluations[assessmentId] || {}) };

      updates.forEach(({ studentId, level, exceptionReason }) => {
          const existing = newEvalsForAssessment[studentId];
          const docId = existing ? existing.id : `${assessmentId}_${studentId}`;
          
          if (level === 'none' && !exceptionReason) {
               // Delete/Clear if it exists
               if (existing) {
                    const ref = firestore.collection('users').doc(user.uid).collection('evaluations').doc(existing.id);
                    batch.delete(ref);
                    delete newEvalsForAssessment[studentId];
               }
          } else {
              const evalData: EvaluationRecord = {
                  id: docId,
                  assessmentId,
                  studentId,
                  level,
                  ...(exceptionReason ? { exceptionReason } : {}),
                  schoolYear: settings.schoolYear || '',
                  updatedAt: Date.now()
              };
              const ref = firestore.collection('users').doc(user.uid).collection('evaluations').doc(docId);
              batch.set(ref, evalData);
              newEvalsForAssessment[studentId] = evalData;
          }
      });
      
      try {
          await batch.commit();
          setEvaluations(prev => ({
              ...prev,
              [assessmentId]: newEvalsForAssessment
          }));
          await showAlert("저장되었습니다.");
      } catch (e) {
          console.error(e);
          await showAlert("저장 중 오류가 발생했습니다.");
          throw e;
      }
  };

  const navigate = (tab: Tab) => {
      setEntryTargetAssessmentId(undefined);
      setActiveTab(tab);
  };

  return (
    <SubjectSettingsContext.Provider value={basicSchedule.subjectSettings}>
    <div className="ev-manager">
        {(activeTab === 'missing' || activeTab === 'setup') && <EvaluationBar active={activeTab} navigate={navigate} />}
        <div className={activeTab === 'setup' ? 'ev-content ev-secondary' : 'ev-content'}>

             {loading ? (
                 <div className="absolute inset-0 flex items-center justify-center bg-base-100/50 backdrop-blur-sm z-10">
                    <svg className="animate-spin h-8 w-8 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                 </div>
            ) : null}
            
            {activeTab === 'setup' && (
                <AssessmentSetup 
                    assessments={assessments} 
                    onAdd={handleAddAssessment} 
                    onUpdate={handleUpdateAssessment} 
                    onDelete={handleDeleteAssessment} 
                    onDeleteSemester={handleDeleteSemester}
                    schoolYear={settings.schoolYear || ''}
                    settings={settings}
                />
            )}
            {activeTab === 'entry' && (
                <EvaluationEntry
                    key={JSON.stringify([settings.schoolYear, settings.grade, settings.class])}
                    students={students} 
                    assessments={assessments} 
                    evaluations={evaluations}
                    onSave={handleSaveEvaluations}
                    navigateToAssessmentId={entryTargetAssessmentId}
                    navigate={navigate}
                />
            )}
            {activeTab === 'missing' && (
                <MissingEvaluationView 
                    students={students} 
                    assessments={assessments} 
                    evaluations={evaluations}
                    onNavigateToEntry={(id) => {
                        setEntryTargetAssessmentId(id);
                        setActiveTab('entry');
                    }}
                />
            )}
            {activeTab === 'seteuk' && (
                <SubjectCommentManager navigate={navigate}
                    students={students} 
                    assessments={assessments} 
                    evaluations={evaluations} 
                    settings={settings}
                />
            )}
        </div>
    </div>
    </SubjectSettingsContext.Provider>
  );
};

export default EvaluationManager;
