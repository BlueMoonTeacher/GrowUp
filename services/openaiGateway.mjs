import { isOpenAIModel } from '../constants/aiModels.js';

const messages = {
  request: [400, 'openai-invalid-request', '요청 형식이 올바르지 않습니다. 모델과 입력 내용을 확인해 주세요.'],
  file: [400, 'openai-invalid-file', 'PDF, JPG, PNG, WebP 또는 정지 GIF 파일을 사용해 주세요. HEIC 사진은 JPG로 변환해 주세요.'],
  key: [403, 'openai-key-rejected', 'OpenAI API 키와 해당 프로젝트의 모델 사용 권한을 확인해 주세요.'],
  model: [404, 'openai-model-unavailable', '이 프로젝트에서 선택한 OpenAI 모델을 사용할 수 없습니다. 다른 모델을 선택해 주세요.'],
  quota: [429, 'openai-quota-exhausted', 'OpenAI API 잔액과 프로젝트 사용 한도를 확인해 주세요.'],
  busy: [429, 'openai-rate-limit', 'OpenAI 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.'],
  timeout: [504, 'openai-timeout', 'OpenAI 응답 시간이 초과되었습니다. 자료를 나누어 다시 시도해 주세요.'],
  refusal: [422, 'openai-refusal', 'OpenAI가 이 요청에 답변하지 않았습니다. 입력 내용을 확인해 주세요.'],
  incomplete: [422, 'openai-incomplete', '응답이 도중에 중단되었습니다. 입력 자료를 나누어 다시 시도해 주세요.'],
  response: [502, 'openai-invalid-response', 'OpenAI에서 완성된 답변을 받지 못했습니다. 다시 시도해 주세요.'],
  service: [502, 'openai-request-failed', 'OpenAI에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
};

// Keep provider messages, prompts, credentials and malformed output out of exceptions and logs.
class GatewayError extends Error {
  constructor(kind, metadata) {
    const [status, code, message] = messages[kind];
    super(message);
    Object.assign(this, { kind, status, code }, metadata);
  }
}

export function classifyOpenAIError(error) {
  return error instanceof GatewayError ? messages[error.kind] : messages.service;
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Only translate the schema subset used by GrowUp. Strict output requires every object to be closed.
function toSchema(node, depth = 0) {
  if (!isObject(node) || depth > 10 || typeof node.type !== 'string') throw new GatewayError('request');
  const type = node.type.toLowerCase();
  const schema = { type };
  if (typeof node.description === 'string') schema.description = node.description;
  if (type === 'object') {
    if (!isObject(node.properties)) throw new GatewayError('request');
    schema.properties = Object.fromEntries(Object.entries(node.properties).map(([key, child]) =>
      [key, toSchema(child, depth + 1)]));
    schema.required = Object.keys(schema.properties);
    schema.additionalProperties = false;
  } else if (type === 'array') {
    schema.items = toSchema(node.items, depth + 1);
  } else if (!['string', 'number', 'integer', 'boolean'].includes(type)) {
    throw new GatewayError('request');
  }
  return schema;
}

function toContent(part) {
  if (!isObject(part)) throw new GatewayError('request');
  if ('text' in part) {
    if (typeof part.text !== 'string' || !part.text.trim() || 'inlineData' in part) throw new GatewayError('request');
    return { type: 'input_text', text: part.text };
  }
  if (!isObject(part.inlineData)) throw new GatewayError('request');
  const { data, mimeType } = part.inlineData;
  if (typeof data !== 'string' || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new GatewayError('file');
  }
  if (mimeType === 'application/pdf') {
    return { type: 'input_file', filename: 'document.pdf', file_data: 'data:application/pdf;base64,' + data };
  }
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType)) throw new GatewayError('file');
  return { type: 'input_image', image_url: 'data:' + mimeType + ';base64,' + data };
}

function buildRequest({ model, contents, config = {} }) {
  const parts = contents?.parts;
  if (!isOpenAIModel(model) || !Array.isArray(parts) || !parts.length || !isObject(config)) {
    throw new GatewayError('request');
  }
  if (config.responseMimeType !== undefined && !['application/json', 'text/plain'].includes(config.responseMimeType)) {
    throw new GatewayError('request');
  }
  const body = {
    model,
    store: false,
    // Explicit mode without breakpoints prevents automatic prompt cache writes.
    prompt_cache_options: { mode: 'explicit' },
    input: [{ role: 'user', content: parts.map(toContent) }],
    reasoning: { effort: 'low' },
  };
  if (config.maxOutputTokens !== undefined) {
    if (!Number.isInteger(config.maxOutputTokens) || config.maxOutputTokens < 16 || config.maxOutputTokens > 32768) {
      throw new GatewayError('request');
    }
    body.max_output_tokens = config.maxOutputTokens;
  }
  // The API only accepts an object at the root. Preserve the app's array contract at both ends.
  const wrapArray = config.responseSchema?.type === 'ARRAY' || config.responseSchema?.type === 'array';
  if (config.responseSchema || config.responseMimeType === 'application/json') {
    const schema = toSchema(wrapArray ? { type: 'object', properties: { items: config.responseSchema } } : config.responseSchema);
    if (schema.type !== 'object') throw new GatewayError('request');
    if (wrapArray) body.instructions = '요청한 JSON 배열을 응답 객체의 items 필드에 담으세요.';
    body.text = { format: { type: 'json_schema', name: 'growup_result', strict: true, schema } };
  }
  return { body, wrapArray };
}

const tokens = n => Number.isSafeInteger(n) && n > 0 ? n : 0;

function readResponse(result, body, wrapArray) {
  const raw = result?.usage;
  const usage = {
    inputTokens: tokens(raw?.input_tokens),
    outputTokens: tokens(raw?.output_tokens), // Already includes reasoning.
    cachedTokens: tokens(raw?.input_tokens_details?.cached_tokens),
    reasoningTokens: tokens(raw?.output_tokens_details?.reasoning_tokens),
  };
  const writes = tokens(raw?.input_tokens_details?.cache_write_tokens);
  if (writes) usage.cacheWriteTokens = writes;
  const modelVersion = typeof result?.model === 'string' && result.model.startsWith(body.model + '-') &&
    /^\d{4}-\d{2}-\d{2}$/.test(result.model.slice(body.model.length + 1))
    ? result.model : body.model;
  const metadata = { modelVersion, usage };
  if (result?.status === 'incomplete') throw new GatewayError('incomplete', metadata);
  if (result?.status !== 'completed' || !Array.isArray(result.output)) throw new GatewayError('response', metadata);
  const parts = result.output.filter(item => item?.type === 'message' && item.phase !== 'commentary')
    .flatMap(item => Array.isArray(item.content) ? item.content : []);
  if (parts.some(part => part?.type === 'refusal')) throw new GatewayError('refusal', metadata);
  let text = parts.filter(p => p?.type === 'output_text' && typeof p.text === 'string').map(p => p.text).join('').trim();
  if (!text) throw new GatewayError('response', metadata);
  if (body.text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new GatewayError('response', metadata); }
    if (!isObject(parsed) || (wrapArray && !Array.isArray(parsed.items))) throw new GatewayError('response', metadata);
    if (wrapArray) text = JSON.stringify(parsed.items);
  }
  return { text, ...metadata };
}

export async function generateOpenAI(apiKey, request) {
  if (!apiKey || typeof apiKey !== 'string') throw new GatewayError('key');
  const { body, wrapArray } = buildRequest(request ?? {});
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(270_000),
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      if (error?.name !== 'SyntaxError') throw error;
    }
    if (!response.ok) {
      if (response.status === 429) {
        throw new GatewayError(result?.error?.code === 'insufficient_quota' ? 'quota' : 'busy');
      }
      const kind = { 400: 'request', 401: 'key', 403: 'key', 404: 'model', 408: 'timeout', 413: 'file', 504: 'timeout' };
      throw new GatewayError(kind[response.status] || 'service');
    }
    return readResponse(result, body, wrapArray);
  } catch (error) {
    if (error instanceof GatewayError) throw error;
    throw new GatewayError(['AbortError', 'TimeoutError'].includes(error?.name) ? 'timeout' : 'service');
  }
}
