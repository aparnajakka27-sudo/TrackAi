import { describe, it, expect } from 'vitest';
import {
  evaluateVerificationAnswers,
  normalizeVerificationText,
  scoreSingleAnswer,
} from '../server/services/verificationService.js';

describe('Ownership Verification Service', () => {
  it('normalizes punctuation, casing, and whitespace safely', () => {
    expect(normalizeVerificationText('  Blue   Sticker! #42 ')).toBe('blue sticker 42');
  });

  it('scores exact and minor-typo answers highly while rejecting wrong answers', () => {
    expect(scoreSingleAnswer('Blue Octopus Sticker', 'blue octopus sticker')).toBe(1);
    expect(scoreSingleAnswer('blue octpus sticker', 'blue octopus sticker')).toBeGreaterThan(0.85);
    expect(scoreSingleAnswer('red apple', 'blue octopus sticker')).toBeLessThan(0.3);
  });

  it('approves strong answers, escalates borderline answers, and rejects mismatched answers', () => {
    const questions = [
      { id: 'q1', private_attribute_id: 'a1' },
      { id: 'q2', private_attribute_id: 'a2' },
    ];
    const privateAttrs = [
      { id: 'a1', expected_answer: 'Chase Sapphire' },
      { id: 'a2', expected_answer: 'Dog photo on lockscreen' },
    ];

    const approved = evaluateVerificationAnswers(questions, privateAttrs, [
      { question_id: 'q1', answer: 'Chase Sapphire' },
      { question_id: 'q2', answer: 'dog photo on lockscreen' },
    ]);
    expect(approved.outcome).toBe('approved');
    expect(approved.matchRatio).toBeGreaterThanOrEqual(0.85);

    const escalated = evaluateVerificationAnswers(questions, privateAttrs, [
      { question_id: 'q1', answer: 'Chase' },
      { question_id: 'q2', answer: 'photo on screen' },
    ]);
    expect(escalated.outcome).toBe('escalated');

    const rejected = evaluateVerificationAnswers(questions, privateAttrs, [
      { question_id: 'q1', answer: 'Wells Fargo' },
      { question_id: 'q2', answer: 'Plain black background' },
    ]);
    expect(rejected.outcome).toBe('rejected');
    expect(rejected.matchRatio).toBeLessThan(0.45);
  });
});
