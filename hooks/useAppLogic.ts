import React, { useState, useRef, useEffect } from 'react';
import firebase, { auth, firestore } from '../firebase';
import { Student, BehaviorRecord } from '../types';
import { extractStudentInfoFromFile } from '../services/geminiService';
import { useModal } from '../context/ModalContext';
import { AppSettings, SchoolYearEntry } from '../App';
import { DEFAULT_GEMINI_MODEL, normalizeGeminiModel } from '../constants/geminiModels';
import { deleteGeminiApiKey, getGeminiKeyStatus, saveGeminiApiKey } from '../services/secureGeminiApi';

export type View = 'dashboard' | 'form' | 'notice';

/** 설정에서 현재 활성 학년도·학반 정보 반환 (entries 우선, 없으면 legacy schoolYear/grade/class) */
function getActiveYearFromSettings(s: AppSettings): { schoolYear: string; grade: string; class: string } | null {
  const entries = s.schoolYearEntries;
  if (entries?.length) {
    const active = entries.find(e => e.active && e.schoolYear && e.grade && e.class);
    if (active) return { schoolYear: active.schoolYear, grade: active.grade, class: active.class };
    return null;
  }
  if (s.schoolYear && s.grade && s.class) return { schoolYear: s.schoolYear, grade: s.grade, class: s.class };
  return null;
}

function hasValidActiveEntry(s: AppSettings): boolean {
  return getActiveYearFromSettings(s) !== null;
}

const TEMPLATE_FILE_URL = 'https://firebasestorage.googleapis.com/v0/b/forstudents-e1117.firebasestorage.app/o/forms%2FSample%20form.hwp?alt=media&token=7b598032-bd15-45a8-8106-03129ff7a90b';

export const useAppLogic = () => {
    const { showAlert, showConfirm } = useModal();
    const [view, setView] = useState<View>('dashboard');
    const [students, setStudents] = useState<Student[]>([]);
    const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
    const [editingStudent, setEditingStudent] = useState<Student | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isClassSwitching, setIsClassSwitching] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

    const [user, setUser] = useState<any | null>(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [isDataLoading, setIsDataLoading] = useState(true);
    const [isInitialSetupRequired, setIsInitialSetupRequired] = useState(false);

    const [settings, setSettings] = useState<AppSettings>({
        school: '', grade: '', class: '', schoolYear: '',
        geminiApiKey: '', geminiKeyConfigured: false, geminiModel: DEFAULT_GEMINI_MODEL
    });

    /** 이 계정에 저장된 모든 학년도·학반 (학생 데이터 기준). 설정 모달에서 목록 표시용 */
    const [schoolYearsFromData, setSchoolYearsFromData] = useState<{ schoolYear: string; grade: string; class: string }[]>([]);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchStudents = async (uid: string, schoolYear: string, grade: string, className: string) => {
        try {
            const snapshot = await firestore.collection('users').doc(uid).collection('students').orderBy('name.hangul').get();
            const allStudents = snapshot.docs.map((doc: any) => ({
                id: doc.id,
                ...doc.data()
            })) as Student[];

            const filtered = allStudents.filter(s => {
                const studentYear = s.schoolYear || "2025";
                return studentYear === schoolYear
                    && String(s.grade || '').trim() === String(grade || '').trim()
                    && String(s.class || '').trim() === String(className || '').trim();
            });

            setStudents(filtered);
        } catch (error) {
            console.error("Error fetching students:", error);
        }
    };

    useEffect(() => {
        const unsubscribe = auth.onAuthStateChanged(async (currentUser: any) => {
            setUser(currentUser);
            setAuthLoading(false);

            if (currentUser) {
                setIsDataLoading(true);
                try {
                    const settingsRef = firestore.collection('users').doc(currentUser.uid).collection('appData').doc('settings');
                    const settingsDoc = await settingsRef.get();

                    const today = new Date();
                    const currentMonth = today.getMonth() + 1;
                    const currentYear = today.getFullYear();
                    const defaultSchoolYear = currentMonth >= 3 ? String(currentYear) : String(currentYear - 1);

                    let newSettings: AppSettings;

                    if (settingsDoc.exists) {
                        const loadedSettings = settingsDoc.data() as AppSettings;
                        const legacyApiKey = loadedSettings.geminiApiKey?.trim() || '';
                        let keyStatus: { configured: boolean; lastFour?: string } = {
                            configured: Boolean(loadedSettings.geminiKeyConfigured),
                            lastFour: loadedSettings.geminiKeyLastFour || '',
                        };

                        try {
                            keyStatus = legacyApiKey
                                ? await saveGeminiApiKey(legacyApiKey)
                                : await getGeminiKeyStatus();

                            if (legacyApiKey) {
                                await settingsRef.set({
                                    geminiApiKey: firebase.firestore.FieldValue.delete(),
                                }, { merge: true });
                            }
                        } catch (error) {
                            console.warn('Gemini API 키 보안 저장소 상태를 확인하지 못했습니다.', error);
                        }

                        const { geminiApiKey: _legacyApiKey, ...safeSettings } = loadedSettings;
                        newSettings = {
                            ...safeSettings,
                            geminiApiKey: '',
                            geminiKeyConfigured: keyStatus.configured,
                            geminiKeyLastFour: keyStatus.lastFour || '',
                            schoolYear: loadedSettings.schoolYear || defaultSchoolYear,
                            geminiModel: normalizeGeminiModel(loadedSettings.geminiModel)
                        };
                        const active = getActiveYearFromSettings(newSettings);
                        if (active) {
                            newSettings.schoolYear = active.schoolYear;
                            newSettings.grade = active.grade;
                            newSettings.class = active.class;
                        }
                    } else {
                        let keyStatus: { configured: boolean; lastFour?: string } = { configured: false };
                        try {
                            keyStatus = await getGeminiKeyStatus();
                        } catch (error) {
                            console.warn('Gemini API 키 보안 저장소 상태를 확인하지 못했습니다.', error);
                        }
                        newSettings = {
                            school: '', grade: '', class: '', schoolYear: defaultSchoolYear,
                            geminiApiKey: '',
                            geminiKeyConfigured: keyStatus.configured,
                            geminiKeyLastFour: keyStatus.lastFour || '',
                            geminiModel: DEFAULT_GEMINI_MODEL
                        };
                    }

                    setSettings(newSettings);

                    const needSetup = !newSettings.school || !newSettings.atptOfcdcScCode || !newSettings.sdSchulCode || !hasValidActiveEntry(newSettings);
                    if (needSetup) {
                        setIsInitialSetupRequired(true);
                        setIsSettingsModalOpen(true);
                    } else {
                        setIsInitialSetupRequired(false);
                    }

                    await fetchStudents(
                        currentUser.uid,
                        newSettings.schoolYear || defaultSchoolYear,
                        newSettings.grade,
                        newSettings.class
                    );

                } catch (error) {
                    console.error("Error fetching data from Firestore:", error);
                } finally {
                    setIsDataLoading(false);
                }
            } else {
                setStudents([]);
                setSettings({ school: '', grade: '', class: '', schoolYear: '', geminiApiKey: '', geminiKeyConfigured: false, geminiModel: DEFAULT_GEMINI_MODEL });
                setIsInitialSetupRequired(false);
                setIsDataLoading(false);
            }
        });
        return unsubscribe;
    }, []);

    /** 설정 모달이 열릴 때, 이 계정의 학생 데이터에서 존재하는 모든 학년도·학반 목록 조회 */
    useEffect(() => {
        if (!isSettingsModalOpen || !user) {
            setSchoolYearsFromData([]);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const snapshot = await firestore.collection('users').doc(user.uid).collection('students').get();
                const all = snapshot.docs.map((doc: any) => doc.data()) as Student[];
                const seen = new Set<string>();
                const list: { schoolYear: string; grade: string; class: string }[] = [];
                for (const s of all) {
                    const year = s.schoolYear || '';
                    const grade = s.grade || '';
                    const class_ = s.class || '';
                    if (!year || !grade || !class_) continue;
                    const key = `${year}-${grade}-${class_}`;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    list.push({ schoolYear: year, grade, class: class_ });
                }
                list.sort((a, b) => a.schoolYear.localeCompare(b.schoolYear));
                if (!cancelled) setSchoolYearsFromData(list);
            } catch (e) {
                console.error('Failed to load school years from data:', e);
                if (!cancelled) setSchoolYearsFromData([]);
            }
        })();
        return () => { cancelled = true; };
    }, [isSettingsModalOpen, user?.uid]);

    const handleAddStudent = async (newStudent: Omit<Student, 'id'>) => {
        if (!user) {
            await showAlert("학생 정보를 저장하려면 로그인이 필요합니다.");
            return;
        }
        setIsLoading(true);
        try {
            const studentWithYear = {
                ...newStudent,
                schoolYear: settings.schoolYear || new Date().getFullYear().toString()
            };

            const docRef = await firestore.collection('users').doc(user.uid).collection('students').add(studentWithYear);
            setStudents(prev => [...prev, { ...studentWithYear, id: docRef.id }]);
            setView('dashboard');
            setEditingStudent(null);
        } catch (error) {
            console.error("Error adding student:", error);
            await showAlert("학생 정보 저장 중 오류가 발생했습니다.");
        } finally {
            setIsLoading(false);
        }
    };

    // 출결 저장 실패 시 호출한 화면에서 입력을 유지하고 학생 전환을 중단한다.
    const handleUpdateAttendance = async ({ id, attendanceRecords }: Student) => {
        if (!user || !attendanceRecords) throw new Error('출결 저장 정보를 확인해 주세요.');
        await firestore.collection('users').doc(user.uid).collection('students').doc(id).update({ attendanceRecords });
        const merge = (student: Student) => student.id === id ? { ...student, attendanceRecords } : student;
        setStudents(prev => prev.map(merge));
        setSelectedStudent(prev => prev && merge(prev));
    };

    const handleUpdateStudent = async (updatedStudent: Student) => {
        if (!user) {
            await showAlert("학생 정보를 수정하려면 로그인이 필요합니다.");
            return;
        }
        try {
            const { id, ...studentData } = updatedStudent;
            await firestore.collection('users').doc(user.uid).collection('students').doc(id).set(studentData);

            setStudents(prev => prev.map(s => s.id === updatedStudent.id ? updatedStudent : s));
            if (selectedStudent?.id === updatedStudent.id) {
                setSelectedStudent(updatedStudent);
            }
            setView('dashboard');
            setEditingStudent(null);
        } catch (error) {
            console.error("Error updating student:", error);
            await showAlert("학생 정보 수정 중 오류가 발생했습니다.");
        }
    };

    const handleDeleteStudent = async (studentId: string) => {
        if (!user) return;

        const confirmMessage = "정말 이 학생 정보를 삭제하시겠습니까?\n삭제된 데이터(행동발달, 출결 등)는 복구할 수 없습니다.";
        const isConfirmed = await showConfirm(confirmMessage, "학생 삭제", "삭제하기");

        if (isConfirmed) {
            setIsLoading(true);
            try {
                await firestore.collection('users').doc(user.uid).collection('students').doc(studentId).delete();

                setStudents(prev => prev.filter(s => s.id !== studentId));
                if (selectedStudent?.id === studentId) {
                    setSelectedStudent(null);
                }
                setEditingStudent(null);
                setView('dashboard');
                await showAlert("학생 정보가 삭제되었습니다.");
            } catch (error) {
                console.error("Error deleting student:", error);
                await showAlert("학생 정보 삭제 중 오류가 발생했습니다.");
            } finally {
                setIsLoading(false);
            }
        }
    };

    const handleAddBehaviorRecord = async (studentId: string, record: Omit<BehaviorRecord, 'id'>) => {
        if (!user) return;

        try {
            const studentRef = firestore.collection('users').doc(user.uid).collection('students').doc(studentId);
            const newRecordId = Math.random().toString(36).substr(2, 9);
            const fullRecord = { ...record, id: newRecordId };

            const studentToUpdate = students.find(s => s.id === studentId);
            if (studentToUpdate) {
                const newRecords = [...(studentToUpdate.behaviorRecords || []), fullRecord];
                await studentRef.update({ behaviorRecords: newRecords });

                const updatedStudents = students.map(s => s.id === studentId ? { ...s, behaviorRecords: newRecords } : s);
                setStudents(updatedStudents);
                if (selectedStudent?.id === studentId) {
                    setSelectedStudent(prev => prev ? { ...prev, behaviorRecords: newRecords } : null);
                }
            }
        } catch (error) {
            console.error("Error adding behavior record:", error);
            await showAlert("기록 저장 중 오류가 발생했습니다.");
        }
    };

    const handleDeleteBehaviorRecord = async (studentId: string, recordId: string) => {
        if (!user) return;
        try {
            const studentRef = firestore.collection('users').doc(user.uid).collection('students').doc(studentId);
            const studentToUpdate = students.find(s => s.id === studentId);
            if (studentToUpdate) {
                const newRecords = (studentToUpdate.behaviorRecords || []).filter(r => r.id !== recordId);
                await studentRef.update({ behaviorRecords: newRecords });

                const updatedStudents = students.map(s => s.id === studentId ? { ...s, behaviorRecords: newRecords } : s);
                setStudents(updatedStudents);
                if (selectedStudent?.id === studentId) {
                    setSelectedStudent(prev => prev ? { ...prev, behaviorRecords: newRecords } : null);
                }
            }
        } catch (error) {
            console.error("Error deleting behavior record:", error);
            await showAlert("삭제 중 오류가 발생했습니다.");
        }
    };

    const handleShowForm = (student?: Student) => {
        setEditingStudent(student || null);
        setView('form');
    };

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    const handleDownloadTemplate = async (e: React.MouseEvent<HTMLElement>) => {
        e.preventDefault();
        try {
            let filename = '기초조사서_양식.hwp';
            const response = await fetch(TEMPLATE_FILE_URL);
            if (!response.ok) throw new Error('Download failed: ' + response.statusText);

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Direct download failed:", error);
            const link = document.createElement('a');
            link.href = TEMPLATE_FILE_URL;
            link.download = '기초조사서_양식.hwp';
            link.target = '_blank';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !user) return;

        const fileExtension = file.name.split('.').pop()?.toLowerCase();
        if (fileExtension === 'hwp' || fileExtension === 'hwpx') {
            await showAlert("지원하지 않는 파일 형식입니다. 한글 프로그램에서 'PDF로 저장' 기능을 이용하시거나 이미지를 캡처하여 업로드해주세요.");
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setIsLoading(true);
        try {
            const extractedDataArray = await extractStudentInfoFromFile(file, settings.geminiApiKey, settings.geminiModel);

            if (!Array.isArray(extractedDataArray) || extractedDataArray.length === 0) {
                await showAlert("AI가 문서에서 학생 정보를 추출하지 못했습니다. 다른 파일을 시도해 주세요.");
                return;
            }

            const existingNames = new Set(students.map(s => s.name.hangul));
            const newStudentsData = [];
            const skippedStudentNames = [];

            for (const studentData of extractedDataArray) {
                const studentName = studentData.name?.hangul?.trim();
                if (studentName && !existingNames.has(studentName)) {
                    newStudentsData.push({
                        ...studentData,
                        schoolYear: settings.schoolYear || new Date().getFullYear().toString()
                    });
                    existingNames.add(studentName);
                } else if (studentName) {
                    skippedStudentNames.push(studentName);
                }
            }

            if (newStudentsData.length > 0) {
                const addedStudents = [];
                for (const newStudent of newStudentsData) {
                    const docRef = await firestore.collection('users').doc(user.uid).collection('students').add(newStudent);
                    addedStudents.push({ ...newStudent, id: docRef.id });
                }
                setStudents(prev => [...prev, ...addedStudents].sort((a, b) => a.name.hangul.localeCompare(b.name.hangul)));
            }

            let summaryMessage = '';
            if (newStudentsData.length > 0) {
                summaryMessage += `${newStudentsData.length}명의 학생 정보를 성공적으로 추가했습니다.\n`;
            }
            if (skippedStudentNames.length > 0) {
                summaryMessage += `${skippedStudentNames.length}명의 학생(${skippedStudentNames.join(', ')})은 이름이 중복되어 건너뛰었습니다.`;
            }

            if (summaryMessage) {
                await showAlert(summaryMessage.trim());
            } else {
                await showAlert("새로 추가할 학생 정보가 없거나, 파일의 모든 학생이 이미 등록되어 있습니다.");
            }

        } catch (error: any) {
            console.error("Failed to extract or save student info:", error);
            await showAlert(error.message || "문서 처리 중 오류가 발생했습니다.");
        } finally {
            setIsLoading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleSaveSettings = async (newSettings: AppSettings) => {
        if (!user) {
            await showAlert("설정을 저장하려면 로그인이 필요합니다.");
            return;
        }
        try {
            const apiKeyDraft = newSettings.geminiApiKey?.trim() || '';
            let geminiKeyConfigured = settings.geminiKeyConfigured || false;
            let geminiKeyLastFour = settings.geminiKeyLastFour || '';

            if (apiKeyDraft) {
                const keyStatus = await saveGeminiApiKey(apiKeyDraft);
                geminiKeyConfigured = keyStatus.configured;
                geminiKeyLastFour = keyStatus.lastFour || '';
            }

            const normalizedSettings: AppSettings = {
                ...newSettings,
                geminiApiKey: '',
                geminiKeyConfigured,
                geminiKeyLastFour,
                geminiModel: normalizeGeminiModel(newSettings.geminiModel),
            };
            const active = getActiveYearFromSettings(normalizedSettings);
            if (active) {
                normalizedSettings.schoolYear = active.schoolYear;
                normalizedSettings.grade = active.grade;
                normalizedSettings.class = active.class;
            }

            const settingsRef = firestore.collection('users').doc(user.uid).collection('appData').doc('settings');
            const { geminiApiKey: _apiKeyDraft, ...safeSettings } = normalizedSettings;
            await settingsRef.set({
                ...safeSettings,
                geminiApiKey: firebase.firestore.FieldValue.delete(),
            }, { merge: true });

            setSettings(normalizedSettings);

            const activeClassChanged = normalizedSettings.schoolYear !== settings.schoolYear
                || normalizedSettings.grade !== settings.grade
                || normalizedSettings.class !== settings.class;
            if (activeClassChanged) {
                await fetchStudents(user.uid, normalizedSettings.schoolYear || '', normalizedSettings.grade, normalizedSettings.class);
                setSelectedStudent(null);
                setView('dashboard');
            }

            if (isInitialSetupRequired) {
                setIsInitialSetupRequired(false);
            }
            setIsSettingsModalOpen(false);
        } catch (error) {
            console.error("Error saving settings to Firestore:", error);
            await showAlert(error instanceof Error ? error.message : "설정 저장 중 오류가 발생했습니다.");
        }
    };

    const handleDeleteGeminiKey = async () => {
        if (!user || !settings.geminiKeyConfigured) return;
        const confirmed = await showConfirm(
            '등록된 Gemini API 키를 삭제하시겠습니까? 삭제 후에는 새 키를 등록할 때까지 AI 기능을 사용할 수 없습니다.',
            'Gemini API 키 삭제',
            '삭제하기'
        );
        if (!confirmed) return;

        try {
            await deleteGeminiApiKey();
            const settingsRef = firestore.collection('users').doc(user.uid).collection('appData').doc('settings');
            await settingsRef.set({
                geminiApiKey: firebase.firestore.FieldValue.delete(),
                geminiKeyConfigured: false,
                geminiKeyLastFour: firebase.firestore.FieldValue.delete(),
            }, { merge: true });
            setSettings(prev => ({
                ...prev,
                geminiApiKey: '',
                geminiKeyConfigured: false,
                geminiKeyLastFour: '',
            }));
            await showAlert('Gemini API 키가 삭제되었습니다.');
        } catch (error) {
            console.error('Gemini API 키 삭제 실패:', error);
            await showAlert(error instanceof Error ? error.message : 'Gemini API 키를 삭제하지 못했습니다.');
        }
    };

    const handleSwitchClass = async (entry: SchoolYearEntry) => {
        if (!user || isClassSwitching) return;
        if (entry.schoolYear === settings.schoolYear && entry.grade === settings.grade && entry.class === settings.class) return;

        setIsClassSwitching(true);
        try {
            const nextEntries = (settings.schoolYearEntries || []).map(item => ({
                ...item,
                active: item.schoolYear === entry.schoolYear && item.grade === entry.grade && item.class === entry.class
            }));
            const nextSettings: AppSettings = {
                ...settings,
                schoolYearEntries: nextEntries,
                schoolYear: entry.schoolYear,
                grade: entry.grade,
                class: entry.class
            };

            const settingsRef = firestore.collection('users').doc(user.uid).collection('appData').doc('settings');
            const { geminiApiKey: _apiKeyDraft, ...safeNextSettings } = nextSettings;
            await settingsRef.set({
                ...safeNextSettings,
                geminiApiKey: firebase.firestore.FieldValue.delete(),
            }, { merge: true });
            await fetchStudents(user.uid, entry.schoolYear, entry.grade, entry.class);

            setSettings(nextSettings);
            setSelectedStudent(null);
            setEditingStudent(null);
            setView('dashboard');
        } catch (error) {
            console.error('Error switching class:', error);
            await showAlert('학급을 전환하는 중 오류가 발생했습니다.');
        } finally {
            setIsClassSwitching(false);
        }
    };

    const handleLogout = () => {
        auth.signOut();
    };

    const onSelectStudent = (student: Student) => {
        setSelectedStudent(student);
    };

    return {
        user,
        authLoading,
        isDataLoading,
        isLoading,
        setIsLoading,
        isClassSwitching,
        view,
        setView,
        students,
        selectedStudent,
        onSelectStudent,
        editingStudent,
        setEditingStudent,
        settings,
        isSettingsModalOpen,
        setIsSettingsModalOpen,
        isInitialSetupRequired,
        fileInputRef,
        handleShowForm,
        handleImportClick,
        handleDownloadTemplate,
        handleFileChange,
        handleAddStudent,
        handleUpdateStudent,
        handleUpdateAttendance,
        handleDeleteStudent,
        handleAddBehaviorRecord,
        handleDeleteBehaviorRecord,
        handleSaveSettings,
        handleDeleteGeminiKey,
        handleSwitchClass,
        handleLogout,
        schoolYearsFromData
    };
};
