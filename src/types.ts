export type Choice = 1 | 2 | 3 | 4;

export const ALL_CHOICES: readonly Choice[] = [1, 2, 3, 4] as const;

export const TOTAL_CHAPTERS = 17;
export const MAX_DAILY_ATTEMPTS = 3;

export const CHOICE_META: Record<
  Choice,
  { num: Choice; position: string; short: string; gridArea: string }
> = {
  1: { num: 1, position: '左上', short: '1(左上)', gridArea: 'top-left' },
  2: { num: 2, position: '右上', short: '2(右上)', gridArea: 'top-right' },
  3: { num: 3, position: '左下', short: '3(左下)', gridArea: 'bottom-left' },
  4: { num: 4, position: '右下', short: '4(右下)', gridArea: 'bottom-right' },
};

export interface QuestionKnowledge {
  confirmed: Choice | null;
  eliminated: Choice[];
}

export type DeductionEventType =
  | 'confirmed_increase'
  | 'confirmed_decrease'
  | 'eliminated_same'
  | 'eliminated_single'
  | 'confirmed_last_remaining'
  | 'batch_all_wrong'
  | 'batch_all_correct'
  | 'manual';

export interface DeductionEvent {
  type: DeductionEventType;
  questionIndices: number[];
  choice?: Choice;
  message: string;
}

export interface AttemptRecord {
  id: string;
  attemptNumber: number;
  timestamp: number;
  answers: Choice[];
  score: number;
  deductions: DeductionEvent[];
  knowledgeSnapshot: QuestionKnowledge[];
  note?: string;
}

export interface ChapterState {
  chapterNumber: number;
  questionCount: number | null;
  questions: QuestionKnowledge[];
  attempts: AttemptRecord[];
  passed: boolean;
  updatedAt: number;
}

export interface DailyAttempts {
  date: string; // YYYY-MM-DD (local date)
  remaining: number; // 0..3
  usedToday: number;
  resetsToday: number;
}

export interface SharedChapter {
  chapterNumber: number;
  questionCount: number;
  answers: Choice[];
  contributorCount: number;
  updatedAt: number;
  updatedByName: string;
}

export interface UserSettings {
  showSharedAnswers: boolean;
}

export interface AppUser {
  uid: string;
  displayName: string;
  email: string | null;
  authType: 'email' | 'google' | 'simple-id' | 'local-demo';
  simpleId?: string;
}
