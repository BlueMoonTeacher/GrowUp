import React, { useState, useRef, useEffect } from 'react';
import firebase, { auth, firestore } from '../firebase';
import { Student, BehaviorRecord } from '../types';
import { extractStudentInfoFromFile } from '../services/geminiService';
import { useModal } from '../context/ModalContext';
import { AppSettings, SchoolYearEntry } from '../App';
import { DEFAULT_GEMINI_MODEL, normalizeGeminiModel } from '../constants/geminiModels';
import { deleteAiKey, getAiKeyStatus, saveAiKey, type AiProvider } from '../services/secureGeminiApi';
import { hasModelKey, resolveTaskModel, taskKeys } from '../utils/aiSettings';
import { aiModelLabel } from '../constants/aiModels';
import { TEMPLATE_FILE_URL } from '../utils/storageLocation';
import { isScheduleDate } from '../utils/scheduleRange';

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

export const useAppLogic = () => {
    const { showAlert, showConfirm } = useModal();
    const [view, setView] = useState<View>('dashboard');
    const [students, setStudents] = useState<Student[]>([]);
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
            setStudents([]);
            await showAlert("학생 명단을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.");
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

                    const loaded = (settingsDoc.data() ?? { school: '', grade: '', class: '' }) as AppSettings;
                    const { geminiApiKey, ...stored } = loaded;
                    const legacyKey = geminiApiKey?.trim();
                    async function loadKey(provider: AiProvider) {
                        try {
                            if (provider === 'gemini' && legacyKey) {
                                const status = await saveAiKey(provider, legacyKey);
                                await settingsRef.set({ geminiApiKey: firebase.firestore.FieldValue.delete() }, { merge: true });
                                return status;
                            }
                            return await getAiKeyStatus(provider);
                        } catch {
                            console.warn(provider + ' API 키 등록 상태를 확인하지 못했습니다.');
                            return { configured: Boolean(loaded[`${provider}KeyConfigured`]), lastFour: loaded[`${provider}KeyLastFour`] };
                        }
                    }
                    const [gemini, openai] = await Promise.all([loadKey('gemini'), loadKey('openai')]);
                    const newSettings: AppSettings = {
                        ...stored,
                        geminiApiKey: '',
                        geminiKeyConfigured: gemini.configured,
                        geminiKeyLastFour: gemini.lastFour || '',
                        openaiKeyConfigured: openai.configured,
                        openaiKeyLastFour: openai.lastFour || '',
                        schoolYear: loaded.schoolYear || defaultSchoolYear,
                        geminiModel: normalizeGeminiModel(loaded.geminiModel),
                    };
                    const active = getActiveYearFromSettings(newSettings);
                    if (active) {
                        newSettings.schoolYear = active.schoolYear;
                        newSettings.grade = active.grade;
                        newSettings.class = active.class;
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

    const handleAddBehaviorRecord = async (
        studentId: string, record: Omit<BehaviorRecord, 'id'> | Omit<BehaviorRecord, 'id'>[],
    ): Promise<boolean> => {
        if (!user || auth.currentUser?.uid !== user.uid || !students.some(s => s.id === studentId)) return false;
        const records = Array.isArray(record) ? record : [record];
        if (!records.length || records.some(item => !isScheduleDate(item.date) || !item.content.trim())) return false;

        try {
            const studentRef = firestore.collection('users').doc(user.uid).collection('students').doc(studentId);
            const additions = records.map(item => ({ ...item, id: Math.random().toString(36).slice(2, 11) }));
            // 다른 기기에서 추가한 기록을 덮어쓰지 않고 선택한 기록을 한 번에 저장한다.
            await studentRef.update({ behaviorRecords: firebase.firestore.FieldValue.arrayUnion(...additions) });
            if (auth.currentUser?.uid === user.uid) {
                setStudents(prev => prev.map(student => {
                    if (student.id !== studentId) return student;
                    const existing = student.behaviorRecords ?? [];
                    const pending = additions.filter(item => !existing.some(saved => saved.id === item.id));
                    return { ...student, behaviorRecords: [...existing, ...pending] };
                }));
            }
            return true;
        } catch (error) {
            console.error("Error adding behavior record:", error);
            return false;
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

                setStudents(prev => prev.map(s => s.id === studentId ? { ...s, behaviorRecords: newRecords } : s));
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
            const model = resolveTaskModel(settings, 'roster');
            if (!hasModelKey(settings, model)) throw new Error('AI 설정에서 ' + aiModelLabel(model) + '에 맞는 API 키를 등록해 주세요.');
            const extractedDataArray = await extractStudentInfoFromFile(file, undefined, model);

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

    const handleSaveSettings = async (newSettings: AppSettings, drafts: Partial<Record<AiProvider, string>> = {}) => {
        if (!user) {
            await showAlert("설정을 저장하려면 로그인이 필요합니다.");
            return;
        }
        try {
            const normalizedSettings: AppSettings = {
                ...newSettings,
                geminiApiKey: '',
                geminiModel: normalizeGeminiModel(newSettings.geminiModel),
                // Explicit empty values reset earlier overrides when Firestore merges a nested map.
                aiTaskModels: Object.fromEntries(taskKeys.map(key => [key, newSettings.aiTaskModels?.[key] || ''])),
            };
            for (const provider of ['gemini', 'openai'] as const) {
                const draft = drafts[provider]?.trim();
                const status = draft ? await saveAiKey(provider, draft) : null;
                const flag = `${provider}KeyConfigured` as const;
                const tail = `${provider}KeyLastFour` as const;
                normalizedSettings[flag] = status?.configured ?? settings[flag] ?? false;
                normalizedSettings[tail] = status?.lastFour ?? settings[tail] ?? '';
                if (status) setSettings(prev => ({ ...prev, [flag]: status.configured, [tail]: status.lastFour || '' }));
            }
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

    const handleDeleteAiKey = async (provider: AiProvider) => {
        if (!user || !settings[`${provider}KeyConfigured`]) return;
        const label = provider === 'openai' ? 'OpenAI' : 'Gemini';
        if (!await showConfirm(
            label + ' 키를 삭제하면 이 서비스에 연결된 작업이 중단됩니다. 다른 서비스의 키와 기록은 유지됩니다.',
            label + ' API 키 삭제', '삭제하기'
        )) return;
        try {
            await deleteAiKey(provider);
            const update = { [`${provider}KeyConfigured`]: false, [`${provider}KeyLastFour`]: '' };
            setSettings(prev => ({ ...prev, ...update }));
            await firestore.collection('users').doc(user.uid).collection('appData').doc('settings').set({
                ...update,
                geminiApiKey: firebase.firestore.FieldValue.delete(),
            }, { merge: true });
            await showAlert(label + ' API 키가 삭제되었습니다.');
        } catch (error) {
            await showAlert(error instanceof Error ? error.message : label + ' API 키를 삭제하지 못했습니다.');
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
        handleDeleteAiKey,
        handleSwitchClass,
        handleLogout,
        schoolYearsFromData
    };
};
