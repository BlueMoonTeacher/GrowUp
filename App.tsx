
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Student } from './types';
import Dashboard, { type DashboardTab, dashboardTabs } from './components/Dashboard';
import './workspace.css';
import StudentForm from './components/StudentForm';
import SettingsModal from './components/SettingsModal';
import Login from './components/Login';
import GrowthLogo from './components/GrowthLogo';

import NoticeBoard from './components/NoticeBoard';
import { useAppLogic, View } from './hooks/useAppLogic';

export interface SchoolYearEntry {
  schoolYear: string;
  grade: string;
  class: string;
  active: boolean;
}

export interface AppSettings {
  school: string;
  grade: string;
  class: string;
  schoolYear?: string;
  /** 학년도·학반 목록. 활성(active: true)인 한 개만 실제 운영에 사용됨. */
  schoolYearEntries?: SchoolYearEntry[];
  atptOfcdcScCode?: string;
  sdSchulCode?: string;
  /** 설정 화면에서만 사용하는 신규 키 입력값. Firestore에는 저장하지 않음. */
  geminiApiKey?: string;
  geminiKeyConfigured?: boolean;
  geminiKeyLastFour?: string;
  geminiModel?: string;
}

const densities = { auto: '자동', roomy: '넓게', compact: '촘촘하게' } as const;
type Density = keyof typeof densities;
const densityKey = 'growup.density';
function getDensity(): Density {
  try {
    const saved = localStorage.getItem(densityKey);
    if (saved === 'roomy' || saved === 'compact') return saved;
  } catch { /* Storage may be unavailable. */ }
  return 'auto';
}

const App = (): React.ReactElement => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('growth');
  const [density, setDensity] = useState<Density>(getDensity);
  const [openPanel, setOpenPanel] = useState<'menu' | 'density' | null>(null);
  const toolRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!openPanel) return;
    const outside = (event: PointerEvent) => {
      if (!toolRef.current?.contains(event.target as Node)) setOpenPanel(null);
    };
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        toolRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
        setOpenPanel(null);
      }
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', cancel);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', cancel);
    };
  }, [openPanel]);
  const [isClassMenuOpen, setIsClassMenuOpen] = useState(false);
  const classMenuRef = useRef<HTMLDivElement>(null);
  const {
    user,
    authLoading,
    isDataLoading,
    isLoading,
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
    handleDeleteStudent,
    handleAddBehaviorRecord,
    handleDeleteBehaviorRecord,
    handleSaveSettings,
    handleDeleteGeminiKey,
    handleSwitchClass,
    handleLogout,
    schoolYearsFromData
  } = useAppLogic();

  const classEntries = useMemo(() => {
    const registered = (settings.schoolYearEntries || []).filter(entry => entry.schoolYear && entry.grade && entry.class);
    const entries = registered.length > 0
      ? registered
      : settings.schoolYear && settings.grade && settings.class
        ? [{ schoolYear: settings.schoolYear, grade: settings.grade, class: settings.class, active: true }]
        : [];
    return [...entries].sort((a, b) =>
      b.schoolYear.localeCompare(a.schoolYear, 'ko', { numeric: true })
      || a.grade.localeCompare(b.grade, 'ko', { numeric: true })
      || a.class.localeCompare(b.class, 'ko', { numeric: true })
    );
  }, [settings.schoolYearEntries, settings.schoolYear, settings.grade, settings.class]);

  const closeHeaderMenu = () => setOpenPanel(null);

  const handleHeaderDownloadTemplate = (e: React.MouseEvent<HTMLElement>) => {
    closeHeaderMenu();
    handleDownloadTemplate(e);
  };

  const handleHeaderImportClick = () => {
    closeHeaderMenu();
    handleImportClick();
  };

  const handleHeaderShowForm = () => {
    closeHeaderMenu();
    handleShowForm();
  };

  const handleHeaderNoticeClick = () => {
    closeHeaderMenu();
    setView('notice');
  };

  const handleHeaderSettingsClick = () => {
    closeHeaderMenu();
    setIsSettingsModalOpen(true);
  };

  const handleHeaderLogout = () => {
    closeHeaderMenu();
    handleLogout();
  };

  useEffect(() => {
    document.title = '학급 성장 기록장';
  }, []);

  useEffect(() => {
    if (!isClassMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!classMenuRef.current?.contains(event.target as Node)) setIsClassMenuOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsClassMenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isClassMenuOpen]);

  if (authLoading) {
    return (
      <div className="h-screen bg-neutral flex items-center justify-center">
        <svg className="animate-spin h-10 w-10 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (isDataLoading) {
    return (
      <div className="h-screen bg-neutral flex items-center justify-center">
        <svg className="animate-spin h-10 w-10 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    );
  }

  return (
    <div className="workspace" data-density={density}>
      {isLoading && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex flex-col items-center justify-center z-[9999]">
          <svg className="animate-spin h-12 w-12 text-white mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <h2 className="text-white text-xl font-semibold">AI가 작업 중입니다...</h2>
          <p className="text-white/80 mt-2">잠시만 기다려 주세요.</p>
        </div>
      )}
      {isSettingsModalOpen && (
        <SettingsModal
          currentSettings={settings}
          schoolYearsFromData={schoolYearsFromData}
          onSave={handleSaveSettings}
          onDeleteGeminiKey={handleDeleteGeminiKey}
          onClose={() => setIsSettingsModalOpen(false)}
          isInitialSetup={isInitialSetupRequired}
        />
      )}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/*,application/pdf"
      />
      <header className="site-header">
        <div className="site-brand">
          <button type="button" onClick={() => setView('dashboard')} aria-label="학급 성장 기록장 홈" title={settings.school || '학급 성장 기록장'}>
            <GrowthLogo variant="header" />
            <span>{settings.school || '학급 성장 기록장'}</span>
          </button>
          {settings.grade && settings.class && (
            <div ref={classMenuRef} className="relative shrink-0">
              <button type="button" className="class-picker" onClick={() => { closeHeaderMenu(); setIsClassMenuOpen(v => !v); }}
                disabled={isClassSwitching} aria-expanded={isClassMenuOpen} title="등록된 학급 전환">
                {isClassSwitching && <span className="loading loading-spinner loading-xs" />}
                {settings.grade}학년 {settings.class}반
                <svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
                </svg>
              </button>
                  {isClassMenuOpen && (
                    <div className="class-popover absolute top-full z-[120] mt-2 w-64 text-base-content overflow-hidden rounded-xl border border-base-300 bg-white shadow-2xl">
                      <div className="border-b border-base-200 px-3 py-2">
                        <p className="text-xs font-bold text-base-content-secondary">학년도·학급 전환</p>
                      </div>
                      <div className="max-h-72 overflow-y-auto p-1.5 custom-scrollbar">
                        {classEntries.map(entry => {
                          const isActive = entry.schoolYear === settings.schoolYear && entry.grade === settings.grade && entry.class === settings.class;
                          return (
                            <button
                              key={`${entry.schoolYear}-${entry.grade}-${entry.class}`}
                              type="button"
                              aria-pressed={isActive}
                              onClick={async () => {
                                setIsClassMenuOpen(false);
                                await handleSwitchClass(entry);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors ${isActive ? 'bg-primary/10 text-primary' : 'text-base-content hover:bg-base-100'}`}
                            >
                              <span>
                                <span className="block text-sm font-bold">{entry.grade}학년 {entry.class}반</span>
                                <span className="block text-xs text-base-content-secondary">{entry.schoolYear}학년도</span>
                              </span>
                              {isActive && <span className="text-base font-black" aria-hidden="true">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsClassMenuOpen(false);
                          setIsSettingsModalOpen(true);
                        }}
                        className="w-full border-t border-base-200 px-3 py-2 text-left text-xs font-bold text-base-content-secondary hover:bg-base-100"
                      >
                        학급 목록 관리 · 설정
                      </button>
                    </div>
                  )}
                </div>
              )}
          <span className="site-year">{settings.schoolYear && settings.schoolYear + '학년도'}</span>
        </div>
        {view === 'dashboard' && (
          <nav className="site-nav" aria-label="주 메뉴">
            {dashboardTabs.map(([tab, label]) => (
              <button key={tab} type="button" aria-current={activeTab === tab ? 'page' : undefined}
                onClick={() => { closeHeaderMenu(); setActiveTab(tab); }}>{label}</button>
            ))}
          </nav>
        )}
        <div className="site-tools" ref={toolRef}>
          {view === 'form' && <button onClick={() => { setView('dashboard'); setEditingStudent(null); }}>취소</button>}
          {view === 'notice' && <button onClick={() => setView('dashboard')}>돌아가기</button>}
          <button type="button" aria-label="표시 설정" title="표시 설정" aria-expanded={openPanel === 'density'}
            onClick={() => setOpenPanel(openPanel === 'density' ? null : 'density')}>
            <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true">
              <path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>
            </svg>
            <span>표시 설정</span>
          </button>
          <button type="button" aria-expanded={openPanel === 'menu'} aria-label="메뉴" title="학생 관리와 설정"
            onClick={() => setOpenPanel(openPanel === 'menu' ? null : 'menu')}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M3 6h18M3 12h18M3 18h18"/>
            </svg>
            <span>메뉴</span>
          </button>
          {openPanel === 'density' && (
            <div className="site-popover" role="group" aria-label="표시 밀도">
              <strong>표시 밀도</strong>
              {(Object.keys(densities) as Density[]).map(value => (
                <button key={value} type="button" aria-pressed={density === value} onClick={() => {
                  setDensity(value);
                  try { localStorage.setItem(densityKey,value); } catch { /* Keep in memory. */ }
                }}>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d={value === 'auto' ? 'M3 4h18v13H3zM12 17v3M7 20h10' : value === 'roomy' ? 'M3 5h18M3 12h18M3 19h18' : 'M3 6h18M3 10h18M3 14h18M3 18h18'}/>
                  </svg>
                  {densities[value]}
                  {density === value && <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{marginLeft:'auto'}}><path d="m4 13 5 5L20 6"/></svg>}
                </button>
              ))}
              <p>자동을 선택하면 창 크기에 맞춰 글자와 줄 간격을 조절합니다.</p>
            </div>
          )}
          {openPanel === 'menu' && (
            <div className="site-popover">
              <strong>{user.displayName || '교사'}</strong>
              <p>{user.email}</p>
              <hr />
              {view === 'dashboard' && <>
                <button type="button" onClick={handleHeaderShowForm}>학생 추가</button>
                <button type="button" onClick={handleHeaderImportClick}>가져오기</button>
                <button type="button" onClick={handleHeaderDownloadTemplate}>양식 내려받기</button>
                <hr />
              </>}
              {view !== 'form' && <button type="button" onClick={handleHeaderNoticeClick}>공지사항</button>}
              <button type="button" onClick={handleHeaderSettingsClick}>설정</button>
              <button type="button" onClick={handleHeaderLogout}>로그아웃</button>
              <p>제작자　푸른달 선생님</p>
            </div>
          )}
        </div>
      </header>

      <main className={view === 'dashboard' ? 'app-main' : 'app-main sub-page'}>
        {view === 'dashboard' ? (
          <Dashboard
            activeTab={activeTab}
            onAddStudent={handleHeaderShowForm}
            students={students}
            selectedStudent={selectedStudent}
            onSelectStudent={onSelectStudent}
            onEditStudent={handleShowForm}
            onDeleteStudent={handleDeleteStudent}
            onAddBehaviorRecord={handleAddBehaviorRecord}
            onDeleteBehaviorRecord={handleDeleteBehaviorRecord}
            onUpdateStudent={handleUpdateStudent}
            settings={settings}
          />
        ) : view === 'notice' ? (
          <NoticeBoard user={user} />
        ) : (
          <div className="h-full overflow-y-auto custom-scrollbar pb-24">
            <StudentForm
              onSubmit={editingStudent && 'id' in editingStudent ? handleUpdateStudent : handleAddStudent}
              onCancel={() => { setView('dashboard'); setEditingStudent(null); }}
              onDelete={handleDeleteStudent}
              studentToEdit={editingStudent}
              settings={settings}
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
