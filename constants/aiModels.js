import { geminiModelLabel, normalizeGeminiModel } from './geminiModels.js';
export { estimateTaskCost, formatWon, usageCostUsd } from './aiPricing.js';

export const OPENAI_MODELS = [
  { value: 'gpt-6.1-terra', label: 'GPT-6.1 Terra' },
  { value: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  { value: 'gpt-6.3-astra', label: 'GPT-6.3 Astra' },
  { value: 'gpt-6-luna', label: 'GPT-6 Luna' },
];

export function isOpenAIModel(id) {
  return OPENAI_MODELS.some(m => m.value === id);
}

/** @param {string} [model] */
export function normalizeAIModel(model) {
  if (isOpenAIModel(model)) return model;
  if (model && !model.startsWith('gemini-')) throw new Error('AI 설정에서 지원하는 모델을 선택해 주세요.');
  return normalizeGeminiModel(model);
}

export function aiModelLabel(id) {
  if (id === 'unsupported') return '지원하지 않는 모델';
  const model = OPENAI_MODELS.find(m => m.value === id);
  return model?.label ?? (id.startsWith('gemini-') ? 'Gemini ' + geminiModelLabel(id).split(' (')[0] : id);
}
