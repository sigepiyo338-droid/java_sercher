import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AuthScreen } from './components/AuthScreen';
import { ChapterList } from './components/ChapterList';
import { ChapterWorkspace } from './components/ChapterWorkspace';
import { auth, isFirebaseConfigured, logoutFirebase, mapFirebaseUser } from './lib/firebase';
import {
  adjustDailyRemaining,
  applyAttemptToDaily,
  createFreshDailyAttempts,
  normalizeDailyAttempts,
} from './lib/daily';
import { createInitialChapter } from './lib/deduction';
import {
  loadUserData,
  publishFullScoreChapter,
  saveChapterState,
  saveUserMeta,
  subscribeSharedChapters,
} from './lib/storage';
import {
  TOTAL_CHAPTERS,
  type AppUser,
  type ChapterState,
  type Choice,
  type DailyAttempts,
  type SharedChapter,
  type UserSettings,
} from './types';

function createEmptyChaptersMap(): Record<number, ChapterState> {
  const map: Record<number, ChapterState> = {};
  for (let i = 1; i <= TOTAL_CHAPTERS; i++) {
    map[i] = createInitialChapter(i);
  }
  return map;
}

export function App() {
  const [authChecking, setAuthChecking] = useState<boolean>(isFirebaseConfigured);
  const [user, setUser] = useState<AppUser | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [chapters, setChapters] = useState<Record<number, ChapterState>>(createEmptyChaptersMap);
  const [sharedChapters, setSharedChapters] = useState<Record<number, SharedChapter>>({});
  const [settings, setSettings] = useState<UserSettings>({ showSharedAnswers: true });
  const [dailyAttempts, setDailyAttempts] = useState<DailyAttempts>(createFreshDailyAttempts);
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthChecking(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser ? mapFirebaseUser(fbUser) : null);
      setAuthChecking(false);
    });
    return unsub;
  }, []);

  // Load user data & subscribe to shared chapters when signed in
  useEffect(() => {
    if (!user) return;
    let active = true;
    setDataLoading(true);

    loadUserData(user)
      .then((loaded) => {
        if (!active) return;
        setChapters(loaded.chapters);
        setSettings(loaded.settings);
        setDailyAttempts(normalizeDailyAttempts(loaded.dailyAttempts));
      })
      .catch((err) => {
        console.error('Failed to load user data:', err);
      })
      .finally(() => {
        if (active) setDataLoading(false);
      });

    const unsubShared = subscribeSharedChapters(user, (shared) => {
      if (active) setSharedChapters(shared);
    });

    return () => {
      active = false;
      unsubShared();
    };
  }, [user]);

  const handleToggleSharedAnswers = useCallback(() => {
    if (!user) return;
    const nextSettings: UserSettings = {
      ...settings,
      showSharedAnswers: !settings.showSharedAnswers,
    };
    setSettings(nextSettings);
    void saveUserMeta(user, nextSettings, dailyAttempts);
  }, [user, settings, dailyAttempts]);

  const handleAdjustDaily = useCallback(
    (delta: number) => {
      if (!user) return;
      const nextDaily = adjustDailyRemaining(dailyAttempts, delta);
      setDailyAttempts(nextDaily);
      void saveUserMeta(user, settings, nextDaily);
    },
    [user, settings, dailyAttempts]
  );

  const handleResetDaily = useCallback(() => {
    if (!user) return;
    const normalized = normalizeDailyAttempts(dailyAttempts);
    const nextDaily: DailyAttempts = {
      ...normalized,
      remaining: 3,
      resetsToday: normalized.resetsToday + 1,
    };
    setDailyAttempts(nextDaily);
    void saveUserMeta(user, settings, nextDaily);
  }, [user, settings, dailyAttempts]);

  const handleUpdateChapter = useCallback(
    (nextChapter: ChapterState, options?: { recordAttemptPassed?: boolean }) => {
      if (!user) return;
      setChapters((prev) => ({
        ...prev,
        [nextChapter.chapterNumber]: nextChapter,
      }));
      void saveChapterState(user, nextChapter);

      if (options?.recordAttemptPassed !== undefined) {
        const nextDaily = applyAttemptToDaily(dailyAttempts, options.recordAttemptPassed);
        setDailyAttempts(nextDaily);
        void saveUserMeta(user, settings, nextDaily);
      }
    },
    [user, dailyAttempts, settings]
  );

  const handleShareFullScore = useCallback(
    async (chapterNumber: number, answers: Choice[]) => {
      if (!user) return;
      const published = await publishFullScoreChapter(user, chapterNumber, answers);
      // Immediately reflect in local state (helpful in local demo mode)
      setSharedChapters((prev) => ({
        ...prev,
        [chapterNumber]: published,
      }));
    },
    [user]
  );

  const handleLogout = useCallback(async () => {
    if (user?.authType !== 'local-demo') {
      await logoutFirebase();
    }
    setUser(null);
    setSelectedChapter(null);
    setChapters(createEmptyChaptersMap());
    setSharedChapters({});
  }, [user]);

  if (authChecking || (user && dataLoading)) {
    return (
      <div className="min-h-dvh bg-slate-950 text-slate-200 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
        <p className="text-xs text-slate-400">読み込み中...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={setUser} />;
  }

  if (selectedChapter !== null) {
    return (
      <ChapterWorkspace
        chapter={chapters[selectedChapter]}
        sharedChapter={sharedChapters[selectedChapter]}
        showSharedAnswers={settings.showSharedAnswers}
        dailyAttempts={normalizeDailyAttempts(dailyAttempts)}
        onBack={() => setSelectedChapter(null)}
        onUpdateChapter={handleUpdateChapter}
        onShareFullScore={handleShareFullScore}
        onToggleSharedAnswers={handleToggleSharedAnswers}
      />
    );
  }

  return (
    <ChapterList
      user={user}
      chapters={chapters}
      sharedChapters={sharedChapters}
      showSharedAnswers={settings.showSharedAnswers}
      dailyAttempts={normalizeDailyAttempts(dailyAttempts)}
      onSelectChapter={setSelectedChapter}
      onToggleSharedAnswers={handleToggleSharedAnswers}
      onAdjustDaily={handleAdjustDaily}
      onResetDaily={handleResetDaily}
      onLogout={handleLogout}
    />
  );
}

export default App;
