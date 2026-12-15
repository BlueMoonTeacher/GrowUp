import { FieldValue } from 'firebase-admin/firestore';
import { usageCostUsd } from '../constants/aiPricing.js';

const tokens = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const ledger = (db, uid) => db.collection('_privateAiUsage').doc(uid).collection('models');

export function geminiUsage(data) {
  if (!data) return undefined;
  const inputTokens = tokens(data.promptTokenCount) + tokens(data.toolUsePromptTokenCount);
  const reasoningTokens = tokens(data.thoughtsTokenCount);
  return {
    inputTokens,
    cachedTokens: tokens(data.cachedContentTokenCount),
    outputTokens: Math.max(tokens(data.totalTokenCount) - inputTokens, tokens(data.candidatesTokenCount) + reasoningTokens),
    reasoningTokens,
  };
}

// Accumulate only counters and the cost at request time. Never persist prompts, student details or replies.
export async function recordUsage(db, uid, requested, version, usage) {
  if (!usage || !(tokens(usage.inputTokens) + tokens(usage.outputTokens))) return;
  const model = typeof version === 'string' && /^(?:gemini|gpt)-[a-z0-9.-]{1,90}$/i.test(version) ? version : requested;
  const cost = usageCostUsd(model, usage) ?? usageCostUsd(requested, usage);
  const inc = FieldValue.increment;
  await ledger(db, uid).doc(model).set({
    calls: inc(1),
    inputTokens: inc(tokens(usage.inputTokens)),
    outputTokens: inc(tokens(usage.outputTokens)),
    reasoningTokens: inc(tokens(usage.reasoningTokens)),
    cachedTokens: inc(tokens(usage.cachedTokens)),
    unpriced: inc(cost == null ? 1 : 0),
    costNanoUsd: inc(Math.round((cost ?? 0) * 1e9)),
  }, { merge: true });
  return { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costUsd: cost };
}

export async function readUsage(db, uid) {
  const snapshot = await ledger(db, uid).get();
  return snapshot.docs.map(doc => {
    const { calls, inputTokens, outputTokens, reasoningTokens, cachedTokens, unpriced, costNanoUsd } = doc.data();
    return { model: doc.id, calls, inputTokens, outputTokens, reasoningTokens, cachedTokens, unpriced, costUsd: costNanoUsd / 1e9 };
  });
}
