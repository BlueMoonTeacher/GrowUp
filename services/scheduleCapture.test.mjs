import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Exercise the public capture flow without a browser, Firebase, or a live AI request.
const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const hasModelKey = null, resolveTaskModel = null, draftPhraseLibrary = null, resolveObservationType = null;
  export const rows = [];
  export let request;
  export async function generateAIContent(input) {
    request = input;
    return { text: JSON.stringify(rows) };
  }
`);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/geminiService.ts') &&
        ['../utils/aiSettings', '../utils/behaviorUtils', './phraseLibrary', './secureGeminiApi'].includes(id)) {
      return { url: stub, shortCircuit: true };
    }
    return next(id, context);
  },
});
const { extractScheduleEventsFromImage } = await import('./geminiService.ts');
hook.deregister();
const ai = await import(stub);

test('capture preserves overnight times and flags invalid dates or same-day times for review', async t => {
  const originalReader = globalThis.FileReader;
  t.after(() => { globalThis.FileReader = originalReader; });
  globalThis.FileReader = class {
    readAsDataURL() { this.result = 'data:image/png;base64,AA=='; this.onload(); }
  };
  const date = '2026-12-31';
  const endDate = '2027-01-01';
  ai.rows.push(
    { title: '캠프', date, endDate, time: '18:00~09:00' },
    { title: '여행', date, endDate, endTime: '15:00' },
    { title: '회의', date, endDate: date, time: '12:00', endTime: '13:00' },
    { title: '연수', date, time: '18:00', endTime: '09:00' },
    { title: '거꾸로 된 기간', date, endDate: '2026-12-30' },
    { title: '없는 종료일', date, endDate: '2027-02-29' },
    { title: '없는 시작일', date: '2026-11-31', endDate },
  );
  const drafts = await extractScheduleEventsFromImage({ type: 'image/png', size: 1 }, [], '2026-12-01');
  assert.equal(ai.request.config.responseSchema.items.properties.endDate.type, 'STRING');
  assert.deepEqual(drafts.map(draft => [draft.date, draft.endDate, draft.time, draft.endTime, draft.needsReview]), [
    [date, endDate, '18:00', '09:00', false],
    [date, endDate, '', '15:00', false],
    [date, '', '12:00', '13:00', false],
    [date, '', '18:00', '', true],
    [date, '', '', '', true],
    [date, '', '', '', true],
    ['2026-12-01', '', '', '', true],
  ]);
});
