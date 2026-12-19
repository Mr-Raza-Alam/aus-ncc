import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import learningApi from '../services/learningApi';
import Loader from '../../../components/Loader/Loader';
import './CadetTestsView.css';

function formatTimer(totalSec) {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateTime(dt) {
  if (!dt) return null;
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function cleanTitle(str = '') {
  return String(str).replace(/\s*[—–]\s*/g, ': ');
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

export default function CadetTestsView() {
  const [subTab, setSubTab] = useState('assessment'); // 'assessment' | 'mock' | 'results'
  const [mockSubjectFilter, setMockSubjectFilter] = useState('ALL');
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

  // Distinct subject options for Mock Test filter dropdown
  const mockSubjectOptions = useMemo(() => {
    const set = new Set();
    mocks.forEach((m) => {
      if (m.subjectName && m.subjectName.trim()) set.add(m.subjectName.trim());
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [mocks]);

  const filteredMocks = useMemo(() => {
    if (mockSubjectFilter === 'ALL') return mocks;
    return mocks.filter((m) => (m.subjectName || '').trim() === mockSubjectFilter);
  }, [mocks, mockSubjectFilter]);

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
            {(currentQ.options || []).map((opt) => {
              const selected = chosenOpt === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`ct-live-option ${selected ? 'selected' : ''}`}
                  onClick={() => handleSelectOption(qKey, opt.id)}
                >
                  <span className="ct-live-opt-badge">{opt.id}</span>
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

    const subjectStats = new Map();
    (reviewSubmission.questions || []).forEach((q) => {
      const k = String(q.questionId || q._id);
      const ans = answerMap.get(k);
      const subj = q.subjectName || 'General';
      if (!subjectStats.has(subj)) subjectStats.set(subj, { correct: 0, total: 0 });
      const entry = subjectStats.get(subj);
      entry.total += 1;
      if (ans?.isCorrect) entry.correct += 1;
    });

    return (
      <div className="ct-container">
        <div className="ct-review-header">
          <button
            type="button"
            className="ct-btn ct-btn-outline"
            onClick={() => setReviewSubmission(null)}
          >
            ← Back to Results
          </button>
          <span className={`ct-status-pill ${reviewSubmission.isPassed ? 'pass' : 'fail'}`}>
            {reviewSubmission.isPassed ? 'Passed' : 'Needs Practice'}
          </span>
        </div>

        <div className="ct-score-card">
          <div>
            <h2 className="ct-score-title">{cleanTitle(reviewSubmission.testTitle)}</h2>
            <p className="ct-score-sub">
              {isMockType(reviewSubmission.testType) ? 'Mock Test' : 'Assessment Test'} •{' '}
              {formatDateTime(reviewSubmission.submittedAt)}
            </p>
          </div>
          <div className="ct-score-numbers">
            <div className="ct-score-big">
              {reviewSubmission.totalScore} / {reviewSubmission.maxScore}
            </div>
            <div className="ct-score-pct">{reviewSubmission.percentage}%</div>
          </div>
        </div>

        {subjectStats.size > 0 && (
          <div className="ct-subject-breakdown">
            {[...subjectStats.entries()].map(([subj, st]) => {
              const pct = Math.round((st.correct / st.total) * 100);
              return (
                <span key={subj} className={`ct-subj-pill ${pct < 60 ? 'weak' : 'strong'}`}>
                  {subj}: {st.correct}/{st.total}
                </span>
              );
            })}
          </div>
        )}

        <div className="ct-review-list">
          {(reviewSubmission.questions || []).map((q, idx) => {
            const k = String(q.questionId || q._id);
            const ans = answerMap.get(k);
            const selected = ans?.selectedOption || null;
            const isCorrect = Boolean(ans?.isCorrect);
            const expState = explanations[k];

            return (
              <div key={k} className={`ct-review-item ${isCorrect ? 'correct' : 'wrong'}`}>
                <div className="ct-review-qhead">
                  <strong>Q{idx + 1}. {q.questionText}</strong>
                  <span className={`ct-mini-badge ${isCorrect ? 'ok' : 'bad'}`}>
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
                        <span className="ct-opt-badge">{opt.id}</span>
                        <span>{opt.text}</span>
                      </div>
                    );
                  })}
                </div>

                {!isCorrect && (
                  <div className="ct-ai-box">
                    {!expState ? (
                      <button
                        type="button"
                        className="ct-btn-sarthi"
                        onClick={() => handleAskSarthiAi(q, k, selected)}
                      >
                        Explain with Sarthi AI
                      </button>
                    ) : expState.loading ? (
                      <span className="ct-ai-loading">Sarthi AI is preparing explanation…</span>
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
          })}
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
          Assessment Test ({assessments.length})
        </button>
        <button
          type="button"
          className={`ct-subtab-btn ${subTab === 'mock' ? 'active' : ''}`}
          onClick={() => setSubTab('mock')}
        >
          Mock Test ({mocks.length})
        </button>
        <button
          type="button"
          className={`ct-subtab-btn ${subTab === 'results' ? 'active' : ''}`}
          onClick={() => setSubTab('results')}
        >
          My Results ({submissions.length})
        </button>
      </div>

      {error && <div className="ct-alert ct-alert-error">{error}</div>}

      {/* Assessment Test Cards (Own Unit, Scheduled, 1 Attempt) */}
      {subTab === 'assessment' && (
        <div className="ct-cards-grid">
          {assessments.length === 0 ? (
            <div className="ct-empty">No assessment tests are published for your unit and year yet.</div>
          ) : (
            assessments.map((t) => {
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
                  <h3 className="ct-card-title">{cleanTitle(t.title)}</h3>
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
      )}

      {/* Mock Test Cards (Subject Filter + Attempts Count, No Redundant Badges) */}
      {subTab === 'mock' && (
        <div className="ct-mock-section">
          <div className="ct-mock-filter-bar">
            <select
              className="ct-subject-select"
              value={mockSubjectFilter}
              onChange={(e) => setMockSubjectFilter(e.target.value)}
            >
              <option value="ALL">All Subjects</option>
              {mockSubjectOptions.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div className="ct-cards-grid">
            {filteredMocks.length === 0 ? (
              <div className="ct-empty">No mock practice tests available for the selected subject.</div>
            ) : (
              filteredMocks.map((t) => {
                const attempts = t.attemptCount || 0;
                return (
                  <div key={t._id} className="ct-test-card">
                    <div className="ct-card-top">
                      <span className="ct-attempts-pill">Attempts: {attempts}</span>
                    </div>
                    <h3 className="ct-card-title">{cleanTitle(t.title)}</h3>
                    <p className="ct-card-meta">
                      {t.questionCount} MCQs • {t.durationMinutes} mins • {t.totalMarks} Marks
                    </p>
                    {attempts > 0 && (
                      <p className="ct-card-sched">
                        Last score: {t.latestSubmission?.totalScore}/{t.latestSubmission?.maxScore} ({t.latestSubmission?.percentage}%)
                      </p>
                    )}
                    <div className="ct-card-footer">
                      <button
                        type="button"
                        className={`ct-btn ct-btn-full ${attempts > 0 ? 'ct-btn-outline' : 'ct-btn-primary'}`}
                        onClick={() => handleOpenInstructions(t)}
                      >
                        {attempts > 0 ? 'Retake →' : 'Practice Now →'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* My Results Table */}
      {subTab === 'results' && (
        <div className="ct-results-wrap">
          {submissions.length === 0 ? (
            <div className="ct-empty">You have not submitted any tests yet.</div>
          ) : (
            <table className="ct-results-table">
              <thead>
                <tr>
                  <th>Test Name</th>
                  <th>Type</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((s) => (
                  <tr key={s._id}>
                    <td>
                      <div className="ct-res-title">{cleanTitle(s.testTitle)}</div>
                      <div className="ct-res-date">{formatDateTime(s.submittedAt)}</div>
                    </td>
                    <td>
                      <span className={`ct-type-badge ${isMockType(s.testType) ? 'mock' : 'unit'}`}>
                        {isMockType(s.testType) ? 'Mock' : 'Assessment'}
                      </span>
                    </td>
                    <td>
                      <strong>{s.totalScore} / {s.maxScore}</strong> ({s.percentage}%)
                    </td>
                    <td>
                      <span className={`ct-mini-badge ${s.isPassed ? 'ok' : 'bad'}`}>
                        {s.isPassed ? 'Passed' : 'Completed'}
                      </span>
                    </td>
                    <td>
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
          )}
        </div>
      )}
    </div>
  );
}
