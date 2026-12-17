import { auth } from '../firebase';
import { isOpenAIModel } from '../constants/aiModels';

export type AiProvider = 'gemini' | 'openai';

export interface AiKeyStatus {
  configured: boolean;
  lastFour?: string;
}

interface AiGenerateRequest {
  model: string;
  exactModel?: boolean;
  contents: unknown;
  config?: unknown;
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

const LOCAL_API_ORIGIN = 'https://v1-01-30846565412.asia-northeast3.run.app';

function getApiUrl(path: string): string {
  if (typeof window !== 'undefined' && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')) {
    return `${LOCAL_API_ORIGIN}${path}`;
  }
  return path;
}

async function getAuthorizationHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('로그인이 필요합니다.');
  }
  return `Bearer ${await user.getIdToken()}`;
}

async function requestApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authorization = await getAuthorizationHeader();
  const response = await fetch(getApiUrl(path), {
    ...init,
    headers: {
      Authorization: authorization,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = await response.json() as ApiErrorBody;
    } catch {
      // 서버가 JSON 오류 본문을 반환하지 못한 경우 기본 문구를 사용한다.
    }
    const fallbackMessage = response.status === 504
      ? 'AI 분석 시간이 너무 오래 걸려 중단되었습니다. 잠시 후 다시 시도해 주세요.'
      : response.status === 413
        ? '첨부파일이 너무 큽니다. 파일 크기를 줄여 다시 시도해 주세요.'
        : '보안 API 요청을 처리하지 못했습니다.';
    throw new Error(body.error?.message || fallbackMessage);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export function getAiKeyStatus(provider: AiProvider) {
  return requestApi<AiKeyStatus>('/api/' + provider + '-key');
}

export function saveAiKey(provider: AiProvider, apiKey: string) {
  return requestApi<AiKeyStatus>('/api/' + provider + '-key', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  });
}

export function deleteAiKey(provider: AiProvider): Promise<void> {
  return requestApi<void>('/api/' + provider + '-key', { method: 'DELETE' });
}

export function getGeminiModels(signal: AbortSignal) {
  return requestApi<{ models: string[] }>('/api/gemini/models', { signal });
}

export interface GenerationResult {
  text: string;
  modelVersion?: string;
  usage?: { inputTokens: number; outputTokens: number; costUsd: number | null };
}

export function generateAIContent(request: AiGenerateRequest) {
  const provider = isOpenAIModel(request.model) ? 'openai' : 'gemini';
  return requestApi<GenerationResult>('/api/' + provider + '/generate', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export interface UsageSummary {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  unpriced: number;
  costUsd: number;
}

export function getAiUsage(signal: AbortSignal) {
  return requestApi<{ models: UsageSummary[] }>('/api/ai/usage', { signal });
}
