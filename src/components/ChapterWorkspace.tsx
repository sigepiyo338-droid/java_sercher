import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  Eye,
  EyeOff,
  Flame,
  History,
  Keyboard,
  ListChecks,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import { ChoiceGrid2x2 } from './ChoiceGrid2x2';
import {
  cloneKnowledge,
  createEmptyKnowledge,
  createInitialChapter,
  evaluateAttemptAndDeduce,
  rollbackChapterToAttempt,
  suggestNextMove,
} from '../lib/deduction';
import { formatShortCode, parseShortCode } from '../lib/shortcode';
import {
  ALL_CHOICES,
  CHOICE_META,
  MAX_DAILY_ATTEMPTS,
  type AttemptRecord,
  type ChapterState,
  type Choice,
  type DailyAttempts,
  type SharedChapter,
} from '../types';

interface ChapterWorkspaceProps {
  chapter: ChapterState;
  sharedChapter?: SharedChapter;
  showSharedAnswers: boolean;
  dailyAttempts: DailyAttempts;
  onBack: () => void;
  onUpdateChapter: (nextChapter: ChapterState, options?: { recordAttemptPassed?: boolean }) => void;
  onShareFullScore: (chapterNumber: number, answers: Choice[]) => Promise<void>;
  onToggleSharedAnswers: () => void;
}

type WorkspaceTab = 'solve' | 'history' | 'settings';

export function ChapterWorkspace({
  chapter,
  sharedChapter,
  showSharedAnswers,
  dailyAttempts,
  onBack,
  onUpdateChapter,
  onShareFullScore,
  onToggleSharedAnswers,
}: ChapterWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('solve');
  const [setupCount, setSetupCount] = useState<number>(sharedChapter?.questionCount ?? 12);
  const [draftAnswers, setDraftAnswers] = useState<Choice[]>([]);
  const [draftScore, setDraftScore] = useState<number>(0);
  const [manualEditMode, setManualEditMode] = useState(false);
  const [onlyUnconfirmed, setOnlyUnconfirmed] = useState(false);
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [codeInputValue, setCodeInputValue] = useState('');
  const [codeInputError, setCodeInputError] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'draft' | 'next' | 'shared' | null>(null);
  const [contradictionWarning, setContradictionWarning] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<ChapterState[]>([]);
  const [confirmRollbackIdx, setConfirmRollbackIdx] = useState<number | 'all' | null>(null);
  const [resizeCount, setResizeCount] = useState<number>(chapter.questionCount ?? 12);

  const latestAttempt =
    chapter.attempts.length > 0 ? chapter.attempts[chapter.attempts.length - 1] : null;

  const suggestion = useMemo(
    () => suggestNextMove(chapter.questions, latestAttempt),
    [chapter.questions, latestAttempt]
  );

  // Sync draftAnswers whenever chapter number or questionCount changes
  useEffect(() => {
    if (chapter.questionCount === null) {
      setDraftAnswers([]);
      setDraftScore(0);
      return;
    }
    setResizeCount(chapter.questionCount);
    if (latestAttempt && latestAttempt.answers.length === chapter.questionCount) {
      // Pre-fill with suggested next move so user is 1 tap away from testing!
      const next = suggestNextMove(chapter.questions, latestAttempt);
      setDraftAnswers(next.answers);
      setDraftScore(latestAttempt.score);
    } else {
      setDraftAnswers(
        Array.from({ length: chapter.questionCount }, (_, i) => chapter.questions[i]?.confirmed ?? 1)
      );
      setDraftScore(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.chapterNumber, chapter.questionCount, chapter.attempts.length]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const commitChapterChange = (
    next: ChapterState,
    options?: { recordAttemptPassed?: boolean; pushUndo?: boolean }
  ) => {
    if (options?.pushUndo !== false) {
      setUndoStack((prev) => [...prev.slice(-19), chapter]);
    }
    onUpdateChapter(next, options);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevState = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setContradictionWarning(null);
    onUpdateChapter(prevState);
    showToast('直前の操作を取り消しました');
  };

  const handleInitQuestionCount = (count: number) => {
    const safeCount = Math.max(1, Math.min(50, count));
    const next: ChapterState = {
      ...chapter,
      questionCount: safeCount,
      questions: createEmptyKnowledge(safeCount),
      attempts: [],
      passed: false,
      updatedAt: Date.now(),
    };
    commitChapterChange(next);
    setDraftAnswers(Array.from({ length: safeCount }, () => 1));
    setDraftScore(0);
  };

  const handleCopyCode = async (answers: Choice[], target: 'draft' | 'next' | 'shared') => {
    const code = formatShortCode(answers);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTarget(target);
      showToast(`短縮コード「${code}」をコピーしました`);
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      showToast(`短縮コード: ${code}`);
    }
  };

  const handleApplyShortCode = () => {
    if (chapter.questionCount === null) return;
    const parsed = parseShortCode(codeInputValue, chapter.questionCount);
    if ('error' in parsed) {
      setCodeInputError(parsed.error);
      return;
    }
    setDraftAnswers(parsed.answers);
    setCodeInputError(null);
    setShowCodeInput(false);
    setCodeInputValue('');
    showToast('短縮コードから解答をセットしました');
  };

  const handleSelectChoice = (qIdx: number, choice: Choice) => {
    setDraftAnswers((prev) => {
      const next = [...prev];
      next[qIdx] = choice;
      return next;
    });
  };

  const handleToggleManualMark = (qIdx: number, choice: Choice) => {
    const nextKnowledge = cloneKnowledge(chapter.questions);
    const q = nextKnowledge[qIdx];

    // Cycle: neutral -> eliminated -> confirmed -> neutral
    if (q.confirmed === choice) {
      q.confirmed = null;
      q.eliminated = [];
    } else if (q.eliminated.includes(choice)) {
      q.confirmed = choice;
      q.eliminated = ALL_CHOICES.filter((c) => c !== choice);
    } else {
      q.confirmed = null;
      const nextElim = [...q.eliminated, choice].sort((a, b) => a - b);
      if (nextElim.length === 3) {
        const remaining = ALL_CHOICES.find((c) => !nextElim.includes(c))!;
        q.confirmed = remaining;
        q.eliminated = nextElim;
      } else {
        q.eliminated = nextElim;
      }
    }

    commitChapterChange({
      ...chapter,
      questions: nextKnowledge,
      updatedAt: Date.now(),
    });
  };

  const handleRecordAttempt = async () => {
    if (chapter.questionCount === null || draftAnswers.length !== chapter.questionCount) return;

    const result = evaluateAttemptAndDeduce(
      chapter.questions,
      chapter.attempts,
      draftAnswers,
      draftScore
    );

    if (result.contradiction) {
      setContradictionWarning(result.contradiction);
    } else {
      setContradictionWarning(null);
    }

    const isFullPass = draftScore === chapter.questionCount;
    const newRecord: AttemptRecord = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      attemptNumber: chapter.attempts.length + 1,
      timestamp: Date.now(),
      answers: [...draftAnswers],
      score: draftScore,
      deductions: result.deductions,
      knowledgeSnapshot: result.knowledge,
    };

    const nextChapter: ChapterState = {
      ...chapter,
      questions: result.knowledge,
      attempts: [...chapter.attempts, newRecord],
      passed: chapter.passed || isFullPass,
      updatedAt: Date.now(),
    };

    commitChapterChange(nextChapter, { recordAttemptPassed: isFullPass });

    if (isFullPass) {
      try {
        await onShareFullScore(chapter.chapterNumber, [...draftAnswers]);
        showToast('全問正解！全体共有に保存し、本日の受験回数を3回にリセットしました');
      } catch {
        showToast('全問正解！本日の受験回数を3回にリセットしました');
      }
    } else if (result.deductions.length > 0) {
      showToast(`推論完了：${result.deductions.length}件の情報を自動確定しました`);
    } else {
      showToast(`第${newRecord.attemptNumber}回の結果を記録しました`);
    }
  };

  const handleRollback = (targetIdx: number) => {
    const rolled = rollbackChapterToAttempt(chapter, targetIdx);
    commitChapterChange(rolled);
    setContradictionWarning(null);
    setConfirmRollbackIdx(null);
    setActiveTab('solve');
    showToast(
      targetIdx < 0
        ? '初回受験前の状態にロールバックしました'
        : `第${targetIdx + 1}回時点までロールバックしました`
    );
  };

  const handleResizeQuestions = () => {
    const safe = Math.max(1, Math.min(50, resizeCount));
    if (safe === chapter.questionCount) return;
    const nextKnowledge = createEmptyKnowledge(safe);
    for (let i = 0; i < Math.min(safe, chapter.questions.length); i++) {
      nextKnowledge[i] = cloneKnowledge([chapter.questions[i]])[0];
    }
    commitChapterChange({
      ...chapter,
      questionCount: safe,
      questions: nextKnowledge,
      attempts: [],
      passed: false,
      updatedAt: Date.now(),
    });
    setActiveTab('solve');
    showToast(`問題数を ${safe}問 に変更しました（履歴はリセットされました）`);
  };

  const confirmedCount = chapter.questions.filter((q) => q.confirmed !== null).length;
  const visibleShared = showSharedAnswers ? sharedChapter : undefined;
  const draftChangedCount = latestAttempt
    ? draftAnswers.filter((c, i) => latestAttempt.answers[i] !== c).length
    : 0;

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 pb-36">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-slate-950/95 border-b border-slate-800/80 px-3 py-2.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="章一覧へ戻る"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-extrabold">第{chapter.chapterNumber}章</h1>
                {chapter.passed && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    満点合格
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {chapter.questionCount
                  ? `確定 ${confirmedCount}/${chapter.questionCount}問 ・ ${chapter.attempts.length}回受験`
                  : '問題数未設定'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Daily pill */}
            <span
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold tabular-nums border ${
                dailyAttempts.remaining > 0
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
              title="本日の残り受験回数"
            >
              <Flame className="w-3.5 h-3.5" />
              {dailyAttempts.remaining}/{MAX_DAILY_ATTEMPTS}
            </span>

            {/* Shared toggle */}
            <button
              type="button"
              onClick={onToggleSharedAnswers}
              title="全ユーザー共有解答の表示ON/OFF"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                showSharedAnswers
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-slate-900 text-slate-500'
              }`}
            >
              {showSharedAnswers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              共有
            </button>

            {/* Undo */}
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="直前の操作を取り消す"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-30 text-slate-200 transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              戻す
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-none">
          <div className="rounded-2xl bg-slate-800/95 border border-indigo-400/40 text-white px-4 py-3 text-xs font-semibold shadow-2xl text-center">
            {toast}
          </div>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Initial Setup when questionCount is null */}
        {chapter.questionCount === null ? (
          <section className="rounded-3xl border border-slate-800 bg-slate-900/90 p-5 space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold">第{chapter.chapterNumber}章の問題数を設定</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                初回テストで確認した問題数を選んで開始してください（後から設定タブで変更も可能です）。
              </p>
            </div>

            {visibleShared && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-center justify-between gap-3">
                <div className="text-xs text-amber-200">
                  <p className="font-bold">全ユーザー共有データがあります</p>
                  <p className="text-[11px] text-amber-200/80">
                    この章は <strong>{visibleShared.questionCount}問</strong> として共有されています
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleInitQuestionCount(visibleShared.questionCount)}
                  className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer"
                >
                  {visibleShared.questionCount}問で開始
                </button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">よく出る問題数（10〜13問）</p>
              <div className="grid grid-cols-4 gap-2">
                {[10, 11, 12, 13].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSetupCount(n)}
                    className={`py-3 rounded-xl font-bold text-sm border transition cursor-pointer ${
                      setupCount === n
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {n}問
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-950 border border-slate-800 p-3">
              <span className="text-xs font-semibold text-slate-300">問題数を微調整</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSetupCount((c) => Math.max(1, c - 1))}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-12 text-center font-extrabold text-lg tabular-nums">
                  {setupCount}
                </span>
                <button
                  type="button"
                  onClick={() => setSetupCount((c) => Math.min(50, c + 1))}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleInitQuestionCount(setupCount)}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-bold text-sm text-white transition cursor-pointer"
            >
              {setupCount}問で推論を開始する
            </button>
          </section>
        ) : (
          <>
            {/* Workspace Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-900 p-1.5 border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('solve')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'solve'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                解答・推論
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                履歴 ({chapter.attempts.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                一覧・設定
              </button>
            </div>

            {/* TAB 1: SOLVE & DEDUCTION */}
            {activeTab === 'solve' && (
              <div className="space-y-4">
                {/* Shared Full-Score Banner */}
                {visibleShared && (
                  <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                        <Share2 className="w-4 h-4" />
                        全ユーザー共有の満点解答（{visibleShared.contributorCount}名確認済み）
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(visibleShared.answers, 'shared')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/20 text-amber-200 text-[11px] font-bold cursor-pointer"
                      >
                        {copiedTarget === 'shared' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <ClipboardCopy className="w-3 h-3" />
                        )}
                        コピー
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-slate-950/70 rounded-xl px-3 py-2 border border-amber-500/20">
                      <code className="font-mono text-base font-extrabold tracking-wider text-amber-200">
                        {formatShortCode(visibleShared.answers)}
                      </code>
                      {visibleShared.answers.length === chapter.questionCount && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftAnswers([...visibleShared.answers]);
                            setDraftScore(chapter.questionCount!);
                            showToast('共有解答を今回の解答欄にセットしました');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold shrink-0 cursor-pointer"
                        >
                          解答欄にセット
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {/* Contradiction Alert */}
                {contradictionWarning && (
                  <section className="rounded-2xl border border-rose-500/50 bg-rose-500/15 p-4 space-y-2.5">
                    <div className="flex items-start gap-2.5 text-rose-200 text-xs">
                      <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold text-rose-100">矛盾が検出されました（入力ミスの可能性）</p>
                        <p className="leading-relaxed">{contradictionWarning}</p>
                      </div>
                    </div>
                    {chapter.attempts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleRollback(chapter.attempts.length - 2)}
                        className="w-full py-2 rounded-xl bg-rose-500/30 hover:bg-rose-500/40 text-rose-100 text-xs font-bold cursor-pointer"
                      >
                        直前の受験を取り消して1つ前へロールバック
                      </button>
                    )}
                  </section>
                )}

                {/* Next Move Auto-Guide Card */}
                <section
                  className={`rounded-2xl border p-4 space-y-3 ${
                    suggestion.isReadyToPass
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-indigo-500/40 bg-indigo-500/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <Compass
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          suggestion.isReadyToPass ? 'text-emerald-400' : 'text-indigo-400'
                        }`}
                      />
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          次の一手ガイド
                        </p>
                        <h2 className="text-sm font-extrabold text-white">
                          {suggestion.headline}
                        </h2>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {suggestion.detail}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Highlight changed questions from previous attempt */}
                  {!suggestion.isFirstAttempt && suggestion.changedIndices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestion.changedIndices.map((idx) => {
                        const prev = latestAttempt?.answers[idx];
                        const next = suggestion.answers[idx];
                        const isConfirmed = chapter.questions[idx]?.confirmed === next;
                        return (
                          <span
                            key={idx}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold ${
                              isConfirmed
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                                : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                            }`}
                          >
                            Q{idx + 1}: {prev}→{CHOICE_META[next].short}
                            {isConfirmed && '(確定)'}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Compact URL-bar Short Code + Apply Button */}
                  {suggestion.answers.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/75 rounded-xl p-2.5 border border-slate-800">
                      <div className="min-w-0">
                        <span className="block text-[10px] text-slate-400">
                          URL欄メモ用 短縮コード（{suggestion.isFirstAttempt ? '初期値' : 'おすすめ手順'}）
                        </span>
                        <code className="font-mono text-base font-extrabold tracking-wider text-indigo-200 break-all">
                          {formatShortCode(suggestion.answers)}
                        </code>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(suggestion.answers, 'next')}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                        >
                          {copiedTarget === 'next' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <ClipboardCopy className="w-3.5 h-3.5" />
                          )}
                          コピー
                        </button>
                        {!suggestion.isFirstAttempt && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftAnswers([...suggestion.answers]);
                              if (suggestion.isReadyToPass && chapter.questionCount) {
                                setDraftScore(chapter.questionCount);
                              }
                              showToast('おすすめ手順を解答欄にセットしました');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white cursor-pointer"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                            セット
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* Latest Deduction Log */}
                {latestAttempt && latestAttempt.deductions.length > 0 && (
                  <section className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      前回（#{latestAttempt.attemptNumber}）の自動推論結果
                    </div>
                    <ul className="space-y-1">
                      {latestAttempt.deductions.map((d, idx) => (
                        <li
                          key={idx}
                          className="text-xs text-slate-300 leading-relaxed flex items-start gap-1.5"
                        >
                          <span className="text-emerald-400 font-bold">•</span>
                          <span>{d.message}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Draft Short Code Toolbar & Controls */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-400 block">
                        今回入力中の解答コード
                        {latestAttempt && `（前回から ${draftChangedCount}問変更）`}
                      </span>
                      <code className="font-mono text-sm font-extrabold tracking-wider text-white">
                        {formatShortCode(draftAnswers)}
                      </code>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(draftAnswers, 'draft')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
                      >
                        {copiedTarget === 'draft' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ClipboardCopy className="w-3.5 h-3.5" />
                        )}
                        コピー
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCodeInput((v) => !v);
                          setCodeInputError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
                      >
                        <Keyboard className="w-3.5 h-3.5" />
                        コード入力
                      </button>
                    </div>
                  </div>

                  {showCodeInput && (
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder={`例: ${formatShortCode(draftAnswers)}`}
                          value={codeInputValue}
                          onChange={(e) => setCodeInputValue(e.target.value)}
                          className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={handleApplyShortCode}
                          className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                        >
                          反映
                        </button>
                      </div>
                      {codeInputError && (
                        <p className="text-[11px] text-rose-400">{codeInputError}</p>
                      )}
                    </div>
                  )}

                  {/* Mode & Filter Pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOnlyUnconfirmed(false)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          !onlyUnconfirmed
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        全問 ({chapter.questionCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyUnconfirmed(true)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          onlyUnconfirmed
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        未確定のみ ({chapter.questionCount - confirmedCount})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setManualEditMode((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        manualEditMode
                          ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                          : 'border-slate-700 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                      {manualEditMode ? '手動マーク中（タップで✕/○切替）' : '手動マーク'}
                    </button>
                  </div>
                </section>

                {/* Question 2x2 Cards */}
                <section className="space-y-2.5">
                  {chapter.questions.map((q, idx) => {
                    if (onlyUnconfirmed && q.confirmed !== null) return null;
                    const remainingCandidates = 4 - q.eliminated.length;
                    const isSuggestedTarget = suggestion.targetQuestionIndex === idx;
                    const sharedChoice =
                      visibleShared && visibleShared.answers.length === chapter.questionCount
                        ? visibleShared.answers[idx]
                        : undefined;

                    return (
                      <div
                        key={idx}
                        className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                          isSuggestedTarget
                            ? 'border-amber-400/60 bg-slate-900 shadow-lg shadow-amber-500/5'
                            : q.confirmed !== null
                              ? 'border-emerald-500/25 bg-slate-900/70'
                              : 'border-slate-800 bg-slate-900/90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-white">Q{idx + 1}</span>
                            {isSuggestedTarget && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 text-[10px] font-bold">
                                次のおすすめ検証問
                              </span>
                            )}
                          </div>

                          {q.confirmed !== null ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              確定: {CHOICE_META[q.confirmed].short}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              候補残り <strong className="text-slate-200">{remainingCandidates}択</strong>
                            </span>
                          )}
                        </div>

                        <ChoiceGrid2x2
                          knowledge={q}
                          selected={draftAnswers[idx] ?? 1}
                          previousSelected={latestAttempt?.answers[idx]}
                          sharedChoice={sharedChoice}
                          manualEditMode={manualEditMode}
                          onSelectChoice={(c) => handleSelectChoice(idx, c)}
                          onToggleManualMark={(c) => handleToggleManualMark(idx, c)}
                        />
                      </div>
                    );
                  })}

                  {onlyUnconfirmed && confirmedCount === chapter.questionCount && (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-1">
                      <p className="text-sm font-bold text-emerald-300">全問の正解が確定しています！</p>
                      <p className="text-xs text-slate-300">
                        「全問」に切り替えて解答コードを確認し、満点結果を記録しましょう。
                      </p>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 2: HISTORY & ROLLBACK */}
            {activeTab === 'history' && (
              <section className="space-y-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 text-xs text-slate-300 leading-relaxed">
                  操作ミスや記憶違いに気づいた場合、任意の受験回まで<strong>完全にロールバック</strong>できます（ロールバック自体も右上の「戻す」で取り消せます）。
                </div>

                {chapter.attempts.length === 0 ? (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
                    まだ受験履歴がありません。「解答・推論」タブから初回結果を記録してください。
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {[...chapter.attempts].reverse().map((att) => {
                      const idx = att.attemptNumber - 1;
                      const prevAtt = idx > 0 ? chapter.attempts[idx - 1] : null;
                      const scoreDiff = prevAtt ? att.score - prevAtt.score : null;
                      const isLatest = idx === chapter.attempts.length - 1;

                      return (
                        <div
                          key={att.id}
                          className={`rounded-2xl border p-4 space-y-2.5 ${
                            att.score === chapter.questionCount
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-slate-800 bg-slate-900/90'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-xs font-extrabold">
                                #{att.attemptNumber}
                              </span>
                              <span className="text-sm font-extrabold tabular-nums">
                                {att.score} / {chapter.questionCount}問正解
                              </span>
                              {scoreDiff !== null && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    scoreDiff > 0
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : scoreDiff < 0
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {scoreDiff > 0 ? `+${scoreDiff}` : scoreDiff === 0 ? '±0' : scoreDiff}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {new Date(att.timestamp).toLocaleString('ja-JP', {
                                month: 'numeric',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          <div className="flex items-center justify-between bg-slate-950/70 rounded-xl px-3 py-2 border border-slate-800">
                            <code className="font-mono text-xs font-bold text-indigo-200">
                              {formatShortCode(att.answers)}
                            </code>
                            {prevAtt && (
                              <span className="text-[11px] text-slate-400">
                                変更:{' '}
                                {att.answers
                                  .map((c, qi) =>
                                    prevAtt.answers[qi] !== c
                                      ? `Q${qi + 1}(${prevAtt.answers[qi]}→${c})`
                                      : null
                                  )
                                  .filter(Boolean)
                                  .join(', ') || 'なし'}
                              </span>
                            )}
                          </div>

                          {att.deductions.length > 0 && (
                            <ul className="space-y-0.5 text-[11px] text-slate-300">
                              {att.deductions.map((d, di) => (
                                <li key={di}>• {d.message}</li>
                              ))}
                            </ul>
                          )}

                          {!isLatest && (
                            <div className="pt-1 flex justify-end">
                              {confirmRollbackIdx === idx ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-amber-300">
                                    #{att.attemptNumber}以降の履歴を削除しますか？
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRollback(idx)}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                                  >
                                    実行
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRollbackIdx(null)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
                                  >
                                    中止
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRollbackIdx(idx)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-bold cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  この時点までロールバック
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Rollback to before attempt #1 */}
                    <div className="pt-2">
                      {confirmRollbackIdx === 'all' ? (
                        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-2">
                          <span className="text-xs text-rose-200">
                            全履歴を消去し初回受験前へ戻しますか？
                          </span>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRollback(-1)}
                              className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold cursor-pointer"
                            >
                              戻す
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRollbackIdx(null)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                            >
                              中止
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackIdx('all')}
                          className="w-full py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-400 hover:text-rose-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          初回受験前までロールバック
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: SUMMARY TABLE & CHAPTER SETTINGS */}
            {activeTab === 'settings' && (
              <section className="space-y-4">
                {/* Compact Summary Matrix */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
                  <h3 className="text-sm font-bold">確定・除外ステータス一覧</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-2">問</th>
                          <th className="py-2 px-2">確定正解</th>
                          <th className="py-2 px-2">確認済み不正解</th>
                          <th className="py-2 pl-2">残り候補</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chapter.questions.map((q, idx) => {
                          const candidates = ALL_CHOICES.filter((c) => !q.eliminated.includes(c));
                          return (
                            <tr key={idx} className="border-b border-slate-800/60">
                              <td className="py-2 pr-2 font-bold">Q{idx + 1}</td>
                              <td className="py-2 px-2">
                                {q.confirmed ? (
                                  <span className="font-bold text-emerald-300">
                                    {CHOICE_META[q.confirmed].short}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">未確定</span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-rose-300/80 font-mono">
                                {q.eliminated.length > 0 ? q.eliminated.join(', ') : '-'}
                              </td>
                              <td className="py-2 pl-2 font-mono text-slate-200">
                                {q.confirmed ? '-' : candidates.join(', ')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Resize question count */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
                  <h3 className="text-sm font-bold">問題数の変更</h3>
                  <p className="text-xs text-slate-400">
                    初回の問題数設定を間違えた場合に変更できます（※受験履歴はリセットされます）。
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setResizeCount((c) => Math.max(1, c - 1))}
                        className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-12 text-center font-extrabold tabular-nums">
                        {resizeCount}問
                      </span>
                      <button
                        type="button"
                        onClick={() => setResizeCount((c) => Math.min(50, c + 1))}
                        className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={resizeCount === chapter.questionCount}
                      onClick={handleResizeQuestions}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                    >
                      変更を適用
                    </button>
                  </div>
                </div>

                {/* Full chapter reset */}
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-rose-200">この章を完全に初期化</h3>
                    <p className="text-[11px] text-slate-400">問題数設定も含めて未着手状態に戻します</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      commitChapterChange(createInitialChapter(chapter.chapterNumber));
                      setActiveTab('solve');
                      showToast(`第${chapter.chapterNumber}章を初期化しました`);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    初期化
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Bottom Sticky Submit Bar (visible on Solve tab when questionCount is set) */}
      {chapter.questionCount !== null && activeTab === 'solve' && (
        <div className="fixed bottom-0 inset-x-0 z-30 backdrop-blur-lg bg-slate-950/95 border-t border-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-2xl mx-auto space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-300">今回のテスト正解数</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftScore((s) => Math.max(0, s - 1))}
                  className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 flex items-center justify-center cursor-pointer"
                  aria-label="正解数を1減らす"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="min-w-[76px] text-center">
                  <span
                    className={`text-xl font-extrabold tabular-nums ${
                      draftScore === chapter.questionCount ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {draftScore}
                  </span>
                  <span className="text-xs text-slate-400"> / {chapter.questionCount}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftScore((s) => Math.min(chapter.questionCount ?? 0, s + 1))
                  }
                  className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 flex items-center justify-center cursor-pointer"
                  aria-label="正解数を1増やす"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRecordAttempt}
              className={`w-full py-3.5 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer ${
                draftScore === chapter.questionCount
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              {draftScore === chapter.questionCount
                ? '満点を記録＆全体共有（受験回数リセット）'
                : `第${chapter.attempts.length + 1}回の結果を記録して自動推論`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
