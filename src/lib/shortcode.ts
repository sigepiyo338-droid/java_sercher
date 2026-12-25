import type { Choice } from '../types';

/**
 * Format an array of 4-choice answers into a compact URL-bar friendly string.
 * Example: [1, 2, 4, 3, 1, 1, 2, 4, 3, 2] -> "1243-1124-32"
 */
export function formatShortCode(answers: readonly Choice[], groupSize = 4): string {
  const digits = answers.join('');
  if (groupSize <= 0) return digits;
  const chunks: string[] = [];
  for (let i = 0; i < digits.length; i += groupSize) {
    chunks.push(digits.slice(i, i + groupSize));
  }
  return chunks.join('-');
}

/**
 * Parse a compact string (ignoring dashes, spaces, slashes, etc.) back into Choice[].
 * Returns null if any invalid digit exists or if expectedLength doesn't match.
 */
export function parseShortCode(
  input: string,
  expectedLength?: number
): { answers: Choice[] } | { error: string } {
  const cleaned = input.replace(/[\s\-_.,/]/g, '');
  if (cleaned.length === 0) {
    return { error: '解答コードを入力してください（例: 1243-1124-32）' };
  }
  if (!/^[1-4]+$/.test(cleaned)) {
    return { error: '使用できる数字は 1〜4 のみです（ハイフンや空白は無視されます）' };
  }
  if (expectedLength !== undefined && cleaned.length !== expectedLength) {
    return {
      error: `問題数（${expectedLength}問）と桁数（${cleaned.length}桁）が一致しません`,
    };
  }
  const answers = Array.from(cleaned).map((ch) => Number(ch) as Choice);
  return { answers };
}
