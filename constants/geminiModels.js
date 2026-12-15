// Shared by the browser and Cloud Run. The catalog also works before a key is registered.
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_MODELS = [
  { value: DEFAULT_GEMINI_MODEL, label: '4 Hydrogen (기본 · 빠른 응답)' },
  { value: 'gemini-4-neon', label: '4 Neon (고급 추론)' },
  { value: 'gemini-4-carbon', label: '4 Carbon (심층 추론)' },
  { value: 'gemini-3.8-flash', label: '3.8 Flash' },
  { value: 'gemini-3.6-flash', label: '3.6 Flash' },
  { value: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite (경량)' },
  { value: 'gemini-3.1-pro-preview', label: '3.1 Pro Preview (미리보기)' },
];

// Old selections remain readable without offering redirected IDs as new choices.
const legacy = new Map([
  ['gemini-3.7-flash', '3.7 Flash → 3.8 Flash'],
  ['gemini-3.5-flash', '3.5 Flash → 3.6 Flash'],
  ['gemini-2.5-flash', '2.5 Flash → 3.5 Flash-Lite'],
  ['gemini-2.5-pro', '2.5 Pro → 3.8 Flash'],
  ['gemini-4-argon', '4 Argon → 4 Carbon'],
]);
const migrations = new Map([
  ['gemini-3-flash-preview', 'gemini-3.8-flash'],
  ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'],
]);

export const knownGeminiModels = new Set([...GEMINI_MODELS.map(m => m.value), ...legacy.keys()]);

// Only versioned general-purpose families. The server also checks new IDs against models.list.
export function isGeminiModelId(id) {
  return typeof id === 'string' && (knownGeminiModels.has(id) ||
    /^gemini-(?:[3-9]|[1-9]\d)(?:\.\d{1,2})?-(?:hydrogen|neon|carbon|flash(?:-lite)?|pro)(?:-preview(?:-\d{2}-\d{2,4})?)?$/.test(id));
}

/** @param {string} [model] */
export function normalizeGeminiModel(model) {
  return migrations.get(model) ?? (isGeminiModelId(model) ? model : DEFAULT_GEMINI_MODEL);
}

export function isRedirectedModel(id) {
  return legacy.has(id);
}

export function geminiModelLabel(id) {
  return legacy.get(id) ?? GEMINI_MODELS.find(m => m.value === id)?.label ??
    id.replace(/^gemini-/, '').replaceAll('-', ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
}

/** @param {string[]} listed */
export function selectableGeminiModels(listed) {
  return [...new Set(listed)].filter(id => isGeminiModelId(id) && !legacy.has(id) && !migrations.has(id))
    .sort((a, b) => {
      const version = b.split('-')[1].localeCompare(a.split('-')[1], 'en', { numeric: true });
      const rank = id => knownGeminiModels.has(id) ? GEMINI_MODELS.findIndex(m => m.value === id) : GEMINI_MODELS.length;
      return version || rank(a) - rank(b) || a.localeCompare(b);
    });
}
