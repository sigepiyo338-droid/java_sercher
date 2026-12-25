import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { formatShortCode } from '../lib/shortcode';
import {
  MAX_DAILY_ATTEMPTS,
  TOTAL_CHAPTERS,
  type AppUser,
  type ChapterState,
  type DailyAttempts,
  type SharedChapter,
} from '../types';

interface ChapterListProps {
  user: AppUser;
  chapters: Record<number, ChapterState>;
  sharedChapters: Record<number, SharedChapter>;
  showSharedAnswers: boolean;
  dailyAttempts: DailyAttempts;
  onSelectChapter: (chapterNumber: number) => void;
  onToggleSharedAnswers: () => void;
  onAdjustDaily: (delta: number) => void;
  onResetDaily: () => void;
  onLogout: () => void;
}

export function ChapterList({
  user,
  chapters,
  sharedChapters,
  showSharedAnswers,
  dailyAttempts,
  onSelectChapter,
  onToggleSharedAnswers,
  onAdjustDaily,
  onResetDaily,
  onLogout,
}: ChapterListProps) {
  const passedCount = Object.values(chapters).filter((c) => c.passed).length;
  const sharedCount = Object.keys(sharedChapters).length;
  const progressPercent = Math.round((passedCount / TOTAL_CHAPTERS) * 100);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 pb-10">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-slate-950/90 border-b border-slate-800/80 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold tracking-tight truncate">Java Searcher</h1>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                  v{__APP_VERSION__}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {user.displayName}
                {user.authType === 'local-demo' && ' (ローカル保存)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 transition cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            ログアウト
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Daily Attempts Counter Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame
                className={`w-5 h-5 ${
                  dailyAttempts.remaining > 0 ? 'text-amber-400' : 'text-rose-400'
                }`}
              />
              <div>
                <h2 className="text-sm font-bold">本日の残り受験回数</h2>
                <p className="text-[11px] text-slate-400">
                  章を満点合格すると自動で3回にリセットされます
                </p>
              </div>
            </div>

            <div className="text-right">
              <span
                className={`text-xl font-extrabold tabular-nums ${
                  dailyAttempts.remaining > 0 ? 'text-amber-300' : 'text-rose-400'
                }`}
              >
                {dailyAttempts.remaining}
              </span>
              <span className="text-xs text-slate-400"> / {MAX_DAILY_ATTEMPTS}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            {/* Visual pips */}
            <div className="flex items-center gap-2 flex-1">
              {Array.from({ length: MAX_DAILY_ATTEMPTS }, (_, i) => {
                const active = i < dailyAttempts.remaining;
                return (
                  <div
                    key={i}
                    className={`h-2.5 flex-1 rounded-full transition-all ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 shadow-sm shadow-amber-500/30'
                        : 'bg-slate-800'
                    }`}
                  />
                );
              })}
            </div>

            {/* Manual controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="残り回数を1減らす"
                onClick={() => onAdjustDaily(-1)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="残り回数を1増やす"
                onClick={() => onAdjustDaily(1)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="3回にリセット"
                onClick={onResetDaily}
                title="3回にリセット（合格時など）"
                className="px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                3回
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
            <span>日付: {dailyAttempts.date}</span>
            <span>
              本日受験: {dailyAttempts.usedToday}回 / リセット: {dailyAttempts.resetsToday}回
            </span>
          </div>
        </section>

        {/* Progress + Shared Toggle Row */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Overall Progress */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Trophy className="w-4 h-4 text-emerald-400" />
                全17章の進捗
              </span>
              <span className="text-xs font-bold text-emerald-300 tabular-nums">
                {passedCount} / {TOTAL_CHAPTERS}章 ({progressPercent}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Shared Answers Toggle */}
          <button
            type="button"
            onClick={onToggleSharedAnswers}
            className={`rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
              showSharedAnswers
                ? 'border-amber-500/40 bg-amber-500/10'
                : 'border-slate-800 bg-slate-900/90'
            }`}
          >
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold">
                <Share2
                  className={`w-4 h-4 ${
                    showSharedAnswers ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <span>共有解答の表示</span>
              </div>
              <p className="text-[11px] text-slate-400">
                全問正解章 ({sharedCount}章共有中)
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                showSharedAnswers
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showSharedAnswers ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  ON
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  OFF
                </>
              )}
            </span>
          </button>
        </section>

        {/* 17 Chapters Grid */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-200">章を選択（全17章）</h2>
            <span className="text-[11px] text-slate-500">タップして推論を開始</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Array.from({ length: TOTAL_CHAPTERS }, (_, idx) => {
              const chNum = idx + 1;
              const ch = chapters[chNum];
              const confirmedCount = ch.questions.filter((q) => q.confirmed !== null).length;
              const totalQ = ch.questionCount;
              const shared = showSharedAnswers ? sharedChapters[chNum] : undefined;
              const lastAttempt = ch.attempts[ch.attempts.length - 1];

              return (
                <button
                  key={chNum}
                  type="button"
                  onClick={() => onSelectChapter(chNum)}
                  className={`group rounded-2xl border p-3.5 text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2.5 ${
                    ch.passed
                      ? 'border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-400/70'
                      : ch.attempts.length > 0 || totalQ !== null
                        ? 'border-indigo-500/40 bg-indigo-500/10 hover:border-indigo-400/70'
                        : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-base font-extrabold tracking-tight">
                      第{chNum}章
                    </span>
                    {ch.passed ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        満点
                      </span>
                    ) : totalQ !== null ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px] font-bold tabular-nums">
                        確定 {confirmedCount}/{totalQ}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-500 text-[10px] font-semibold">
                        未着手
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{totalQ ? `${totalQ}問` : '問題数未設定'}</span>
                      <span>
                        {lastAttempt
                          ? `最新 ${lastAttempt.score}/${totalQ}`
                          : `${ch.attempts.length}回`}
                      </span>
                    </div>

                    {shared && (
                      <div className="pt-1 border-t border-slate-800/70">
                        <div className="flex items-center justify-between text-[10px] text-amber-300 font-semibold">
                          <span>共有解答あり</span>
                          <span className="font-mono text-amber-200/90 truncate max-w-[92px]">
                            {formatShortCode(shared.answers)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
