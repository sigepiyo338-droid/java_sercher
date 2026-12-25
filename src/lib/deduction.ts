import {
  ALL_CHOICES,
  CHOICE_META,
  type AttemptRecord,
  type Choice,
  type ChapterState,
  type DeductionEvent,
  type QuestionKnowledge,
} from '../types';

export interface DeductionResult {
  knowledge: QuestionKnowledge[];
  deductions: DeductionEvent[];
  contradiction: string | null;
  isComplete: boolean;
}

export interface NextMoveSuggestion {
  answers: Choice[];
  targetQuestionIndex: number | null;
  targetFrom: Choice | null;
  targetTo: Choice | null;
  restoredQuestions: Array<{ index: number; from: Choice; to: Choice }>;
  changedIndices: number[];
  headline: string;
  detail: string;
  isFirstAttempt: boolean;
  isReadyToPass: boolean;
}

export function createEmptyKnowledge(questionCount: number): QuestionKnowledge[] {
  return Array.from({ length: questionCount }, () => ({
    confirmed: null,
    eliminated: [],
  }));
}

export function cloneKnowledge(knowledge: readonly QuestionKnowledge[]): QuestionKnowledge[] {
  return knowledge.map((q) => ({
    confirmed: q.confirmed,
    eliminated: [...q.eliminated].sort((a, b) => a - b),
  }));
}

export function createInitialChapter(chapterNumber: number): ChapterState {
  return {
    chapterNumber,
    questionCount: null,
    questions: [],
    attempts: [],
    passed: false,
    updatedAt: Date.now(),
  };
}

function markConfirmed(
  q: QuestionKnowledge,
  choice: Choice
): { changed: boolean; conflict: boolean } {
  if (q.confirmed !== null) {
    return { changed: false, conflict: q.confirmed !== choice };
  }
  if (q.eliminated.includes(choice)) {
    return { changed: false, conflict: true };
  }
  q.confirmed = choice;
  q.eliminated = ALL_CHOICES.filter((c) => c !== choice);
  return { changed: true, conflict: false };
}

function markEliminated(
  q: QuestionKnowledge,
  choice: Choice
): { changed: boolean; conflict: boolean } {
  if (q.confirmed === choice) {
    return { changed: false, conflict: true };
  }
  if (q.eliminated.includes(choice)) {
    return { changed: false, conflict: false };
  }
  q.eliminated = [...q.eliminated, choice].sort((a, b) => a - b);
  if (q.eliminated.length >= 4) {
    return { changed: true, conflict: true };
  }
  return { changed: true, conflict: false };
}

function getChoiceKnownStatus(q: QuestionKnowledge, choice: Choice): 0 | 1 | null {
  if (q.confirmed !== null) {
    return q.confirmed === choice ? 1 : 0;
  }
  if (q.eliminated.includes(choice)) {
    return 0;
  }
  return null;
}

interface SimpleAttempt {
  answers: Choice[];
  score: number;
  attemptNumber: number;
}

/**
 * Evaluates a new attempt together with all previous attempts using fixed-point
 * Mastermind-style logical deduction:
 *  1. Single-unknown-diff rule (score +1, -1, 0) across pairs of attempts
 *  2. 3-eliminated -> 4th choice auto-confirmed
 *  3. Batch All-Wrong (remaining score == 0 -> all active unconfirmed choices eliminated)
 *  4. Batch All-Correct (remaining score == active count -> all active unconfirmed choices confirmed)
 *  5. Consistency & contradiction check
 */
export function evaluateAttemptAndDeduce(
  prevKnowledge: readonly QuestionKnowledge[],
  pastAttempts: readonly AttemptRecord[],
  newAnswers: readonly Choice[],
  newScore: number
): DeductionResult {
  const n = newAnswers.length;
  const knowledge =
    prevKnowledge.length === n ? cloneKnowledge(prevKnowledge) : createEmptyKnowledge(n);

  const compatiblePast: SimpleAttempt[] = pastAttempts
    .filter((a) => a.answers.length === n)
    .map((a) => ({
      answers: a.answers,
      score: a.score,
      attemptNumber: a.attemptNumber,
    }));

  const currentAttempt: SimpleAttempt = {
    answers: [...newAnswers],
    score: newScore,
    attemptNumber: pastAttempts.length + 1,
  };

  const allAttempts: SimpleAttempt[] = [...compatiblePast, currentAttempt];
  const deductions: DeductionEvent[] = [];
  let contradiction: string | null = null;

  // Build ordered list of pairs: prioritize (latest vs immediate previous), then other pairs involving latest, then historical pairs
  const pairs: Array<[SimpleAttempt, SimpleAttempt]> = [];
  if (allAttempts.length >= 2) {
    const latest = allAttempts[allAttempts.length - 1];
    for (let i = allAttempts.length - 2; i >= 0; i--) {
      pairs.push([allAttempts[i], latest]);
    }
    for (let i = 0; i < allAttempts.length - 1; i++) {
      for (let j = i + 1; j < allAttempts.length - 1; j++) {
        pairs.push([allAttempts[i], allAttempts[j]]);
      }
    }
  }

  let changed = true;
  let guard = 0;

  while (changed && guard < 60 && !contradiction) {
    changed = false;
    guard++;

    // Rule 1: Pairwise single-unknown-diff comparison
    for (const [a, b] of pairs) {
      let knownDiff = 0;
      const unknownDiffs: Array<{
        index: number;
        statusA: 0 | 1 | null;
        statusB: 0 | 1 | null;
      }> = [];

      for (let i = 0; i < n; i++) {
        if (a.answers[i] === b.answers[i]) continue;
        const statusA = getChoiceKnownStatus(knowledge[i], a.answers[i]);
        const statusB = getChoiceKnownStatus(knowledge[i], b.answers[i]);
        if (statusA !== null && statusB !== null) {
          knownDiff += statusB - statusA;
        } else {
          unknownDiffs.push({ index: i, statusA, statusB });
        }
      }

      if (unknownDiffs.length === 1) {
        const { index, statusA, statusB } = unknownDiffs[0];
        const delta = b.score - a.score - knownDiff;
        const choiceA = a.answers[index];
        const choiceB = b.answers[index];
        const qLabel = `Q${index + 1}`;

        if (statusA === null && statusB === null) {
          if (delta === 1) {
            const res = markConfirmed(knowledge[index], choiceB);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました（正解数増加と既存情報が不一致）`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'confirmed_increase',
                questionIndices: [index],
                choice: choiceB,
                message: `${qLabel}: ${CHOICE_META[choiceB].short} を正解確定（正解数増加）`,
              });
            }
          } else if (delta === -1) {
            const res = markConfirmed(knowledge[index], choiceA);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました（正解数減少と既存情報が不一致）`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'confirmed_decrease',
                questionIndices: [index],
                choice: choiceA,
                message: `${qLabel}: 変更前の ${CHOICE_META[choiceA].short} を正解確定（正解数減少）`,
              });
            }
          } else if (delta === 0) {
            const r1 = markEliminated(knowledge[index], choiceA);
            const r2 = markEliminated(knowledge[index], choiceB);
            if (r1.conflict || r2.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました（全選択肢が不正解扱い）`;
              break;
            }
            if (r1.changed || r2.changed) {
              changed = true;
              deductions.push({
                type: 'eliminated_same',
                questionIndices: [index],
                message: `${qLabel}: ${CHOICE_META[choiceA].short} と ${CHOICE_META[choiceB].short} を不正解確定（正解数変化なし）`,
              });
            }
          } else {
            contradiction = `#${a.attemptNumber}と#${b.attemptNumber}の正解数差に矛盾があります（入力ミスの可能性）`;
            break;
          }
        } else if (statusA === 0 && statusB === null) {
          if (delta === 1) {
            const res = markConfirmed(knowledge[index], choiceB);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'confirmed_increase',
                questionIndices: [index],
                choice: choiceB,
                message: `${qLabel}: ${CHOICE_META[choiceB].short} を正解確定（正解数増加）`,
              });
            }
          } else if (delta === 0) {
            const res = markEliminated(knowledge[index], choiceB);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'eliminated_single',
                questionIndices: [index],
                choice: choiceB,
                message: `${qLabel}: ${CHOICE_META[choiceB].short} を不正解確定（正解数変化なし）`,
              });
            }
          } else {
            contradiction = `#${a.attemptNumber}と#${b.attemptNumber}の正解数差に矛盾があります`;
            break;
          }
        } else if (statusA === null && statusB === 0) {
          if (delta === -1) {
            const res = markConfirmed(knowledge[index], choiceA);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'confirmed_decrease',
                questionIndices: [index],
                choice: choiceA,
                message: `${qLabel}: ${CHOICE_META[choiceA].short} を正解確定（正解数減少）`,
              });
            }
          } else if (delta === 0) {
            const res = markEliminated(knowledge[index], choiceA);
            if (res.conflict) {
              contradiction = `${qLabel} の推論で矛盾が発生しました`;
              break;
            }
            if (res.changed) {
              changed = true;
              deductions.push({
                type: 'eliminated_single',
                questionIndices: [index],
                choice: choiceA,
                message: `${qLabel}: ${CHOICE_META[choiceA].short} を不正解確定（正解数変化なし）`,
              });
            }
          } else {
            contradiction = `#${a.attemptNumber}と#${b.attemptNumber}の正解数差に矛盾があります`;
            break;
          }
        }
      }
    }

    if (contradiction) break;

    // Rule 2: 3 eliminated -> remaining 1 auto-confirmed
    for (let i = 0; i < n; i++) {
      const q = knowledge[i];
      if (q.confirmed === null && q.eliminated.length === 3) {
        const remaining = ALL_CHOICES.find((c) => !q.eliminated.includes(c));
        if (remaining) {
          markConfirmed(q, remaining);
          changed = true;
          deductions.push({
            type: 'confirmed_last_remaining',
            questionIndices: [i],
            choice: remaining,
            message: `Q${i + 1}: 3択不正解のため残り ${CHOICE_META[remaining].short} を自動正解確定`,
          });
        }
      }
    }

    // Rule 3 & 4: Batch All-Wrong and Batch All-Correct across all attempts
    for (const att of allAttempts) {
      let knownCorrect = 0;
      const activeIndices: number[] = [];

      for (let i = 0; i < n; i++) {
        const status = getChoiceKnownStatus(knowledge[i], att.answers[i]);
        if (status === 1) {
          knownCorrect++;
        } else if (status === null) {
          activeIndices.push(i);
        }
      }

      const remainingScore = att.score - knownCorrect;

      if (remainingScore < 0 || remainingScore > activeIndices.length) {
        contradiction = `#${att.attemptNumber} の正解数 (${att.score}問) が確定済み情報と矛盾しています。入力内容を確認するか履歴をロールバックしてください。`;
        break;
      }

      if (activeIndices.length > 0 && remainingScore === 0) {
        const affected: number[] = [];
        for (const idx of activeIndices) {
          const res = markEliminated(knowledge[idx], att.answers[idx]);
          if (res.conflict) {
            contradiction = `Q${idx + 1} の一括消去で矛盾が発生しました`;
            break;
          }
          if (res.changed) affected.push(idx);
        }
        if (contradiction) break;
        if (affected.length > 0) {
          changed = true;
          const labels = affected.map((i) => `Q${i + 1}(${att.answers[i]})`).join(', ');
          deductions.push({
            type: 'batch_all_wrong',
            questionIndices: affected,
            message: `一括推論(#${att.attemptNumber}): 未確定の正解数0のため ${labels} をすべて不正解確定`,
          });
        }
      } else if (activeIndices.length > 0 && remainingScore === activeIndices.length) {
        const affected: number[] = [];
        for (const idx of activeIndices) {
          const res = markConfirmed(knowledge[idx], att.answers[idx]);
          if (res.conflict) {
            contradiction = `Q${idx + 1} の一括確定で矛盾が発生しました`;
            break;
          }
          if (res.changed) affected.push(idx);
        }
        if (contradiction) break;
        if (affected.length > 0) {
          changed = true;
          const labels = affected.map((i) => `Q${i + 1}(${att.answers[i]})`).join(', ');
          deductions.push({
            type: 'batch_all_correct',
            questionIndices: affected,
            message: `一括推論(#${att.attemptNumber}): 未確定問すべて正解のため ${labels} を一括正解確定！`,
          });
        }
      }
    }
  }

  // Final consistency check
  if (!contradiction) {
    for (let i = 0; i < n; i++) {
      if (knowledge[i].confirmed === null && knowledge[i].eliminated.length >= 4) {
        contradiction = `Q${i + 1} の全選択肢が不正解になってしまいました。過去の入力ミスを確認してください。`;
        break;
      }
    }
  }

  const isComplete = n > 0 && knowledge.every((q) => q.confirmed !== null);

  return {
    knowledge,
    deductions,
    contradiction,
    isComplete,
  };
}

/**
 * Recommends the next minimal-change attempt to maximize deduction efficiency
 * while preventing human input errors.
 */
export function suggestNextMove(
  knowledge: readonly QuestionKnowledge[],
  latestAttempt: AttemptRecord | null
): NextMoveSuggestion {
  const n = knowledge.length;
  if (n === 0) {
    return {
      answers: [],
      targetQuestionIndex: null,
      targetFrom: null,
      targetTo: null,
      restoredQuestions: [],
      changedIndices: [],
      headline: '問題数を設定してください',
      detail: '初回テストの問題数（通常10〜13問）を設定すると推論を開始できます。',
      isFirstAttempt: true,
      isReadyToPass: false,
    };
  }

  const allConfirmed = knowledge.every((q) => q.confirmed !== null);
  if (allConfirmed) {
    const perfectAnswers = knowledge.map((q) => q.confirmed as Choice);
    const changedIndices = latestAttempt
      ? perfectAnswers
          .map((c, i) => (latestAttempt.answers[i] !== c ? i : -1))
          .filter((i) => i >= 0)
      : [];
    return {
      answers: perfectAnswers,
      targetQuestionIndex: null,
      targetFrom: null,
      targetTo: null,
      restoredQuestions: [],
      changedIndices,
      headline: '全問の正解が確定しました！',
      detail: 'この確定解答を入力すれば全問正解（満点合格）できます。',
      isFirstAttempt: false,
      isReadyToPass: true,
    };
  }

  if (!latestAttempt || latestAttempt.answers.length !== n) {
    const initialAnswers: Choice[] = knowledge.map((q) => {
      if (q.confirmed !== null) return q.confirmed;
      const firstCandidate = ALL_CHOICES.find((c) => !q.eliminated.includes(c));
      return firstCandidate ?? 1;
    });
    return {
      answers: initialAnswers,
      targetQuestionIndex: null,
      targetFrom: null,
      targetTo: null,
      restoredQuestions: [],
      changedIndices: [],
      headline: '初回テストを自力で解答して記録しましょう',
      detail: '初回に選んだ選択肢とテスト結果の正解数を入力すると、2回目以降の最適手順を自動で提案します。',
      isFirstAttempt: true,
      isReadyToPass: false,
    };
  }

  // Start from latest attempt answers
  const nextAnswers: Choice[] = [...latestAttempt.answers];
  const restoredQuestions: Array<{ index: number; from: Choice; to: Choice }> = [];

  // 1. Restore any newly confirmed answers so score climbs steadily
  for (let i = 0; i < n; i++) {
    const confirmed = knowledge[i].confirmed;
    if (confirmed !== null && nextAnswers[i] !== confirmed) {
      restoredQuestions.push({ index: i, from: nextAnswers[i], to: confirmed });
      nextAnswers[i] = confirmed;
    }
  }

  // 2. Pick the best unconfirmed question to probe next:
  //    Prioritize questions with the most eliminated choices (closest to confirming),
  //    breaking ties by lowest question index.
  let targetIdx: number | null = null;
  let bestEliminatedCount = -1;

  for (let i = 0; i < n; i++) {
    if (knowledge[i].confirmed !== null) continue;
    const elimCount = knowledge[i].eliminated.length;
    if (elimCount > bestEliminatedCount) {
      bestEliminatedCount = elimCount;
      targetIdx = i;
    }
  }

  let targetFrom: Choice | null = null;
  let targetTo: Choice | null = null;

  if (targetIdx !== null) {
    const q = knowledge[targetIdx];
    const currentChoice = nextAnswers[targetIdx];
    const untriedCandidate = ALL_CHOICES.find(
      (c) => !q.eliminated.includes(c) && c !== currentChoice
    );
    if (untriedCandidate) {
      targetFrom = currentChoice;
      targetTo = untriedCandidate;
      nextAnswers[targetIdx] = untriedCandidate;
    }
  }

  const changedIndices = nextAnswers
    .map((c, i) => (latestAttempt.answers[i] !== c ? i : -1))
    .filter((i) => i >= 0);

  const parts: string[] = [];
  if (restoredQuestions.length > 0) {
    const restoreText = restoredQuestions
      .map((r) => `Q${r.index + 1}→${CHOICE_META[r.to].short}`)
      .join('、');
    parts.push(`確定済みの ${restoreText} をセット`);
  }
  if (targetIdx !== null && targetFrom !== null && targetTo !== null) {
    parts.push(
      `Q${targetIdx + 1} を ${CHOICE_META[targetFrom].short} → ${CHOICE_META[targetTo].short} に変更`
    );
  }

  const headline =
    targetIdx !== null && targetTo !== null
      ? `次は Q${targetIdx + 1} を「${CHOICE_META[targetTo].short}」に変更`
      : '次の手順を確認してください';

  const detail =
    parts.length > 0
      ? `${parts.join('し、')}して受験してください（前回からの変更は計${changedIndices.length}問）。`
      : '未確定の選択肢を変更して受験してください。';

  return {
    answers: nextAnswers,
    targetQuestionIndex: targetIdx,
    targetFrom,
    targetTo,
    restoredQuestions,
    changedIndices,
    headline,
    detail,
    isFirstAttempt: false,
    isReadyToPass: false,
  };
}

/**
 * Roll back chapter state cleanly to a specific attempt index (0-based),
 * or pass -1 to roll back to before any attempt was recorded.
 */
export function rollbackChapterToAttempt(
  chapter: ChapterState,
  targetAttemptIndex: number
): ChapterState {
  if (chapter.questionCount === null) return chapter;

  if (targetAttemptIndex < 0) {
    return {
      ...chapter,
      questions: createEmptyKnowledge(chapter.questionCount),
      attempts: [],
      passed: false,
      updatedAt: Date.now(),
    };
  }

  const clamped = Math.min(targetAttemptIndex, chapter.attempts.length - 1);
  const keptAttempts = chapter.attempts.slice(0, clamped + 1);
  const lastKept = keptAttempts[keptAttempts.length - 1];

  return {
    ...chapter,
    questions: cloneKnowledge(lastKept.knowledgeSnapshot),
    attempts: keptAttempts,
    passed: keptAttempts.some((a) => a.score === chapter.questionCount),
    updatedAt: Date.now(),
  };
}
