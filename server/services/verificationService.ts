import { getEnv } from '../config/env.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createNotification } from './notificationService.js';
import type {
  PrivateItemAttributeOwner,
  VerificationQuestion,
  VerificationRequest,
} from '../../shared/types.js';

export function normalizeVerificationText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * Server-side comparison of claimant answer against expected private attribute.
 * Never returns expected_answer to caller.
 */
export function scoreSingleAnswer(submittedRaw: string, expectedRaw: string): number {
  const submitted = normalizeVerificationText(submittedRaw);
  const expected = normalizeVerificationText(expectedRaw);

  if (!submitted || !expected) return 0;
  if (submitted === expected) return 1;

  // Substring containment for concise identifiers (e.g. sticker name, serial suffix)
  if (expected.length >= 4 && (submitted.includes(expected) || expected.includes(submitted))) {
    const ratio = Math.min(submitted.length, expected.length) / Math.max(submitted.length, expected.length);
    if (ratio >= 0.65) return 0.9;
  }

  // Token overlap
  const subTokens = new Set(submitted.split(' ').filter(Boolean));
  const expTokens = new Set(expected.split(' ').filter(Boolean));
  let hits = 0;
  for (const t of expTokens) {
    if (subTokens.has(t)) hits++;
  }
  const tokenRatio = expTokens.size > 0 ? hits / expTokens.size : 0;

  // Edit distance tolerance for minor typos
  const maxLen = Math.max(submitted.length, expected.length);
  const dist = levenshtein(submitted, expected);
  const editSim = maxLen > 0 ? Math.max(0, 1 - dist / maxLen) : 0;

  return Number(Math.max(tokenRatio, editSim).toFixed(3));
}

export function evaluateVerificationAnswers(
  questions: Array<{ id: string; private_attribute_id: string }>,
  privateAttributes: Array<Pick<PrivateItemAttributeOwner, 'id' | 'expected_answer'>>,
  submittedAnswers: Array<{ question_id: string; answer: string }>
): {
  matchRatio: number;
  outcome: 'approved' | 'escalated' | 'rejected';
  notes: string;
} {
  const env = getEnv();
  const attrMap = new Map(privateAttributes.map((a) => [a.id, a.expected_answer]));
  const ansMap = new Map(submittedAnswers.map((a) => [a.question_id, a.answer]));

  if (questions.length === 0) {
    return {
      matchRatio: 0.5,
      outcome: 'escalated',
      notes: 'No private verification attributes configured; escalated for manual admin review.',
    };
  }

  let totalScore = 0;
  for (const q of questions) {
    const expected = attrMap.get(q.private_attribute_id) ?? '';
    const submitted = ansMap.get(q.id) ?? '';
    totalScore += scoreSingleAnswer(submitted, expected);
  }

  const matchRatio = Number((totalScore / questions.length).toFixed(3));

  if (matchRatio >= env.verificationAutoApproveThreshold) {
    return {
      matchRatio,
      outcome: 'approved',
      notes: 'Submitted verification answers strongly matched private item attributes.',
    };
  }
  if (matchRatio >= env.verificationEscalateThreshold) {
    return {
      matchRatio,
      outcome: 'escalated',
      notes: 'Partial or ambiguous match with private attributes; escalated for human administrator review.',
    };
  }
  return {
    matchRatio,
    outcome: 'rejected',
    notes: 'Submitted answers did not match the private verification attributes.',
  };
}

export async function provisionApprovedRecoveryAndChat(params: {
  verificationRequestId: string;
  matchId: string;
  lostReportId: string | null;
  foundReportId: string;
  claimantId: string;
  finderId: string;
  adminConfirmedBy?: string;
}): Promise<void> {
  const supabase = getServiceSupabase();

  await supabase
    .from('matches')
    .update({ status: 'verified' })
    .eq('id', params.matchId);

  if (params.lostReportId) {
    await supabase.from('recovery_records').upsert(
      {
        match_id: params.matchId,
        verification_request_id: params.verificationRequestId,
        lost_report_id: params.lostReportId,
        found_report_id: params.foundReportId,
        owner_id: params.claimantId,
        finder_id: params.finderId,
        admin_confirmed_by: params.adminConfirmedBy ?? null,
        status: 'scheduled',
      },
      { onConflict: 'match_id' }
    );

    await supabase
      .from('lost_reports')
      .update({ status: 'recovery_in_progress' })
      .eq('id', params.lostReportId);
  }

  await supabase
    .from('found_reports')
    .update({ status: 'recovery_in_progress' })
    .eq('id', params.foundReportId);

  // Provision safe in-app conversation if participants are distinct
  if (params.claimantId !== params.finderId) {
    await supabase.from('conversations').upsert(
      {
        match_id: params.matchId,
        participant_a: params.claimantId,
        participant_b: params.finderId,
      },
      { onConflict: 'match_id' }
    );
  }
}

export async function createOrGetVerificationRequest(
  matchId: string,
  claimantId: string
): Promise<VerificationRequest> {
  const supabase = getServiceSupabase();
  const env = getEnv();

  const { data: match, error: matchErr } = await supabase
    .from('matches')
    .select('*, lost_reports(*), found_reports(*)')
    .eq('id', matchId)
    .single();

  if (matchErr || !match) {
    throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match record not found.');
  }

  const lostReport = match.lost_reports;
  const foundReport = match.found_reports;

  if (!foundReport) {
    throw new HttpError(404, 'FOUND_REPORT_NOT_FOUND', 'Associated found report not found.');
  }

  if (foundReport.user_id === claimantId) {
    throw new HttpError(400, 'SELF_CLAIM_FORBIDDEN', 'You cannot submit a claim on your own found report.');
  }

  if (lostReport && lostReport.user_id !== claimantId) {
    throw new HttpError(
      403,
      'CLAIMANT_MISMATCH',
      'Only the owner of the lost report in this match can request ownership verification.'
    );
  }

  // Return existing request if already created
  const { data: existing } = await supabase
    .from('verification_requests')
    .select('*')
    .eq('match_id', matchId)
    .eq('claimant_id', claimantId)
    .maybeSingle();

  if (existing) {
    const { data: questions } = await supabase
      .from('verification_questions')
      .select('id, verification_request_id, private_attribute_id, question_prompt, hint, sort_order')
      .eq('verification_request_id', existing.id)
      .order('sort_order', { ascending: true });

    const { data: attempts } = await supabase
      .from('verification_attempts')
      .select('id, verification_request_id, attempt_number, submitted_answers, match_ratio, outcome, notes, created_at')
      .eq('verification_request_id', existing.id)
      .order('attempt_number', { ascending: true });

    return {
      ...(existing as VerificationRequest),
      questions: (questions ?? []) as VerificationQuestion[],
      attempts: attempts ?? [],
    };
  }

  // Fetch private attributes for the found item (prompts only copied into verification_questions)
  const { data: privAttrs } = await supabase
    .from('private_item_attributes')
    .select('id, question_prompt, hint')
    .eq('report_type', 'found')
    .eq('report_id', foundReport.id)
    .order('created_at', { ascending: true });

  const { data: createdReq, error: createErr } = await supabase
    .from('verification_requests')
    .insert({
      match_id: matchId,
      claimant_id: claimantId,
      found_report_id: foundReport.id,
      lost_report_id: lostReport?.id ?? null,
      status: 'pending',
      attempt_count: 0,
      max_attempts: env.verificationMaxAttempts,
    })
    .select('*')
    .single();

  if (createErr || !createdReq) {
    throw new HttpError(500, 'VERIFICATION_CREATE_FAILED', 'Failed to create verification request.');
  }

  let createdQuestions: VerificationQuestion[] = [];
  if (privAttrs && privAttrs.length > 0) {
    const rows = privAttrs.map((attr, idx) => ({
      verification_request_id: createdReq.id,
      private_attribute_id: attr.id,
      question_prompt: attr.question_prompt,
      hint: attr.hint ?? null,
      sort_order: idx,
    }));
    const { data: insertedQs } = await supabase
      .from('verification_questions')
      .insert(rows)
      .select('id, verification_request_id, private_attribute_id, question_prompt, hint, sort_order');

    createdQuestions = (insertedQs ?? []) as VerificationQuestion[];
  }

  await supabase
    .from('matches')
    .update({ status: 'verification_pending' })
    .eq('id', matchId);

  await createNotification({
    user_id: foundReport.user_id,
    type: 'verification_request',
    title: 'Ownership Verification Started',
    body: `A claimant has initiated ownership verification for "${foundReport.title}".`,
    link_path: `/matches/${matchId}`,
  });

  return {
    ...(createdReq as VerificationRequest),
    questions: createdQuestions,
    attempts: [],
  };
}
