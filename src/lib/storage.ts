import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { createFreshDailyAttempts, normalizeDailyAttempts } from './daily';
import { createInitialChapter } from './deduction';
import {
  TOTAL_CHAPTERS,
  type AppUser,
  type ChapterState,
  type Choice,
  type DailyAttempts,
  type SharedChapter,
  type UserSettings,
} from '../types';

const LOCAL_USER_KEY = 'java_sercher_local_user_data_v1';
const LOCAL_SHARED_KEY = 'java_sercher_local_shared_chapters_v1';

export interface LoadedUserData {
  chapters: Record<number, ChapterState>;
  settings: UserSettings;
  dailyAttempts: DailyAttempts;
}

function buildDefaultChapters(): Record<number, ChapterState> {
  const map: Record<number, ChapterState> = {};
  for (let ch = 1; ch <= TOTAL_CHAPTERS; ch++) {
    map[ch] = createInitialChapter(ch);
  }
  return map;
}

function readLocalUserData(): LoadedUserData {
  try {
    const raw = localStorage.getItem(LOCAL_USER_KEY);
    if (!raw) {
      return {
        chapters: buildDefaultChapters(),
        settings: { showSharedAnswers: true },
        dailyAttempts: createFreshDailyAttempts(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<LoadedUserData>;
    const chapters = buildDefaultChapters();
    if (parsed.chapters) {
      for (let ch = 1; ch <= TOTAL_CHAPTERS; ch++) {
        if (parsed.chapters[ch]) {
          chapters[ch] = parsed.chapters[ch];
        }
      }
    }
    return {
      chapters,
      settings: {
        showSharedAnswers: parsed.settings?.showSharedAnswers ?? true,
      },
      dailyAttempts: normalizeDailyAttempts(parsed.dailyAttempts),
    };
  } catch {
    return {
      chapters: buildDefaultChapters(),
      settings: { showSharedAnswers: true },
      dailyAttempts: createFreshDailyAttempts(),
    };
  }
}

function writeLocalUserData(data: LoadedUserData): void {
  localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(data));
}

function readLocalSharedChapters(): Record<number, SharedChapter> {
  try {
    const raw = localStorage.getItem(LOCAL_SHARED_KEY);
    return raw ? (JSON.parse(raw) as Record<number, SharedChapter>) : {};
  } catch {
    return {};
  }
}

export async function loadUserData(user: AppUser): Promise<LoadedUserData> {
  if (user.authType === 'local-demo' || !db) {
    return readLocalUserData();
  }

  const chapters = buildDefaultChapters();
  const userRef = doc(db, 'users', user.uid);
  const [userSnap, chaptersSnap] = await Promise.all([
    getDoc(userRef),
    getDocs(collection(db, 'users', user.uid, 'chapters')),
  ]);

  const userDoc = userSnap.exists() ? userSnap.data() : {};
  const settings: UserSettings = {
    showSharedAnswers: userDoc.settings?.showSharedAnswers ?? true,
  };
  const dailyAttempts = normalizeDailyAttempts(userDoc.dailyAttempts as DailyAttempts | undefined);

  chaptersSnap.forEach((docSnap) => {
    const data = docSnap.data() as ChapterState;
    if (data && typeof data.chapterNumber === 'number') {
      chapters[data.chapterNumber] = data;
    }
  });

  return { chapters, settings, dailyAttempts };
}

export async function saveUserMeta(
  user: AppUser,
  settings: UserSettings,
  dailyAttempts: DailyAttempts
): Promise<void> {
  if (user.authType === 'local-demo' || !db) {
    const current = readLocalUserData();
    writeLocalUserData({ ...current, settings, dailyAttempts });
    return;
  }

  const userRef = doc(db, 'users', user.uid);
  await setDoc(
    userRef,
    {
      displayName: user.displayName,
      authType: user.authType,
      settings,
      dailyAttempts,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

export async function saveChapterState(user: AppUser, chapter: ChapterState): Promise<void> {
  if (user.authType === 'local-demo' || !db) {
    const current = readLocalUserData();
    current.chapters[chapter.chapterNumber] = chapter;
    writeLocalUserData(current);
    return;
  }

  const chapterRef = doc(db, 'users', user.uid, 'chapters', `chapter_${chapter.chapterNumber}`);
  await setDoc(chapterRef, chapter);
}

export function subscribeSharedChapters(
  user: AppUser,
  onUpdate: (shared: Record<number, SharedChapter>) => void
): Unsubscribe {
  if (user.authType === 'local-demo' || !db) {
    onUpdate(readLocalSharedChapters());
    const handler = (e: StorageEvent) => {
      if (e.key === LOCAL_SHARED_KEY) {
        onUpdate(readLocalSharedChapters());
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  return onSnapshot(
    collection(db, 'shared_chapters'),
    (snapshot) => {
      const map: Record<number, SharedChapter> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as SharedChapter;
        if (data && typeof data.chapterNumber === 'number' && Array.isArray(data.answers)) {
          map[data.chapterNumber] = data;
        }
      });
      onUpdate(map);
    },
    (error) => {
      console.error('Failed to subscribe shared chapters:', error);
    }
  );
}

/**
 * Publishes ONLY full-score (100%) chapter answers to the global shared collection.
 */
export async function publishFullScoreChapter(
  user: AppUser,
  chapterNumber: number,
  answers: Choice[]
): Promise<SharedChapter> {
  const now = Date.now();

  if (user.authType === 'local-demo' || !db) {
    const current = readLocalSharedChapters();
    const existing = current[chapterNumber];
    const next: SharedChapter = {
      chapterNumber,
      questionCount: answers.length,
      answers,
      contributorCount: existing ? existing.contributorCount + 1 : 1,
      updatedAt: now,
      updatedByName: user.displayName,
    };
    current[chapterNumber] = next;
    localStorage.setItem(LOCAL_SHARED_KEY, JSON.stringify(current));
    return next;
  }

  const sharedRef = doc(db, 'shared_chapters', `chapter_${chapterNumber}`);
  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(sharedRef);
    const prev = snap.exists()
      ? (snap.data() as SharedChapter & { contributorUids?: string[] })
      : null;

    const uids = new Set<string>(prev?.contributorUids ?? []);
    uids.add(user.uid);

    const payload: SharedChapter & { contributorUids: string[] } = {
      chapterNumber,
      questionCount: answers.length,
      answers,
      contributorCount: uids.size,
      contributorUids: Array.from(uids),
      updatedAt: now,
      updatedByName: user.displayName,
    };

    tx.set(sharedRef, payload);
    return {
      chapterNumber,
      questionCount: answers.length,
      answers,
      contributorCount: uids.size,
      updatedAt: now,
      updatedByName: user.displayName,
    } satisfies SharedChapter;
  });

  return result;
}
