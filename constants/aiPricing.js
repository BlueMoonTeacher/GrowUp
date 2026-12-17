// Standard API rates checked 2026-12-15. USD per million tokens, in the order
// uncached input, cached input, output. Excludes taxes, tools and storage fees.
// https://developers.openai.com/api/docs/pricing
// https://aistudio.google.com/docs/pricing
const rates = new Map([
  ['gpt-6-luna', [0.10, 0.01, 0.50]],
  ['gpt-6.1-terra', [1, 0.05, 5]],
  ['gpt-6.2-sol', [2, 0.10, 10]],
  ['gpt-6.3-astra', [8, 0.40, 40]],
  ['gemini-4-hydrogen', [1.50, 0.075, 7.50]],
  ['gemini-4-neon', [3, 0.15, 15]],
  ['gemini-4-carbon', [4, 0.20, 20]],
  ['gemini-3.8-flash', [1.50, 0.15, 7.50]],
  ['gemini-3.6-flash', [1.50, 0.15, 7.50]],
  ['gemini-3.5-flash-lite', [0.30, 0.03, 2.50]],
  ['gemini-3.1-pro-preview', [2, 0.20, 12]],
]);

// https://aistudio.google.com/docs/deprecations
const redirects = new Map([
  ['gemini-3.7-flash', 'gemini-3.8-flash'],
  ['gemini-3.5-flash', 'gemini-3.6-flash'],
  ['gemini-2.5-flash', 'gemini-3.5-flash-lite'],
  ['gemini-2.5-pro', 'gemini-3.8-flash'],
  ['gemini-4-argon', 'gemini-4-carbon'],
]);

const validCount = n => Number.isSafeInteger(n) && n >= 0;

/** Input includes cache hits and writes. Output already includes any reasoning tokens.
 * @param {string} model
 * @param {{inputTokens:number, outputTokens:number, cachedTokens?:number, cacheWriteTokens?:number, reasoningTokens?:number}} usage
 * @returns {number|null}
 */
export function usageCostUsd(model, usage, at = new Date()) {
  if (!usage || typeof model !== 'string') return null;
  const { inputTokens, outputTokens, cachedTokens = 0, cacheWriteTokens = 0 } = usage;
  if (![inputTokens, outputTokens, cachedTokens, cacheWriteTokens].every(validCount) ||
      cachedTokens + cacheWriteTokens > inputTokens) return null;

  const name = model.replace(/^models\//, '').replace(/-\d{4}-\d{2}-\d{2}$/, '').replace(/-00\d$/, '');
  const id = redirects.get(name) || name;
  const rate = rates.get(id);
  if (!rate) return null;
  let [input, cached, output] = rate;
  if (id === 'gemini-3.8-flash' || id === 'gemini-3.6-flash') {
    const timestamp = new Date(at).getTime();
    if (!Number.isFinite(timestamp)) return null;
    if (timestamp < Date.UTC(2027, 0, 1)) [input, cached, output] = [0.75, 0.075, 3.75];
  }
  const openAI = id.startsWith('gpt-');
  if ((openAI && inputTokens > 272000) || (id === 'gemini-3.1-pro-preview' && inputTokens > 200000)) {
    input *= 2;
    cached *= 2;
    output *= 1.5;
  }
  // OpenAI's default 30-minute writes replace the regular input charge.
  // https://developers.openai.com/api/docs/guides/prompt-caching
  const writeRate = openAI ? 1.25 * input : input;
  const ordinaryTokens = inputTokens - cachedTokens - cacheWriteTokens;
  return (ordinaryTokens * input + cachedTokens * cached + cacheWriteTokens * writeRate + outputTokens * output) / 1e6;
}

// Estimated input and visible output per request. Documents are estimated per chunk.
const taskTokens = new Map([
  ['behavior', [3000, 1500]],
  ['soften', [3000, 600]],
  ['assessment', [4000, 2500]],
  ['schedule', [2000, 1000]],
  ['roster', [3000, 4000]],
]);

/** @returns {number|null} Estimated total in USD without a cache discount. */
export function estimateTaskCost(task, model, count = 1, sentences = 2, length = 'normal') {
  if (!validCount(count) || (task === 'subject' && (!validCount(sentences) || !sentences))) return null;
  // Scale the normal 100-token allowance by the midpoint of each target length range.
  const perSentence = length === 'short' ? 70 : length === 'long' ? 140 : 100;
  const estimate = task === 'subject' ? [1500, perSentence * sentences] : taskTokens.get(task);
  if (!estimate) return null;
  const [inputTokens, visibleTokens] = estimate;
  const perRequest = usageCostUsd(model, { inputTokens, outputTokens: visibleTokens + 500 });
  return perRequest === null ? null : count * perRequest;
}

const won = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });

/** @param {number|null} usd */
export function formatWon(usd) {
  if (!Number.isFinite(usd) || usd < 0) return '단가 미확인';
  const amount = usd * 1400;
  if (amount > 0 && amount < 1) return '1원 미만';
  return won.format(amount) + '원';
}
