import type { AppSettings } from '../App';
import { isOpenAIModel, normalizeAIModel } from '../constants/aiModels';
import { isGeminiModelId } from '../constants/geminiModels';

export const aiTasks = {
  subject: '교과평어·세특',
  behavior: '행동특성 및 종합의견',
  soften: '행발 표현 순화',
  assessment: '평가계획서 분석',
  roster: '학생 명단 추출',
  schedule: '일정 이미지 분석',
};
export type AiTask = keyof typeof aiTasks;
export const taskKeys = Object.keys(aiTasks) as AiTask[];
export type TaskModels = Partial<Record<AiTask, string>>;

export const recommendedModels: Required<TaskModels> = {
  subject: 'gpt-6.1-terra',
  behavior: 'gpt-6.2-sol',
  soften: 'gpt-6.2-sol',
  assessment: 'gemini-4-hydrogen',
  roster: 'gemini-4-hydrogen',
  schedule: 'gemini-4-hydrogen',
};

export function resolveTaskModel(settings: AppSettings | undefined, task: AiTask) {
  const override = settings?.aiTaskModels?.[task];
  // A saved model may be newer than this client. Keep the task blocked until a valid model is chosen.
  if (override && !isOpenAIModel(override) && !isGeminiModelId(override)) return 'unsupported';
  return normalizeAIModel(override || settings?.geminiModel);
}

export function hasModelKey(settings: AppSettings | undefined, model: string) {
  return isOpenAIModel(model) ? !!settings?.openaiKeyConfigured : isGeminiModelId(model) && !!settings?.geminiKeyConfigured;
}
