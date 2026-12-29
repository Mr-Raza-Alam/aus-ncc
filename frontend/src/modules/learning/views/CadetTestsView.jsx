import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import learningApi from '../services/learningApi';
import Loader from '../../../components/Loader/Loader';
import Pagination from '../../../components/Pagination/Pagination';
import { formatDateTimeIST } from '../../../shared/utils/dateTime';
import {
  CANONICAL_SUBJECTS,
  resolveTestScope,
  buildMockSetMap,
  getCadetTestDisplay,
  cleanTestTitle,
} from '../utils/testDisplay';
import './CadetTestsView.css';

const PAGE_SIZE = 10;

function formatTimer(totalSec) {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateTime(dt) {
  return formatDateTimeIST(dt, null);
}

function cleanTitle(str = '') {
  return cleanTestTitle(str);
}

function getScheduleState(schedule = {}) {
  const now = Date.now();
  const start = schedule?.startDate ? new Date(schedule.startDate).getTime() : null;
  const end = schedule?.endDate ? new Date(schedule.endDate).getTime() : null;
  if (start && now < start) return 'upcoming';
  if (end && now > end) return 'closed';
  return 'live';
}

function isMockType(type) {
  return type === 'mock' || type === 'mock_test';
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function CadetTestsView({ onExamActiveChange = null } = {}) {
  const [subTab, setSubTab] = useState('assessment'); // 'assessment' | 'mock' | 'results'
  const [mockSubjectFilter, setMockSubjectFilter] = useState('ALL');
  const [mockStatusFilter, setMockStatusFilter] = useState('ALL'); // 'ALL' | 'NOT_ATTEMPTED' | 'ATTEMPTED'
  const [mockSearch, setMockSearch] = useState('');
  const [mockPage, setMockPage] = useState(1);
  const [assessmentPage, setAssessmentPage] = useState(1);
  const [resultsTypeFilter, setResultsTypeFilter] = useState('ALL'); // 'ALL' | 'ASSESSMENT' | 'MOCK'
  const [resultsPage, setResultsPage] = useState(1);
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const [showClearMockModal, setShowClearMockModal] = useState(false);
  const [clearingMocks, setClearingMocks] = useState(false);
  const [infoNotice, setInfoNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [assessments, setAssessments] = useState([]);
  const [mocks, setMocks] = useState([]);
  const [submissions, setSubmissions] = useState([]);

  // Instructions phase state
  const [pendingTest, setPendingTest] = useState(null);
  const [agreedInstructions, setAgreedInstructions] = useState(false);

  // Active exam state
  const [activeTest, setActiveTest] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [slideKey, setSlideKey] = useState(0);
  const [answers, setAnswers] = useState({});
  const [skippedSet, setSkippedSet] = useState(() => new Set());
  const [visitedSet, setVisitedSet] = useState(() => new Set([0]));
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);
  const autoSubmittedRef = useRef(false);

  // Review state
  const [reviewSubmission, setReviewSubmission] = useState(null);
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all' | 'wrong' | 'skipped' | 'correct'
  const [explanations, setExplanations] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [testsRes, subsRes] = await Promise.all([
        learningApi.getCadetTests(),
        learningApi.getMySubmissions(),
      ]);
      if (testsRes?.success) {
        setAssessments(testsRes.data?.assessments || []);
        setMocks(testsRes.data?.mocks || []);
      }
      if (subsRes?.success) {
        setSubmissions(subsRes.data || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load tests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!onExamActiveChange) return undefined;
    onExamActiveChange(Boolean(activeTest));
    return () => onExamActiveChange(false);
  }, [activeTest, onExamActiveChange]);

  const mockSetMap = useMemo(() => buildMockSetMap(mocks), [mocks]);

  const toggleExpandRow = (key) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Strict individual NCC subject options (never "Modular Cluster: ...")
  const mockSubjectOptions = useMemo(() => {
    const presentCodes = new Set();
    mocks.forEach((m) => {
      const scope = resolveTestScope(m);
      scope.codes.forEach((c) => presentCodes.add(c));
    });
    return CANONICAL_SUBJECTS.filter((s) => presentCodes.has(s.code));
  }, [mocks]);

  const filteredMocks = useMemo(() => {
    const q = mockSearch.trim().toLowerCase();
    return mocks.filter((m) => {
      const scope = resolveTestScope(m);
      if (mockSubjectFilter !== 'ALL' && !scope.codes.includes(mockSubjectFilter)) {
        return false;
      }
      const attempts = m.attemptCount || 0;
      if (mockStatusFilter === 'ATTEMPTED' && attempts === 0) return false;
      if (mockStatusFilter === 'NOT_ATTEMPTED' && attempts > 0) return false;
      if (q) {
        const hay = `${m.title || ''} ${scope.names.join(' ')} ${scope.mode === 'full' ? 'full syllabus' : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mocks, mockSubjectFilter, mockStatusFilter, mockSearch]);

  const renderTestCell = (item, keyPrefix) => {
    const disp = getCadetTestDisplay(item, mockSetMap);
    if (disp.mode === 'full') {
      return <div className="ct-mock-title">Full Syllabus</div>;
    }
    if (disp.mode === 'cluster') {
      const key = `${keyPrefix}-${item._id}`;
      const isOpen = expandedRows.has(key);
      return (
        <div>
          <button
            type="button"
            className="ct-cluster-toggle"
            onClick={() => toggleExpandRow(key)}
            aria-expanded={isOpen}
          >
            <span>{disp.label}</span>
            <span className="ct-cluster-caret">{isOpen ? '▴' : '▾'}</span>
          </button>
          {isOpen && (
            <div className="ct-cluster-list">
              {disp.names.join(', ')}
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="ct-mock-title">
        {disp.label}
        {disp.setTag && <span className="ct-mock-set-tag"> · {disp.setTag}</span>}
      </div>
    );
  };

  const pagedAssessments = useMemo(() => {
    const start = (assessmentPage - 1) * PAGE_SIZE;
    return assessments.slice(start, start + PAGE_SIZE);
  }, [assessments, assessmentPage]);

  const pagedMocks = useMemo(() => {
    const start = (mockPage - 1) * PAGE_SIZE;
    return filteredMocks.slice(start, start + PAGE_SIZE);
  }, [filteredMocks, mockPage]);

  const filteredSubmissions = useMemo(() => {
    if (resultsTypeFilter === 'ALL') return submissions;
    return submissions.filter((s) => {
      const isMock = isMockType(s.testType);
      return resultsTypeFilter === 'MOCK' ? isMock : !isMock;
    });
  }, [submissions, resultsTypeFilter]);

  const pagedSubmissions = useMemo(() => {
    const start = (resultsPage - 1) * PAGE_SIZE;
    return filteredSubmissions.slice(start, start + PAGE_SIZE);
  }, [filteredSubmissions, resultsPage]);

  useEffect(() => {
    setMockPage(1);
  }, [mockSubjectFilter, mockStatusFilter, mockSearch]);

  const mockSubmissionCount = useMemo(
    () => submissions.filter((s) => isMockType(s.testType)).length,
    [submissions]
  );

  const handleClearMockHistory = async () => {
    setClearingMocks(true);
    setError('');
    setInfoNotice('');
    try {
      const res = await learningApi.clearMyMockSubmissions();
      setShowClearMockModal(false);
      setResultsPage(1);
      await loadData();
      setInfoNotice(res?.message || 'Mock test history cleared.');
    } catch (err) {
      setError(err.message || 'Could not clear mock test history.');
    } finally {
      setClearingMocks(false);
    }
  };

  useEffect(() => {
    setResultsPage(1);
  }, [resultsTypeFilter]);

  // Countdown timer when taking a test
  useEffect(() => {
    if (!activeTest) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeTest]);

  // Track tab switches during live exam
  useEffect(() => {
    if (!activeTest) return undefined;
    const onVis = () => {
      if (document.hidden) setTabSwitches((c) => c + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [activeTest]);

  const executeSubmit = useCallback(
    async (reason = 'cadet_submit') => {
      if (!activeTest || submitting) return;
      setSubmitting(true);
      setShowSubmitModal(false);
      setError('');
      try {
        const formattedAnswers = activeTest.questions.map((q) => {
          const key = String(q.questionId || q._id);
          return { questionId: key, selectedOption: answers[key] || null };
        });

        await learningApi.submitTestAttempt(activeTest._id, {
          answers: formattedAnswers,
          tabSwitchCount: tabSwitches,
          submissionReason: reason,
        });

        const [testsRes, subsRes] = await Promise.all([
          learningApi.getCadetTests(),
          learningApi.getMySubmissions(),
        ]);
        const freshSubs = subsRes?.data || [];
        if (testsRes?.success) {
          setAssessments(testsRes.data?.assessments || []);
          setMocks(testsRes.data?.mocks || []);
        }
        setSubmissions(freshSubs);

        const justSubmitted =
          freshSubs.find((s) => String(s.testId) === String(activeTest._id)) || freshSubs[0];
        setActiveTest(null);
        setAnswers({});
        setSkippedSet(new Set());
        setVisitedSet(new Set([0]));
        setTabSwitches(0);
        autoSubmittedRef.current = false;

        if (justSubmitted) {
          setExplanations({});
          setReviewSubmission(justSubmitted);
          setSubTab('results');
        }
      } catch (err) {
        setError(err.message || 'Failed to submit test.');
      } finally {
        setSubmitting(false);
      }
    },
    [activeTest, answers, submitting, tabSwitches]
  );

  // Auto-submit when timer expires
  useEffect(() => {
    const autoOnExpiry = activeTest?.antiCheat?.autoSubmitOnExpiry !== false;
    if (activeTest && autoOnExpiry && secondsLeft === 0 && !autoSubmittedRef.current && !submitting) {
      autoSubmittedRef.current = true;
      executeSubmit('timer_expired');
    }
  }, [activeTest, secondsLeft, submitting, executeSubmit]);

  // Step 1: Load full test and open common Instructions Page
  const handleOpenInstructions = async (testSummary) => {
    setError('');
    try {
      const res = await learningApi.getCadetTestById(testSummary._id);
      const fullTest = res?.data;
      if (!fullTest || !Array.isArray(fullTest.questions) || fullTest.questions.length === 0) {
        setError('This test has no questions yet.');
        return;
      }
      setReviewSubmission(null);
      setAgreedInstructions(false);
      setPendingTest(fullTest);
    } catch (err) {
      setError(err.message || 'Unable to open test instructions.');
    }
  };

  // Step 2: Launch live exam from Instructions Page (with optional shuffling)
  const handleBeginLiveTest = () => {
    if (!pendingTest || !agreedInstructions) return;
    let qs = [...(pendingTest.questions || [])];
    if (pendingTest.antiCheat?.shuffleQuestions) {
      qs = shuffleArray(qs);
    }
    if (pendingTest.antiCheat?.shuffleOptions) {
      qs = qs.map((q) => ({
        ...q,
        options: Array.isArray(q.options) ? shuffleArray(q.options) : [],
      }));
    }

    autoSubmittedRef.current = false;
    setActiveTest({ ...pendingTest, questions: qs });
    setPendingTest(null);
    setAgreedInstructions(false);
    setCurrentIdx(0);
    setSlideKey((k) => k + 1);
    setAnswers({});
    setSkippedSet(new Set());
    setVisitedSet(new Set([0]));
    setShowSubmitModal(false);
    setTabSwitches(0);
    setSecondsLeft((pendingTest.durationMinutes || 30) * 60);
  };

  const jumpToQuestion = (idx) => {
    if (!activeTest) return;
    const total = activeTest.questions.length;
    if (idx < 0 || idx >= total) return;
    setVisitedSet((prev) => {
      const next = new Set(prev);
      next.add(currentIdx);
      next.add(idx);
      return next;
    });
    setCurrentIdx(idx);
    setSlideKey((k) => k + 1);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSkipQuestion = () => {
    if (!activeTest) return;
    const currentQ = activeTest.questions[currentIdx];
    const qKey = String(currentQ.questionId || currentQ._id);
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    setSkippedSet((prev) => {
      const next = new Set(prev);
      next.add(currentIdx);
      return next;
    });
    if (currentIdx < activeTest.questions.length - 1) {
      jumpToQuestion(currentIdx + 1);
    }
  };

  const handleSelectOption = (qKey, optId) => {
    setAnswers((prev) => ({ ...prev, [qKey]: optId }));
    setSkippedSet((prev) => {
      if (!prev.has(currentIdx)) return prev;
      const next = new Set(prev);
      next.delete(currentIdx);
      return next;
    });
  };

  const handleOpenReviewByTest = (testId) => {
    const found = submissions.find((s) => String(s.testId) === String(testId));
    if (found) {
      setExplanations({});
      setReviewSubmission(found);
      setSubTab('results');
    }
  };

  const handleAskSarthiAi = async (q, key, selectedOption) => {
    setExplanations((prev) => ({ ...prev, [key]: { loading: true, text: '', error: '' } }));
    try {
      const res = await learningApi.explainQuestion({
        questionText: q.questionText,
        options: q.options || [],
        correctOption: q.correctOption,
        selectedOption,
        subjectName: q.subjectName || '',
      });
      setExplanations((prev) => ({
        ...prev,
        [key]: { loading: false, text: res?.data?.explanation || 'No explanation returned.', error: '' },
      }));
    } catch (err) {
      setExplanations((prev) => ({
        ...prev,
        [key]: { loading: false, text: '', error: err.message || 'Sarthi AI is unavailable right now.' },
      }));
    }
  };

  // Compute palette status for any index
  const getPaletteStatus = (idx) => {
    const q = activeTest?.questions?.[idx];
    if (!q) return 'unvisited';
    const qKey = String(q.questionId || q._id);
    if (answers[qKey]) return 'answered';
    if (skippedSet.has(idx)) return 'skipped';
    if (visitedSet.has(idx)) return 'not-attempted';
    return 'unvisited';
  };

  const getExamCounts = () => {
    const qs = activeTest?.questions || [];
    let answered = 0;
    let skipped = 0;
    let notAttempted = 0;
    let unvisited = 0;
    qs.forEach((_, idx) => {
      const st = getPaletteStatus(idx);
      if (st === 'answered') answered += 1;
      else if (st === 'skipped') skipped += 1;
      else if (st === 'not-attempted') notAttempted += 1;
      else unvisited += 1;
    });
    return { answered, skipped, notAttempted, unvisited };
  };

  // ── Phase 2: Common Instructions Page ────────────────────────────────
  if (pendingTest) {
    const isMock = isMockType(pendingTest.type);
    const ac = pendingTest.antiCheat || {};
    const shuffleNote =
      ac.shuffleQuestions && ac.shuffleOptions
        ? 'Questions and answer options are shuffled for each attempt.'
        : ac.shuffleQuestions
        ? 'Questions are shuffled for each attempt.'
        : ac.shuffleOptions
        ? 'Answer options are shuffled for each attempt.'
        : '';

    return (
      <div className="ct-instr-wrap">
        <div className="ct-instr-header">
          <h2 className="ct-instr-title">Instructions</h2>
          <p className="ct-instr-sub">Read carefully before starting the test.</p>
          <div className="ct-instr-testname">{cleanTitle(pendingTest.title)}</div>
        </div>

        <div className="ct-instr-summary">
          <div className="ct-instr-stat">
            <span>Questions</span>
            <strong>{pendingTest.questions?.length || 0} MCQs</strong>
          </div>
          <div className="ct-instr-stat">
            <span>Duration</span>
            <strong>{pendingTest.durationMinutes || 30} mins</strong>
          </div>
          <div className="ct-instr-stat">
            <span>Attempts</span>
            <strong>{isMock ? 'Unlimited' : '1 Only'}</strong>
          </div>
        </div>

        <ol className="ct-instr-list">
          <li>
            <strong>Timer &amp; Submission:</strong> The global timer stays pinned at the top center
            {ac.autoSubmitOnExpiry !== false ? ' and the test auto-submits when time reaches 00:00.' : '.'}
          </li>
          <li>
            <strong>Question Navigation:</strong> Use the bottom circular Question Palette to jump to any question anytime (<strong>Grey</strong>: Not Visited, <strong>Green</strong>: Answered, <strong>Amber</strong>: Skipped, <strong>Red</strong>: Not Attempted).
          </li>
          {shuffleNote && (
            <li>
              <strong>Randomization:</strong> {shuffleNote}
            </li>
          )}
          <li>
            <strong>Device Readiness (Recommended):</strong> Keep your device charged to <strong>at least 50%</strong> and maintain a stable internet connection.
          </li>
          <li>
            <strong>Avoid Interruptions:</strong> Turn on <strong>DND (Do Not Disturb)</strong> mode before starting and <strong>ignore all incoming calls or notifications</strong> during the test.
          </li>
          {isMock ? (
            <li>
              <strong>Practice Mode:</strong> Unlimited attempts with no tab-switch penalty. Click <strong>Explain with Sarthi AI</strong> on wrong answers after submitting.
            </li>
          ) : (
            <>
              <li className="ct-instr-warn">
                <strong>Warning:</strong> Do not engage in any <strong>unfair practices or malpractice</strong> (switching tabs, minimizing the browser, or opening other apps). Violations are logged for CTO review.
              </li>
              <li>
                <strong>Single Attempt Only:</strong> Once submitted, you cannot re-attempt this assessment.
              </li>
            </>
          )}
        </ol>

        <label className="ct-instr-agree">
          <input
            type="checkbox"
            checked={agreedInstructions}
            onChange={(e) => setAgreedInstructions(e.target.checked)}
          />
          <span>I have read and agree to follow all instructions above.</span>
        </label>

        <div className="ct-instr-actions">
          {isMock && (
            <button
              type="button"
              className="ct-btn ct-btn-outline"
              onClick={() => {
                setPendingTest(null);
                setAgreedInstructions(false);
              }}
            >
              Cancel
            </button>
          )}
          {agreedInstructions && (
            <button
              type="button"
              className="ct-btn ct-btn-primary ct-btn-lg"
              onClick={handleBeginLiveTest}
            >
              Start Now →
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Phase 3: Live Exam Taking Screen (Unboxed + Fixed Top Timer & Bottom Palette) ──
  if (activeTest) {
    const questions = activeTest.questions || [];
    const currentQ = questions[currentIdx];
    const qKey = String(currentQ.questionId || currentQ._id);
    const chosenOpt = answers[qKey] || '';
    const isLast = currentIdx === questions.length - 1;
    const isUrgent = secondsLeft <= 120;
    const stCounts = getExamCounts();

    return (
      <div className="ct-live-wrap">
        {/* Sticky Top-Center Global Timer */}
        <div className="ct-live-timer-bar">
          <span className="ct-live-subj">{currentQ.subjectName || 'NCC'}</span>
          <div className={`ct-live-timer-pill ${isUrgent ? 'urgent' : ''}`}>
            {formatTimer(secondsLeft)}
          </div>
          <span className="ct-live-qcount">
            Q{currentIdx + 1} / {questions.length}
          </span>
        </div>

        {error && <div className="ct-alert ct-alert-error">{error}</div>}

        {/* Unboxed Question & Options with subtle 160ms horizontal slide */}
        <div key={slideKey} className="ct-live-question ct-slide-next">
          <div className="ct-live-qlabel">
            Question {currentIdx + 1} of {questions.length}
          </div>
          <p className="ct-live-qtext">{currentQ.questionText}</p>

          <div className="ct-live-options">
            {(currentQ.options || []).map((opt, idx) => {
              const selected = chosenOpt === opt.id;
              const displayLetter = String.fromCharCode(65 + idx);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`ct-live-option ${selected ? 'selected' : ''}`}
                  onClick={() => handleSelectOption(qKey, opt.id)}
                >
                  <span className="ct-live-opt-badge">{displayLetter}</span>
                  <span className="ct-live-opt-text">{opt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="ct-live-actions">
            <button
              type="button"
              className="ct-btn ct-btn-skip"
              onClick={handleSkipQuestion}
            >
              Skip
            </button>

            {isLast ? (
              <button
                type="button"
                className="ct-btn ct-btn-submit"
                disabled={submitting}
                onClick={() => setShowSubmitModal(true)}
              >
                {submitting ? 'Submitting…' : 'Submit Test'}
              </button>
            ) : (
              <button
                type="button"
                className="ct-btn ct-btn-primary"
                onClick={() => jumpToQuestion(currentIdx + 1)}
              >
                Next →
              </button>
            )}
          </div>
        </div>

        {/* Bottom Fixed Circular Question Palette (4 Colors) */}
        <div className="ct-bottom-palette">
          <div className="ct-palette-circles">
            {questions.map((q, idx) => {
              const st = getPaletteStatus(idx);
              const isCur = idx === currentIdx;
              return (
                <button
                  key={String(q.questionId || q._id)}
                  type="button"
                  className={`ct-circle-btn ${st} ${isCur ? 'current' : ''}`}
                  onClick={() => jumpToQuestion(idx)}
                  title={`Question ${idx + 1}: ${st}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="ct-circle-legend">
            <span><i className="ldot unvisited" /> Not Visited ({stCounts.unvisited})</span>
            <span><i className="ldot answered" /> Answered ({stCounts.answered})</span>
            <span><i className="ldot skipped" /> Skipped ({stCounts.skipped})</span>
            <span><i className="ldot not-attempted" /> Not Attempted ({stCounts.notAttempted})</span>
          </div>
        </div>

        {/* Phase 4: Submit Confirmation Modal */}
        {showSubmitModal && (
          <div className="ct-modal-backdrop">
            <div className="ct-modal-box">
              <h3 className="ct-modal-title">
                Submit {isMockType(activeTest.type) ? 'Mock Test' : 'Assessment Test'}?
              </h3>
              <p className="ct-modal-sub">
                {isMockType(activeTest.type)
                  ? 'You can review your answers immediately and retake anytime.'
                  : 'Once submitted, you cannot re-attempt this assessment.'}
              </p>
              <div className="ct-modal-stats">
                <div className="ct-mstat">
                  <span className="answered-txt">Answered</span>
                  <strong>{stCounts.answered}</strong>
                </div>
                <div className="ct-mstat">
                  <span className="skipped-txt">Skipped</span>
                  <strong>{stCounts.skipped}</strong>
                </div>
                <div className="ct-mstat">
                  <span className="notatt-txt">Not Attempted</span>
                  <strong>{stCounts.notAttempted + stCounts.unvisited}</strong>
                </div>
              </div>
              <div className="ct-modal-actions">
                <button
                  type="button"
                  className="ct-btn ct-btn-outline"
                  disabled={submitting}
                  onClick={() => setShowSubmitModal(false)}
                >
                  Return to Test
                </button>
                <button
                  type="button"
                  className="ct-btn ct-btn-primary"
                  disabled={submitting}
                  onClick={() => executeSubmit('cadet_submit')}
                >
                  {submitting ? 'Submitting…' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Phase 5: Result & Review Screen ──────────────────────────────────
  if (reviewSubmission) {
    const answerMap = new Map(
      (reviewSubmission.answers || []).map((a) => [String(a.questionId), a])
    );

    const allQuestions = reviewSubmission.questions || [];
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    const subjectStats = new Map();

    allQuestions.forEach((q) => {
      const k = String(q.questionId || q._id);
      const ans = answerMap.get(k);
      const selected = ans?.selectedOption || null;
      const isCorrect = Boolean(ans?.isCorrect);
      if (isCorrect) correctCount += 1;
      else if (selected) wrongCount += 1;
      else skippedCount += 1;

      const subj = q.subjectName || 'General';
      if (!subjectStats.has(subj)) subjectStats.set(subj, { correct: 0, total: 0 });
      const entry = subjectStats.get(subj);
      entry.total += 1;
      if (isCorrect) entry.correct += 1;
    });

    const filteredQuestions = allQuestions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const k = String(q.questionId || q._id);
        const ans = answerMap.get(k);
        const selected = ans?.selectedOption || null;
        const isCorrect = Boolean(ans?.isCorrect);
        if (reviewFilter === 'correct') return isCorrect;
        if (reviewFilter === 'wrong') return !isCorrect && Boolean(selected);
        if (reviewFilter === 'skipped') return !isCorrect && !selected;
        return true;
      });

    return (
      <div className="ct-container">
        <div className="ct-review-header">
          <button
            type="button"
            className="ct-btn ct-btn-outline"
            onClick={() => {
              setReviewSubmission(null);
              setReviewFilter('all');
            }}
          >
            ← Back to Results
          </button>
          <span className={`ct-status-pill ${reviewSubmission.isPassed ? 'pass' : 'fail'}`}>
            {reviewSubmission.isPassed ? 'Passed' : 'Needs Practice'}
          </span>
        </div>

        {/* Clean flat summary header (no heavy dark box or nested cards) */}
        <div className="ct-review-summary">
          <div className="ct-review-summary-top">
            <div>
              <h2 className="ct-review-title">{cleanTitle(reviewSubmission.testTitle)}</h2>
              <p className="ct-review-meta">
                {isMockType(reviewSubmission.testType) ? 'Mock Test' : 'Assessment Test'} ·{' '}
                {formatDateTime(reviewSubmission.submittedAt)}
              </p>
            </div>
            <div className="ct-review-score">
              <span className="ct-review-score-num">
                {reviewSubmission.totalScore}/{reviewSubmission.maxScore}
              </span>
              <span className="ct-review-score-pct">{reviewSubmission.percentage}%</span>
            </div>
          </div>

          <div className="ct-review-counts">
            <span className="ok">Correct: <strong>{correctCount}</strong></span>
            <span className="sep">·</span>
            <span className="bad">Wrong: <strong>{wrongCount}</strong></span>
            <span className="sep">·</span>
            <span className="skip">Skipped: <strong>{skippedCount}</strong></span>
          </div>

          {subjectStats.size > 1 && (
            <div className="ct-subject-inline">
              {[...subjectStats.entries()].map(([subj, st]) => {
                const pct = Math.round((st.correct / st.total) * 100);
                return (
                  <span key={subj} className="ct-subj-inline-item">
                    <span className={`ct-subj-dot ${pct < 60 ? 'weak' : 'strong'}`} />
                    {subj}: <strong>{st.correct}/{st.total}</strong>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Filter tabs: jump straight to Wrong / Skipped / Correct */}
        <div className="ct-review-tabs">
          {[
            { id: 'all', label: `All (${allQuestions.length})` },
            { id: 'wrong', label: `Wrong (${wrongCount})` },
            { id: 'skipped', label: `Skipped (${skippedCount})` },
            { id: 'correct', label: `Correct (${correctCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`ct-review-tab${reviewFilter === tab.id ? ' active' : ''}`}
              onClick={() => setReviewFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Divider-only open review list (zero nested boxes) */}
        <div className="ct-review-list">
          {filteredQuestions.length === 0 ? (
            <div className="ct-review-empty">No questions in this filter.</div>
          ) : (
            filteredQuestions.map(({ q, idx }) => {
              const k = String(q.questionId || q._id);
              const ans = answerMap.get(k);
              const selected = ans?.selectedOption || null;
              const isCorrect = Boolean(ans?.isCorrect);
              const expState = explanations[k];

              return (
                <div key={k} className="ct-review-row">
                  <div className="ct-review-qhead">
                    <div className="ct-review-qtext">
                      <span className="ct-review-qnum">Q{idx + 1}.</span> {q.questionText}
                    </div>
                    <span className={`ct-review-state ${isCorrect ? 'ok' : selected ? 'bad' : 'skip'}`}>
                      {isCorrect ? 'Correct' : selected ? 'Wrong' : 'Skipped'}
                    </span>
                  </div>

                  <div className="ct-review-options">
                    {(q.options || []).map((opt) => {
                      const isRightOpt = opt.id === q.correctOption;
                      const isChosenOpt = opt.id === selected;
                      const cls = isRightOpt ? 'opt-correct' : isChosenOpt ? 'opt-wrong' : '';
                      return (
                        <div key={opt.id} className={`ct-review-opt ${cls}`}>
                          <span className="ct-opt-letter">{opt.id}.</span>
                          <span className="ct-opt-text">{opt.text}</span>
                          {isRightOpt && <span className="ct-opt-tag ok">Correct</span>}
                          {!isRightOpt && isChosenOpt && <span className="ct-opt-tag bad">Your choice</span>}
                        </div>
                      );
                    })}
                  </div>

                  {!isCorrect && (
                    <div className="ct-ai-inline">
                      {!expState ? (
                        <button
                          type="button"
                          className="ct-btn-sarthi"
                          onClick={() => handleAskSarthiAi(q, k, selected)}
                        >
                          Explain with Sarthi AI
                        </button>
                      ) : expState.loading ? (
                        <span className="ct-ai-loading">Explaining…</span>
                      ) : expState.error ? (
                        <span className="ct-ai-error">{expState.error}</span>
                      ) : (
                        <div className="ct-ai-answer">
                          <strong>Sarthi AI:</strong> {expState.text}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ── Phase 1: Main Hub (Assessment / Mock / My Results) ───────────────
  if (loading) return <Loader text="Loading Tests & Assessments…" />;

  return (
    <div className="ct-container">
      <div className="ct-subtabs">
        <button
          type="button"
          className={`ct-subtab-btn ${subTab === 'assessment' ? 'active' : ''}`}
          onClick={() => setSubTab('assessment')}
        >
          <span className="ct-tab-full">Assessment Test</span>
          <span className="ct-tab-short">Assess</span>{' '}
          ({assessments.length})
        </button>
        <button
          type="button"
          className={`ct-subtab-btn ${subTab === 'mock' ? 'active' : ''}`}
          onClick={() => setSubTab('mock')}
        >
          <span className="ct-tab-full">Mock Test</span>
          <span className="ct-tab-short">Mocks</span>{' '}
          ({mocks.length})
        </button>
        <button
          type="button"
          className={`ct-subtab-btn ${subTab === 'results' ? 'active' : ''}`}
          onClick={() => setSubTab('results')}
        >
          <span className="ct-tab-full">My Results</span>
          <span className="ct-tab-short">Results</span>{' '}
          ({submissions.length})
        </button>
      </div>

      {error && <div className="ct-alert ct-alert-error">{error}</div>}
      {infoNotice && (
        <div
          className="ct-alert"
          style={{ background: '#dcfce7', border: '1px solid #86efac', color: '#166534', fontWeight: 600 }}
        >
          {infoNotice}
        </div>
      )}

      {/* Assessment Test Cards (Own Unit, Scheduled, 1 Attempt) */}
      {subTab === 'assessment' && (
        <>
          <div className="ct-cards-grid">
            {assessments.length === 0 ? (
              <div className="ct-empty">No assessment tests are published for your unit and year yet.</div>
            ) : (
              pagedAssessments.map((t) => {
                const sched = getScheduleState(t.schedule);
                const attempted = t.attemptCount > 0;
                const startStr = formatDateTime(t.schedule?.startDate);
                return (
                  <div key={t._id} className={`ct-test-card ${!attempted && sched === 'live' ? 'is-live' : ''}`}>
                    <div className="ct-card-top">
                      <span className="ct-attempts-pill">1 Attempt</span>
                      {attempted ? (
                        <span className="ct-state-text done">Submitted</span>
                      ) : sched === 'upcoming' ? (
                        <span className="ct-state-text soon">Starts Soon</span>
                      ) : sched === 'closed' ? (
                        <span className="ct-state-text closed">Test Over</span>
                      ) : (
                        <span className="ct-state-text live">Live Now</span>
                      )}
                    </div>
                    <h3 className="ct-card-title">{getCadetTestDisplay(t).label}</h3>
                    <p className="ct-card-meta">
                      {t.questionCount} MCQs • {t.durationMinutes} mins • {t.totalMarks} Marks
                    </p>
                    {startStr && <p className="ct-card-sched">Opens: {startStr}</p>}
                    <div className="ct-card-footer">
                      {attempted ? (
                        <button
                          type="button"
                          className="ct-btn ct-btn-outline ct-btn-full"
                          onClick={() => handleOpenReviewByTest(t._id)}
                        >
                          View Result ({t.latestSubmission?.percentage ?? 0}%)
                        </button>
                      ) : sched === 'upcoming' ? (
                        <button type="button" className="ct-btn ct-btn-ghost ct-btn-full" disabled>
                          Starts Soon
                        </button>
                      ) : sched === 'closed' ? (
                        <button type="button" className="ct-btn ct-btn-ghost ct-btn-full" disabled>
                          Test Over
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ct-btn ct-btn-primary ct-btn-full"
                          onClick={() => handleOpenInstructions(t)}
                        >
                          Start Test →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {assessments.length > PAGE_SIZE && (
            <Pagination
              currentPage={assessmentPage}
              totalItems={assessments.length}
              pageSize={PAGE_SIZE}
              onPageChange={setAssessmentPage}
              itemLabel="assessments"
            />
          )}
        </>
      )}

      {/* Mock Tests (Compact Paginated List Built for 30-40+ Tests) */}
      {subTab === 'mock' && (
        <div className="ct-mock-section">
          <div className="ct-mock-filter-bar ct-mock-filter-bar-multi">
            <input
              type="search"
              className={`ct-mock-search${mocks.length < 5 ? ' ct-mock-search-optional' : ''}`}
              placeholder="Search mock test or subject…"
              value={mockSearch}
              onChange={(e) => setMockSearch(e.target.value)}
              aria-label="Search mock tests"
            />
            <div className="ct-mock-filter-selects">
              <select
                className="ct-subject-select"
                value={mockSubjectFilter}
                onChange={(e) => setMockSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
              >
                <option value="ALL">All Subjects</option>
                {mockSubjectOptions.map((subj) => (
                  <option key={subj.code} value={subj.code}>
                    {subj.name}
                  </option>
                ))}
              </select>
              <select
                className="ct-subject-select ct-status-select"
                value={mockStatusFilter}
                onChange={(e) => setMockStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="ALL">All Status</option>
                <option value="NOT_ATTEMPTED">Not Attempted</option>
                <option value="ATTEMPTED">Attempted</option>
              </select>
            </div>
          </div>

          {filteredMocks.length === 0 ? (
            <div className="ct-empty">No mock practice tests match your filters.</div>
          ) : (
            <div className="ct-mock-table-wrap">
              <table className="ct-mock-table">
                <thead>
                  <tr>
                    <th style={{ width: '58px' }}>S No.</th>
                    <th>Test</th>
                    <th style={{ width: '140px' }}>Last Score</th>
                    <th style={{ width: '90px' }}>Attempts</th>
                    <th style={{ textAlign: 'right', width: '190px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedMocks.map((t, idx) => {
                    const attempts = t.attemptCount || 0;
                    const serial = (mockPage - 1) * PAGE_SIZE + idx + 1;
                    const hasScore = attempts > 0 && t.latestSubmission;
                    return (
                      <tr key={t._id}>
                        <td className="ct-mock-sno">{serial}</td>
                        <td className="ct-mock-title-cell">
                          {renderTestCell(t, 'mock')}
                        </td>
                        <td className="ct-mock-score-cell">
                          {hasScore ? (
                            <span>
                              <strong>{t.latestSubmission.totalScore}/{t.latestSubmission.maxScore}</strong>{' '}
                              <span className="ct-mock-pct">({t.latestSubmission.percentage}%)</span>
                            </span>
                          ) : (
                            <span className="ct-mock-muted">—</span>
                          )}
                        </td>
                        <td className="ct-mock-attempts-cell">{attempts}</td>
                        <td className="ct-mock-action-cell">
                          <div className="ct-mock-actions">
                            {hasScore && (
                              <button
                                type="button"
                                className="ct-btn ct-btn-ghost ct-btn-sm"
                                onClick={() => handleOpenReviewByTest(t._id)}
                              >
                                Review
                              </button>
                            )}
                            <button
                              type="button"
                              className={`ct-btn ct-btn-sm ${attempts > 0 ? 'ct-btn-outline' : 'ct-btn-primary'}`}
                              onClick={() => handleOpenInstructions(t)}
                            >
                              {attempts > 0 ? 'Retake' : 'Practice'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            currentPage={mockPage}
            totalItems={filteredMocks.length}
            pageSize={PAGE_SIZE}
            onPageChange={setMockPage}
            itemLabel="mock tests"
          />
        </div>
      )}

      {/* My Results Table */}
      {subTab === 'results' && (
        <div className="ct-mock-section">
          {submissions.length > 0 && (
            <div className="ct-mock-filter-bar ct-mock-filter-bar-multi">
              <select
                className="ct-subject-select ct-status-select"
                value={resultsTypeFilter}
                onChange={(e) => setResultsTypeFilter(e.target.value)}
                aria-label="Filter results by type"
              >
                <option value="ALL">All Types</option>
                <option value="ASSESSMENT">Assessment</option>
                <option value="MOCK">Mock</option>
              </select>
              {mockSubmissionCount > 0 && (
                <button
                  type="button"
                  className="ct-btn ct-btn-ghost ct-btn-sm"
                  onClick={() => setShowClearMockModal(true)}
                >
                  Clear Mock History
                </button>
              )}
            </div>
          )}

          <div className="ct-results-wrap">
            {filteredSubmissions.length === 0 ? (
              <div className="ct-empty">
                {submissions.length === 0
                  ? 'You have not submitted any tests yet.'
                  : 'No results match the selected type.'}
              </div>
            ) : (
              <div className="ct-table-scroll">
                <table className="ct-results-table">
                  <thead>
                    <tr>
                      <th>Test</th>
                      <th>Type</th>
                      <th>Score</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedSubmissions.map((s) => (
                      <tr key={s._id}>
                        <td className="ct-res-title-cell">
                          {renderTestCell(s, 'res')}
                          <div className="ct-res-date">{formatDateTime(s.submittedAt)}</div>
                        </td>
                        <td className="ct-res-type-cell">
                          <span className={`ct-type-badge ${isMockType(s.testType) ? 'mock' : 'unit'}`}>
                            {isMockType(s.testType) ? 'Mock' : 'Assessment'}
                          </span>
                        </td>
                        <td className="ct-res-score-cell">
                          <strong>{s.totalScore} / {s.maxScore}</strong> ({s.percentage}%)
                        </td>
                        <td className="ct-res-status-cell">
                          <span className={`ct-mini-badge ${s.isPassed ? 'ok' : 'bad'}`}>
                            {s.isPassed ? 'Passed' : 'Completed'}
                          </span>
                        </td>
                        <td className="ct-res-action-cell" style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="ct-btn ct-btn-outline ct-btn-sm"
                            onClick={() => {
                              setExplanations({});
                              setReviewSubmission(s);
                            }}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <Pagination
            currentPage={resultsPage}
            totalItems={filteredSubmissions.length}
            pageSize={PAGE_SIZE}
            onPageChange={setResultsPage}
            itemLabel="results"
          />
        </div>
      )}

      {showClearMockModal && (
        <div className="ct-modal-backdrop" onClick={() => setShowClearMockModal(false)}>
          <div className="ct-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Clear Mock Test History?</h3>
            <p>
              This permanently removes your <strong>{mockSubmissionCount}</strong> mock practice
              attempt(s) and resets mock attempt counters to 0. Your official{' '}
              <strong>Assessment Test</strong> results are never touched.
            </p>
            <div className="ct-modal-actions">
              <button
                type="button"
                className="ct-btn ct-btn-ghost"
                disabled={clearingMocks}
                onClick={() => setShowClearMockModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ct-btn ct-btn-primary"
                style={{ background: '#dc2626' }}
                disabled={clearingMocks}
                onClick={handleClearMockHistory}
              >
                {clearingMocks ? 'Clearing…' : 'Clear Mock History'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
