import React, { useState, useEffect, useMemo, useCallback } from 'react';
import rawBank from './data/questions.json';
import { QuestionBank, QuizQuestion, AnswerRecord } from './types';
import {
  BookOpen,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  RotateCcw,
  Eye,
  GraduationCap,
  Flame,
  Moon,
  Sun,
  Search,
  Sparkles,
  Lightbulb,
  Zap,
  LayoutGrid,
  X
} from 'lucide-react';

const bank = rawBank as QuestionBank;

const STORAGE_KEY = 'azota_cnxhkh_study_v2';
const LEGACY_STORAGE_KEY = 'azota_cnxhkh_study_v1';

interface SavedState {
  answers: Record<string, AnswerRecord>;
  wrongIds: string[];
  darkMode: boolean;
  autoNextOnCorrect: boolean;
}

function loadSavedState(): SavedState {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      return {
        answers: parsed.answers || {},
        wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : [],
        darkMode: Boolean(parsed.darkMode),
        autoNextOnCorrect: Boolean(parsed.autoNextOnCorrect)
      };
    }
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      return {
        answers: parsed.answers || {},
        wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : [],
        darkMode: Boolean(parsed.darkMode),
        autoNextOnCorrect: false
      };
    }
  } catch {
    // ignore storage errors
  }
  return { answers: {}, wrongIds: [], darkMode: false, autoNextOnCorrect: false };
}

export const App: React.FC = () => {
  const initial = useMemo(() => loadSavedState(), []);

  // -1 = Wrong questions, 0 = All chapters, 1..7 = Specific chapter
  const [selectedScope, setSelectedScope] = useState<number>(1);
  const [studyMode, setStudyMode] = useState<'quiz' | 'review'>('quiz');
  const [shuffled, setShuffled] = useState<boolean>(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [currentIdx, setCurrentIdx] = useState<number>(0);

  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>(initial.answers);
  const [wrongIds, setWrongIds] = useState<string[]>(initial.wrongIds);
  const [darkMode, setDarkMode] = useState<boolean>(initial.darkMode);
  const [autoNextOnCorrect, setAutoNextOnCorrect] = useState<boolean>(initial.autoNextOnCorrect);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showMobilePalette, setShowMobilePalette] = useState<boolean>(false);
  const [wrongSessionIds, setWrongSessionIds] = useState<string[] | null>(null);

  // Sync theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Persist state
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ answers, wrongIds, darkMode, autoNextOnCorrect })
      );
    } catch {
      // ignore storage errors
    }
  }, [answers, wrongIds, darkMode, autoNextOnCorrect]);

  // Build active question list
  const activeQuestions = useMemo<QuizQuestion[]>(() => {
    let list: QuizQuestion[];
    if (selectedScope === -1) {
      const targetList = wrongSessionIds ?? wrongIds;
      const wrongSet = new Set(targetList);
      list = bank.questions.filter((q) => wrongSet.has(q.id));
    } else if (selectedScope === 0) {
      list = [...bank.questions];
    } else {
      list = bank.questions.filter((q) => q.chapter === selectedScope);
    }

    if (studyMode === 'review' && searchQuery.trim()) {
      const qLower = searchQuery.trim().toLowerCase();
      list = list.filter(
        (q) =>
          q.question.toLowerCase().includes(qLower) ||
          q.options.some((o) => o.text.toLowerCase().includes(qLower)) ||
          `câu ${q.num}`.toLowerCase().includes(qLower)
      );
    }

    if (shuffled && studyMode === 'quiz') {
      const copy = [...list];
      // Deterministic Fisher-Yates using shuffleSeed
      let seed = shuffleSeed;
      for (let i = copy.length - 1; i > 0; i--) {
        seed = (seed * 9301 + 49297) % 233280;
        const j = Math.floor((seed / 233280) * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    return list;
  }, [selectedScope, wrongIds, wrongSessionIds, shuffled, shuffleSeed, studyMode, searchQuery]);

  // Keep currentIdx within bounds
  useEffect(() => {
    if (currentIdx >= activeQuestions.length && activeQuestions.length > 0) {
      setCurrentIdx(0);
    }
  }, [activeQuestions.length, currentIdx]);

  const currentQuestion = activeQuestions[currentIdx] || null;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

  // Stats for active scope
  const scopeStats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    for (const q of activeQuestions) {
      const ans = answers[q.id];
      if (ans) {
        if (ans.isCorrect) correct++;
        else wrong++;
      }
    }
    return {
      total: activeQuestions.length,
      correct,
      wrong,
      remaining: activeQuestions.length - correct - wrong
    };
  }, [activeQuestions, answers]);

  // Overall progress across all 436 questions
  const totalMastered = useMemo(() => {
    return Object.values(answers).filter((a) => a.isCorrect).length;
  }, [answers]);

  const goNext = useCallback(() => {
    setCurrentIdx((prev) => (prev + 1 < activeQuestions.length ? prev + 1 : prev));
  }, [activeQuestions.length]);

  const goPrev = useCallback(() => {
    setCurrentIdx((prev) => (prev > 0 ? prev - 1 : 0));
  }, []);

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion) return;
      if (answers[currentQuestion.id]) return; // already answered in this pass

      const isCorrect = optionIndex === currentQuestion.correctIndex;
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: { selectedIndex: optionIndex, isCorrect }
      }));

      if (isCorrect) {
        // Remove from wrongIds if mastered now
        setWrongIds((prev) => prev.filter((id) => id !== currentQuestion.id));
        if (autoNextOnCorrect && currentIdx + 1 < activeQuestions.length) {
          setTimeout(() => {
            setCurrentIdx((idx) => (idx + 1 < activeQuestions.length ? idx + 1 : idx));
          }, 850);
        }
      } else {
        // Add to wrongIds for focused review
        setWrongIds((prev) =>
          prev.includes(currentQuestion.id) ? prev : [...prev, currentQuestion.id]
        );
      }
    },
    [currentQuestion, answers, autoNextOnCorrect, currentIdx, activeQuestions.length]
  );

  // Retry current single question (clear its answer so user can test recall immediately)
  const handleRetrySingle = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const copy = { ...prev };
      delete copy[currentQuestion.id];
      return copy;
    });
  };

  // Reset answers for current scope
  const handleResetScope = () => {
    setAnswers((prev) => {
      const copy = { ...prev };
      for (const q of activeQuestions) {
        delete copy[q.id];
      }
      return copy;
    });
    setCurrentIdx(0);
  };

  // Switch scope cleanly
  const handleSwitchScope = (scopeId: number) => {
    if (scopeId === -1) {
      setWrongSessionIds([...wrongIds]);
    } else {
      setWrongSessionIds(null);
    }
    setSelectedScope(scopeId);
    setCurrentIdx(0);
    setSearchQuery('');
  };

  // Retry ONLY the wrong questions (clear answers only for wrongIds and enter quiz mode)
  const handleRetryWrongOnly = () => {
    const targetIds = wrongIds.length > 0 ? [...wrongIds] : [];
    if (targetIds.length === 0) return;
    setWrongSessionIds(targetIds);
    setAnswers((prev) => {
      const copy = { ...prev };
      for (const id of targetIds) {
        delete copy[id];
      }
      return copy;
    });
    setSelectedScope(-1);
    setStudyMode('quiz');
    setCurrentIdx(0);
    setShowMobilePalette(false);
  };

  // Keyboard shortcuts (A/B/C/D or 1/2/3/4, ArrowLeft/ArrowRight, Enter)
  useEffect(() => {
    if (studyMode !== 'quiz' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (key === 'arrowright' || key === 'enter') {
        e.preventDefault();
        goNext();
        return;
      }
      if (key === 'arrowleft') {
        e.preventDefault();
        goPrev();
        return;
      }

      const idxMap: Record<string, number> = {
        a: 0,
        '1': 0,
        b: 1,
        '2': 1,
        c: 2,
        '3': 2,
        d: 3,
        '4': 3,
        e: 4,
        '5': 4
      };
      if (key in idxMap && idxMap[key] < currentQuestion.options.length) {
        handleSelectOption(idxMap[key]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [studyMode, currentQuestion, goNext, goPrev, handleSelectOption]);

  const progressPct = Math.round((totalMastered / bank.total) * 100);

  return (
    <div>
      {/* Top Azota Header */}
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-box">
            <div className="brand-logo" style={{ fontSize: '13px', letterSpacing: '-0.5px' }}>TPB</div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Trần Phong Béo
                </h1>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    padding: '2px 8px',
                    borderRadius: '20px',
                    border: '1px solid var(--primary-border)'
                  }}
                >
                  {bank.total} câu · 7 chương
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Đã thuộc {totalMastered}/{bank.total} câu ({progressPct}%) · Giữ nguyên đáp án chuẩn từ tài liệu
              </p>
            </div>
          </div>

          {/* Global Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--bg-subtle)',
                padding: '4px',
                borderRadius: '10px',
                border: '1px solid var(--border)'
              }}
            >
              <button
                onClick={() => setStudyMode('quiz')}
                className="btn"
                style={{
                  padding: '6px 12px',
                  fontSize: '13px',
                  borderRadius: '8px',
                  background: studyMode === 'quiz' ? 'var(--primary)' : 'transparent',
                  color: studyMode === 'quiz' ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: 'none'
                }}
              >
                <GraduationCap size={16} />
                Luyện Trắc Nghiệm
              </button>
              <button
                onClick={() => setStudyMode('review')}
                className="btn"
                style={{
                  padding: '6px 12px',
                  fontSize: '13px',
                  borderRadius: '8px',
                  background: studyMode === 'review' ? 'var(--primary)' : 'transparent',
                  color: studyMode === 'review' ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: 'none'
                }}
              >
                <Eye size={16} />
                Xem Đáp Án Để Thuộc
              </button>
            </div>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="btn btn-outline"
              style={{ padding: '8px 12px' }}
              title={darkMode ? 'Chế độ sáng' : 'Chế độ ban đêm dịu mắt'}
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Column Azota Workspace */}
      <div className="workspace-layout">
        {/* Mobile Compact Chapter Selector (Visible <= 820px) */}
        <div className="mobile-chapter-bar">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={selectedScope}
              onChange={(e) => handleSwitchScope(Number(e.target.value))}
              aria-label="Chọn chương học"
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1.5px solid var(--primary-border)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontSize: '14px',
                fontWeight: 700,
                fontFamily: 'inherit'
              }}
            >
              <option value={0}>📚 Tất cả 7 chương ({bank.total} câu)</option>
              <option value={-1}>🔥 Câu hay sai ({wrongIds.length} câu)</option>
              {bank.chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title} ({ch.count} câu)
                </option>
              ))}
            </select>

            {studyMode === 'quiz' && (
              <button
                onClick={() => setShowMobilePalette(true)}
                className="btn btn-outline mobile-palette-btn"
                style={{ padding: '10px 12px', fontSize: '13px', flexShrink: 0 }}
              >
                <LayoutGrid size={16} color="var(--primary)" />
                <span>
                  {currentIdx + 1}/{activeQuestions.length}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Column 1: Chapter List Sidebar */}
        <aside className="card chapters-sidebar" style={{ padding: '16px' }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '10px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <BookOpen size={15} />
            Chọn nội dung ôn tập
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <button
              onClick={() => handleSwitchScope(0)}
              className={`chapter-btn ${selectedScope === 0 ? 'active' : ''}`}
            >
              <span>📚 Tất cả 7 chương</span>
              <span style={{ fontSize: '12px', opacity: 0.8 }}>{bank.total}</span>
            </button>

            <button
              onClick={() => handleSwitchScope(-1)}
              className={`chapter-btn ${selectedScope === -1 ? 'active' : ''}`}
              style={{
                color: selectedScope === -1 ? 'var(--danger)' : wrongIds.length > 0 ? 'var(--danger)' : undefined,
                background: selectedScope === -1 ? 'var(--danger-bg)' : undefined,
                borderColor: selectedScope === -1 ? 'var(--danger-border)' : undefined
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Flame size={15} />
                Câu hay sai (Ôn lại)
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  background: wrongIds.length > 0 ? 'var(--danger)' : 'var(--border)',
                  color: wrongIds.length > 0 ? '#ffffff' : 'var(--text-muted)',
                  padding: '2px 7px',
                  borderRadius: '10px'
                }}
              >
                {wrongIds.length}
              </span>
            </button>

            <div style={{ height: '1px', background: 'var(--border)', margin: '6px 0' }} />

            {bank.chapters.map((ch) => {
              const chQuestions = bank.questions.filter((q) => q.chapter === ch.id);
              const chDone = chQuestions.filter((q) => answers[q.id]?.isCorrect).length;
              return (
                <button
                  key={ch.id}
                  onClick={() => handleSwitchScope(ch.id)}
                  className={`chapter-btn ${selectedScope === ch.id ? 'active' : ''}`}
                >
                  <span style={{ lineHeight: 1.35 }}>{ch.title}</span>
                  <span style={{ fontSize: '11px', flexShrink: 0, opacity: 0.85 }}>
                    {chDone}/{ch.count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Column 2: Main Quiz / Review Stage */}
        <main>
          {studyMode === 'quiz' ? (
            <>
              {/* Toolbar above question */}
              <div
                className="card"
                style={{
                  padding: '12px 16px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={autoNextOnCorrect}
                      onChange={(e) => setAutoNextOnCorrect(e.target.checked)}
                      style={{ accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                    />
                    <Zap size={15} color="var(--primary)" />
                    Tự sang câu mới khi đúng
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', width: '100%' }}>
                  {wrongIds.length > 0 && (
                    <button
                      onClick={handleRetryWrongOnly}
                      className="btn btn-danger-soft"
                      style={{ padding: '7px 12px', fontSize: '13px' }}
                      title="Chỉ làm lại những câu đã trả lời sai, giữ nguyên kết quả các câu đúng"
                    >
                      <RotateCcw size={15} />
                      Làm lại chỉ {wrongIds.length} câu sai
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShuffled(!shuffled);
                      setShuffleSeed((s) => s + 1);
                      setCurrentIdx(0);
                    }}
                    className={`btn ${shuffled ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '7px 12px', fontSize: '13px' }}
                    title="Trộn thứ tự câu hỏi (giữ nguyên A/B/C/D để không lỗi câu Cả A,B,C)"
                  >
                    <Shuffle size={15} />
                    {shuffled ? 'Đang trộn câu' : 'Trộn câu hỏi'}
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                    <button
                      onClick={handleResetScope}
                      className="btn btn-outline"
                      style={{ padding: '7px 12px', fontSize: '13px' }}
                      title="Làm lại các câu trong phần này"
                    >
                      <RotateCcw size={15} />
                      Làm lại phần này
                    </button>

                    <button
                      onClick={goNext}
                      disabled={currentIdx + 1 >= activeQuestions.length}
                      className="btn btn-primary"
                      style={{
                        padding: '7px 14px',
                        fontSize: '13px',
                        opacity: currentIdx + 1 >= activeQuestions.length ? 0.5 : 1
                      }}
                      title="Chuyển sang câu tiếp theo (vị trí cố định)"
                    >
                      Câu tiếp theo
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Question Area */}
              {!currentQuestion ? (
                <div className="card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                  <Sparkles size={44} color="var(--success)" style={{ margin: '0 auto 12px' }} />
                  <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>
                    {selectedScope === -1
                      ? 'Tuyệt vời! Hiện không có câu nào làm sai!'
                      : 'Không có câu hỏi nào trong mục này.'}
                  </h2>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
                    {selectedScope === -1
                      ? 'Mỗi khi bạn chọn nhầm câu nào ở các chương, câu đó sẽ tự động xuất hiện tại đây để bạn ôn lại.'
                      : 'Hãy chọn một chương ở danh sách bên cạnh để bắt đầu.'}
                  </p>
                  {selectedScope === -1 && (
                    <button onClick={() => handleSwitchScope(1)} className="btn btn-primary">
                      Quay về Chương 1 ôn tiếp
                    </button>
                  )}
                </div>
              ) : (
                <div className="card" style={{ padding: '24px' }}>
                  {/* Question Meta Header */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      marginBottom: '14px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          background: 'var(--primary)',
                          color: '#ffffff',
                          padding: '4px 10px',
                          borderRadius: '8px'
                        }}
                      >
                        Câu {currentIdx + 1} / {activeQuestions.length}
                      </span>
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: 'var(--primary)',
                          background: 'var(--primary-soft)',
                          padding: '4px 10px',
                          borderRadius: '8px'
                        }}
                      >
                        {currentQuestion.chapterTitle} · Câu gốc #{currentQuestion.num}
                      </span>
                    </div>

                    {currentAnswer && (
                      <button
                        onClick={handleRetrySingle}
                        className="btn btn-outline"
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                      >
                        <RotateCcw size={13} />
                        Thử lại câu này
                      </button>
                    )}
                  </div>

                  {/* Question Prompt */}
                  <h2
                    style={{
                      fontSize: '18.5px',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      lineHeight: 1.55,
                      marginBottom: '20px',
                      whiteSpace: 'pre-line'
                    }}
                  >
                    {currentQuestion.question}
                  </h2>

                  {/* Options List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {currentQuestion.options.map((opt, idx) => {
                      let stateClass = '';
                      if (currentAnswer) {
                        if (idx === currentQuestion.correctIndex) {
                          stateClass = 'correct';
                        } else if (idx === currentAnswer.selectedIndex && !currentAnswer.isCorrect) {
                          stateClass = 'wrong';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          onClick={() => handleSelectOption(idx)}
                          disabled={Boolean(currentAnswer)}
                          className={`option-btn ${stateClass}`}
                        >
                          <span className="option-badge">{opt.letter}</span>
                          <span style={{ flex: 1, paddingTop: '3px' }}>{opt.text}</span>
                          {currentAnswer && idx === currentQuestion.correctIndex && (
                            <CheckCircle2 size={22} color="var(--success)" style={{ flexShrink: 0, marginTop: '4px' }} />
                          )}
                          {currentAnswer &&
                            idx === currentAnswer.selectedIndex &&
                            !currentAnswer.isCorrect && (
                              <XCircle size={22} color="var(--danger)" style={{ flexShrink: 0, marginTop: '4px' }} />
                            )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Instant Feedback & Explanation */}
                  {currentAnswer && (
                    <div
                      className={`explanation-card ${
                        currentAnswer.isCorrect ? 'is-correct' : 'is-wrong'
                      }`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontWeight: 800,
                          fontSize: '15px',
                          color: currentAnswer.isCorrect ? 'var(--success)' : 'var(--danger)',
                          marginBottom: '8px'
                        }}
                      >
                        {currentAnswer.isCorrect ? (
                          <>
                            <CheckCircle2 size={20} />
                            Chính xác! Ghi nhớ tốt lắm 🎉
                          </>
                        ) : (
                          <>
                            <Lightbulb size={20} color="var(--warning)" />
                            <span style={{ color: 'var(--warning)' }}>
                              Chưa đúng rồi! Hãy nhớ kỹ đáp án đúng là{' '}
                              {currentQuestion.options[currentQuestion.correctIndex]?.letter}:
                            </span>
                          </>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize: '14.5px',
                          color: 'var(--text-primary)',
                          lineHeight: 1.65,
                          whiteSpace: 'pre-line'
                        }}
                      >
                        {currentQuestion.explanation}
                      </div>

                      <div
                        style={{
                          marginTop: '14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          gap: '10px',
                          flexWrap: 'wrap'
                        }}
                      >
                        {currentIdx + 1 < activeQuestions.length ? (
                          <button
                            onClick={goNext}
                            className="btn btn-primary"
                            style={{ padding: '10px 20px', fontSize: '14.5px' }}
                          >
                            {currentAnswer.isCorrect
                              ? 'Sang câu tiếp theo'
                              : 'Đã hiểu, sang câu tiếp theo'}
                            <ChevronRight size={18} />
                          </button>
                        ) : (
                          wrongIds.length > 0 && (
                            <button
                              onClick={handleRetryWrongOnly}
                              className="btn btn-danger-soft"
                              style={{ padding: '10px 18px', fontSize: '14px' }}
                            >
                              <RotateCcw size={16} />
                              Làm lại chỉ {wrongIds.length} câu đã sai
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {/* Footer Next / Prev Controls */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      marginTop: '22px',
                      paddingTop: '16px',
                      borderTop: '1px solid var(--border)'
                    }}
                  >
                    <button
                      onClick={goPrev}
                      disabled={currentIdx === 0}
                      className="btn btn-outline"
                      style={{ opacity: currentIdx === 0 ? 0.5 : 1 }}
                    >
                      <ChevronLeft size={18} />
                      Câu trước
                    </button>

                    <span className="kb-hint" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Phím tắt: A/B/C/D chọn · Enter / → sang câu
                    </span>

                    <button
                      onClick={goNext}
                      disabled={currentIdx + 1 >= activeQuestions.length}
                      className="btn btn-primary"
                      style={{ opacity: currentIdx + 1 >= activeQuestions.length ? 0.5 : 1 }}
                    >
                      {currentAnswer && !currentAnswer.isCorrect
                        ? 'Đã hiểu, câu tiếp theo'
                        : 'Câu tiếp theo'}
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* REVIEW / FLASH STUDY CHEAT-SHEET MODE */
            <div className="card" style={{ padding: '20px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  marginBottom: '18px',
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <h2 style={{ fontSize: '18px', fontWeight: 800 }}>
                    👀 Chế độ Đọc Lướt Đáp Án Để Thuộc ({activeQuestions.length} câu)
                  </h2>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Hiển thị sẵn đáp án chuẩn được tô xanh để bạn đọc thuộc nhanh trước giờ thi
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: '1 1 280px', justifyContent: 'flex-end' }}>
                  {wrongIds.length > 0 && (
                    <button
                      onClick={handleRetryWrongOnly}
                      className="btn btn-danger-soft"
                      style={{ padding: '9px 14px', fontSize: '13.5px' }}
                    >
                      <RotateCcw size={15} />
                      Làm lại chỉ {wrongIds.length} câu sai
                    </button>
                  )}

                  <div style={{ position: 'relative', minWidth: '220px', flex: '1 1 220px', maxWidth: '320px' }}>
                    <Search
                      size={16}
                      color="var(--text-muted)"
                      style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm câu hỏi theo từ khóa..."
                      style={{
                        width: '100%',
                        padding: '9px 12px 9px 36px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--border)',
                        background: 'var(--bg-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '13.5px',
                        outline: 'none'
                      }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {activeQuestions.map((q, idx) => {
                  const correctOpt = q.options[q.correctIndex];
                  return (
                    <div
                      key={q.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: '12px',
                        padding: '16px',
                        background: 'var(--bg-subtle)'
                      }}
                    >
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--primary)', marginBottom: '6px' }}>
                        #{idx + 1} · {q.chapterTitle} (Câu gốc {q.num})
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '10px', whiteSpace: 'pre-line' }}>
                        {q.question}
                      </div>
                      <div
                        style={{
                          background: 'var(--success-bg)',
                          border: '1px solid var(--success-border)',
                          borderRadius: '10px',
                          padding: '10px 14px',
                          fontSize: '14px',
                          fontWeight: 700,
                          color: 'var(--success)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px'
                        }}
                      >
                        <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>
                          Đáp án đúng: {correctOpt.letter}. {correctOpt.text}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>

        {/* Column 3: Azota Question Palette & Progress */}
        {studyMode === 'quiz' && (
          <aside className="card desktop-palette" style={{ padding: '18px', position: 'sticky', top: '82px' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '12px', color: 'var(--text-primary)' }}>
              📋 Bảng Câu Hỏi (Kiểu Azota)
            </div>

            {/* Stats Summary Pills */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '8px',
                marginBottom: '14px',
                textAlign: 'center'
              }}
            >
              <div style={{ background: 'var(--success-bg)', borderRadius: '10px', padding: '8px 4px' }}>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--success)' }}>
                  {scopeStats.correct}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--success)' }}>Đúng</div>
              </div>
              <div style={{ background: 'var(--danger-bg)', borderRadius: '10px', padding: '8px 4px' }}>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--danger)' }}>
                  {scopeStats.wrong}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--danger)' }}>Sai</div>
              </div>
              <div style={{ background: 'var(--bg-subtle)', borderRadius: '10px', padding: '8px 4px' }}>
                <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-secondary)' }}>
                  {scopeStats.remaining}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>Chưa làm</div>
              </div>
            </div>

            {/* Question Grid */}
            <div className="palette-grid">
              {activeQuestions.map((q, idx) => {
                const ans = answers[q.id];
                let cls = 'palette-item';
                if (idx === currentIdx) cls += ' current';
                if (ans) {
                  cls += ans.isCorrect ? ' done-correct' : ' done-wrong';
                }
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIdx(idx)}
                    className={cls}
                    title={`Câu ${idx + 1} (Câu gốc ${q.num})`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {wrongIds.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
                {selectedScope !== -1 && (
                  <button
                    onClick={() => handleSwitchScope(-1)}
                    className="btn btn-outline"
                    style={{ width: '100%', fontSize: '13px' }}
                  >
                    <Flame size={16} color="var(--danger)" />
                    Xem lại {wrongIds.length} câu làm sai
                  </button>
                )}
                <button
                  onClick={handleRetryWrongOnly}
                  className="btn btn-danger-soft"
                  style={{ width: '100%', fontSize: '13px' }}
                >
                  <RotateCcw size={16} />
                  Làm lại chỉ {wrongIds.length} câu đã sai
                </button>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile Question Palette Drawer */}
      {showMobilePalette && studyMode === 'quiz' && (
        <div className="mobile-drawer-overlay" onClick={() => setShowMobilePalette(false)}>
          <div className="mobile-drawer-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '15px', fontWeight: 800 }}>📋 Bảng Câu Hỏi ({activeQuestions.length} câu)</span>
              <button
                onClick={() => setShowMobilePalette(false)}
                className="btn btn-outline"
                style={{ padding: '6px' }}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '8px',
                marginBottom: '14px',
                textAlign: 'center'
              }}
            >
              <div style={{ background: 'var(--success-bg)', borderRadius: '10px', padding: '6px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--success)' }}>{scopeStats.correct}</div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--success)' }}>Đúng</div>
              </div>
              <div style={{ background: 'var(--danger-bg)', borderRadius: '10px', padding: '6px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--danger)' }}>{scopeStats.wrong}</div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--danger)' }}>Sai</div>
              </div>
              <div style={{ background: 'var(--bg-subtle)', borderRadius: '10px', padding: '6px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-secondary)' }}>{scopeStats.remaining}</div>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>Chưa làm</div>
              </div>
            </div>

            <div className="palette-grid" style={{ maxHeight: '45vh' }}>
              {activeQuestions.map((q, idx) => {
                const ans = answers[q.id];
                let cls = 'palette-item';
                if (idx === currentIdx) cls += ' current';
                if (ans) cls += ans.isCorrect ? ' done-correct' : ' done-wrong';
                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      setCurrentIdx(idx);
                      setShowMobilePalette(false);
                    }}
                    className={cls}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {wrongIds.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
                <button
                  onClick={handleRetryWrongOnly}
                  className="btn btn-danger-soft"
                  style={{ width: '100%', fontSize: '13.5px' }}
                >
                  <RotateCcw size={16} />
                  Làm lại chỉ {wrongIds.length} câu đã sai
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
