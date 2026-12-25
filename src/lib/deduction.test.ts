import { describe, expect, it } from 'vitest';
import {
  createEmptyKnowledge,
  evaluateAttemptAndDeduce,
  rollbackChapterToAttempt,
  suggestNextMove,
} from './deduction';
import { formatShortCode, parseShortCode } from './shortcode';
import type { AttemptRecord, ChapterState, Choice } from '../types';

function makeAttempt(
  attemptNumber: number,
  answers: Choice[],
  score: number,
  prevKnowledge = createEmptyKnowledge(answers.length),
  pastAttempts: AttemptRecord[] = []
) {
  const result = evaluateAttemptAndDeduce(prevKnowledge, pastAttempts, answers, score);
  const record: AttemptRecord = {
    id: `att-${attemptNumber}`,
    attemptNumber,
    timestamp: 1000 * attemptNumber,
    answers,
    score,
    deductions: result.deductions,
    knowledgeSnapshot: result.knowledge,
  };
  return { result, record };
}

describe('Mastermind deduction engine', () => {
  it('Rule 1: score increases by +1 -> confirms new choice', () => {
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    const a2 = makeAttempt(2, [2, 1, 1, 1], 2, a1.result.knowledge, [a1.record]);

    expect(a2.result.contradiction).toBeNull();
    expect(a2.result.knowledge[0].confirmed).toBe(2);
    expect(a2.result.knowledge[0].eliminated).toEqual([1, 3, 4]);
  });

  it('Rule 2: score decreases by -1 -> confirms previous choice', () => {
    const a1 = makeAttempt(1, [1, 1, 1, 1], 2);
    const a2 = makeAttempt(2, [2, 1, 1, 1], 1, a1.result.knowledge, [a1.record]);

    expect(a2.result.contradiction).toBeNull();
    expect(a2.result.knowledge[0].confirmed).toBe(1);
  });

  it('Rule 3 + 4: score unchanged eliminates both, and 3 eliminated confirms 4th automatically', () => {
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    const a2 = makeAttempt(2, [2, 1, 1, 1], 1, a1.result.knowledge, [a1.record]);
    expect(a2.result.knowledge[0].confirmed).toBeNull();
    expect(a2.result.knowledge[0].eliminated).toEqual([1, 2]);

    const a3 = makeAttempt(3, [3, 1, 1, 1], 1, a2.result.knowledge, [a1.record, a2.record]);
    expect(a3.result.knowledge[0].confirmed).toBe(4);
    expect(a3.result.knowledge[0].eliminated).toEqual([1, 2, 3]);
  });

  it('Advanced Batch All-Wrong: when score equals confirmed count, all other selected choices are eliminated', () => {
    // 4 questions: true answers = [1, 2, 3, 4]
    // Attempt 1: [1, 1, 1, 1] -> score 1
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    // Attempt 2: [2, 1, 1, 1] -> score 0 -> Q1 confirmed = 1 AND in Attempt 1 remaining score = 1 - 1 = 0
    // Therefore Q2(1), Q3(1), Q4(1) must ALL be eliminated immediately!
    const a2 = makeAttempt(2, [2, 1, 1, 1], 0, a1.result.knowledge, [a1.record]);

    expect(a2.result.contradiction).toBeNull();
    expect(a2.result.knowledge[0].confirmed).toBe(1);
    expect(a2.result.knowledge[1].eliminated).toContain(1);
    expect(a2.result.knowledge[2].eliminated).toContain(1);
    expect(a2.result.knowledge[3].eliminated).toContain(1);
  });

  it('Advanced Batch All-Correct: when remaining score equals active unconfirmed count, all active choices confirm', () => {
    // 4 questions: true answers = [1, 2, 2, 2]
    // Attempt 1: [1, 2, 2, 2] -> score 4 -> all 4 confirmed immediately!
    const a1 = makeAttempt(1, [1, 2, 2, 2], 4);
    expect(a1.result.isComplete).toBe(true);
    expect(a1.result.knowledge.map((q) => q.confirmed)).toEqual([1, 2, 2, 2]);
  });

  it('Supports restoring confirmed choice AND probing next question in a single attempt', () => {
    // True answers = [1, 3, 4, 2]
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    // Change Q1: 1 -> 2, score drops 1 -> 0 => Q1 confirmed=1, and Q2/Q3/Q4 choice 1 eliminated!
    const a2 = makeAttempt(2, [2, 1, 1, 1], 0, a1.result.knowledge, [a1.record]);

    const suggestion = suggestNextMove(a2.result.knowledge, a2.record);
    // Should restore Q1 to 1 AND change Q2 to 2
    expect(suggestion.answers).toEqual([1, 2, 1, 1]);
    expect(suggestion.restoredQuestions).toEqual([{ index: 0, from: 2, to: 1 }]);
    expect(suggestion.targetQuestionIndex).toBe(1);
    expect(suggestion.targetTo).toBe(2);

    // Submit suggested move: true score for [1, 2, 1, 1] is 1 (only Q1 is right)
    const a3 = makeAttempt(3, suggestion.answers, 1, a2.result.knowledge, [a1.record, a2.record]);
    expect(a3.result.contradiction).toBeNull();
    // Q2(2) should now be eliminated (along with 1)!
    expect(a3.result.knowledge[1].eliminated).toEqual([1, 2]);

    // Next move should continue probing Q2 (since it has 2 eliminated choices!) -> try 3
    const s4 = suggestNextMove(a3.result.knowledge, a3.record);
    expect(s4.targetQuestionIndex).toBe(1);
    expect(s4.targetTo).toBe(3);
  });

  it('Detects contradictory score input clearly', () => {
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    // Changing only 1 question cannot jump score by +3
    const a2 = makeAttempt(2, [2, 1, 1, 1], 4, a1.result.knowledge, [a1.record]);
    expect(a2.result.contradiction).not.toBeNull();
  });

  it('Rolls back chapter state cleanly to any previous attempt', () => {
    const a1 = makeAttempt(1, [1, 1, 1, 1], 1);
    const a2 = makeAttempt(2, [2, 1, 1, 1], 2, a1.result.knowledge, [a1.record]);

    const chapter: ChapterState = {
      chapterNumber: 1,
      questionCount: 4,
      questions: a2.result.knowledge,
      attempts: [a1.record, a2.record],
      passed: false,
      updatedAt: 2000,
    };

    const rolledTo1 = rollbackChapterToAttempt(chapter, 0);
    expect(rolledTo1.attempts).toHaveLength(1);
    expect(rolledTo1.questions[0].confirmed).toBeNull();

    const rolledToStart = rollbackChapterToAttempt(chapter, -1);
    expect(rolledToStart.attempts).toHaveLength(0);
    expect(rolledToStart.questions).toEqual(createEmptyKnowledge(4));
  });
});

describe('Short code formatting and parsing', () => {
  it('formats and parses grouped 4-digit codes', () => {
    const answers: Choice[] = [1, 2, 4, 3, 1, 1, 2, 4, 3, 2];
    const code = formatShortCode(answers);
    expect(code).toBe('1243-1124-32');

    const parsed = parseShortCode('1243 1124-32', 10);
    expect('answers' in parsed && parsed.answers).toEqual(answers);
  });

  it('rejects invalid characters and wrong length', () => {
    expect('error' in parseShortCode('1254', 4)).toBe(true);
    expect('error' in parseShortCode('123', 4)).toBe(true);
  });
});
