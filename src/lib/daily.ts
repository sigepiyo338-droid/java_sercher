import { MAX_DAILY_ATTEMPTS, type DailyAttempts } from '../types';

export function getLocalDateString(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createFreshDailyAttempts(date = getLocalDateString()): DailyAttempts {
  return {
    date,
    remaining: MAX_DAILY_ATTEMPTS,
    usedToday: 0,
    resetsToday: 0,
  };
}

export function normalizeDailyAttempts(
  daily: DailyAttempts | null | undefined,
  today = getLocalDateString()
): DailyAttempts {
  if (!daily || daily.date !== today) {
    return createFreshDailyAttempts(today);
  }
  return {
    date: daily.date,
    remaining: Math.max(0, Math.min(MAX_DAILY_ATTEMPTS, daily.remaining)),
    usedToday: Math.max(0, daily.usedToday || 0),
    resetsToday: Math.max(0, daily.resetsToday || 0),
  };
}

export function applyAttemptToDaily(
  daily: DailyAttempts,
  passedChapter: boolean,
  today = getLocalDateString()
): DailyAttempts {
  const current = normalizeDailyAttempts(daily, today);
  if (passedChapter) {
    return {
      date: today,
      remaining: MAX_DAILY_ATTEMPTS,
      usedToday: current.usedToday + 1,
      resetsToday: current.resetsToday + 1,
    };
  }
  return {
    date: today,
    remaining: Math.max(0, current.remaining - 1),
    usedToday: current.usedToday + 1,
    resetsToday: current.resetsToday,
  };
}

export function adjustDailyRemaining(
  daily: DailyAttempts,
  delta: number,
  today = getLocalDateString()
): DailyAttempts {
  const current = normalizeDailyAttempts(daily, today);
  return {
    ...current,
    remaining: Math.max(0, Math.min(MAX_DAILY_ATTEMPTS, current.remaining + delta)),
  };
}
