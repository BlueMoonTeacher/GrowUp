import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readDotBrief } from './dotBrief.mjs';

// Run with a local Firestore emulator, using FIRESTORE_EMULATOR_HOST=127.0.0.1:PORT.
test('the brief contains only the owner’s selected fields and uses Korean calendar dates', {
  skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
}, async t => {
  const app = initializeApp({ projectId: 'demo-growup' }, randomUUID());
  t.after(() => deleteApp(app));
  const users = getFirestore(app).collection('users');
  const owner = users.doc();
  const other = users.doc();
  const schedules = owner.collection('schedules');
  const items = owner.collection('checklists');
  await Promise.all([
    schedules.add({ date: '2026-11-30', title: '어제 일정' }),
    schedules.add({ date: '2026-12-01', title: '수업', time: '09:00', endTime: '10:00',
      location: '비공개 장소', memo: '비공개 메모', attachments: [{ url: '비공개 첨부' }] }),
    schedules.add({ date: '2026-12-07', title: '연구회' }),
    schedules.add({ date: '2026-12-08', title: '다음 기간' }),
    other.collection('schedules').add({ date: '2026-12-01', title: '다른 교사' }),
    owner.collection('students').add({ name: '학생 이름' }),
    items.add({ type: 'daily', content: '인쇄', sortOrder: 1, createdAt: 3 }),
    items.add({ type: 'daily', content: '연수', sortOrder: 0, createdAt: 2 }),
    items.add({ type: 'daily', content: '준비물', createdAt: 1 }),
    items.doc('done').set({ type: 'weekly', content: '완료 항목', createdAt: 4 }),
    owner.collection('checklistCompletions').add({ checklistItemId: 'done' }),
  ]);
  const text = await readDotBrief(owner, new Date('2026-11-30T15:01:00Z'));
  assert.match(text, /2026-12-01 ~ 2026-12-07/);
  assert.match(text, /2026-12-01 09:00–10:00 수업/);
  assert.match(text, /2026-12-07 연구회/);
  assert.match(text, /1\. 연수\n2\. 인쇄\n3\. 준비물/);
  assert.doesNotMatch(text, /어제 일정|다음 기간|완료 항목|비공개|다른 교사|학생 이름/);
});
