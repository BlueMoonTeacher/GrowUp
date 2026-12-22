import { createHash, randomBytes } from 'node:crypto';
import express from 'express';

const koreaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});
const checklistLabels = { daily: '일일 체크리스트', weekly: '주간 실천계획', monthly: '월간 실천계획' };
const scheduleFields = ['date', 'endDate', 'title', 'time', 'endTime', 'isCompleted'];
const digest = token => createHash('sha256').update(token).digest('hex');
const line = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

function scheduleLine(event) {
  const endDate = line(event.endDate);
  const period = endDate > event.date
    ? [line(event.time), '~', endDate, line(event.endTime)].filter(Boolean).join(' ')
    : [line(event.time), line(event.endTime)].filter(Boolean).join('–');
  return [event.date, period, line(event.title), event.isCompleted ? '(완료)' : ''].filter(Boolean).join(' ');
}

export async function readDotBrief(owner, now = new Date()) {
  const today = koreaDate.format(now);
  const end = koreaDate.format(new Date(now.getTime() + 6 * 86_400_000));
  const schedules = owner.collection('schedules');
  // Use separate single-field indexes so older documents without an endDate stay visible.
  const [events, spans, items, completions] = await Promise.all([
    schedules.where('date', '>=', today).where('date', '<=', end).select(...scheduleFields).get(),
    schedules.where('endDate', '>=', today).select(...scheduleFields).get(),
    owner.collection('checklists').orderBy('createdAt').select('type', 'content', 'sortOrder').get(),
    owner.collection('checklistCompletions').select('checklistItemId').get(),
  ]);
  const done = new Set(completions.docs.map(doc => doc.get('checklistItemId')));
  const pending = items.docs.filter(doc => !done.has(doc.id)).map(doc => doc.data());

  const rows = [
    ...events.docs.map(doc => doc.data()),
    ...spans.docs.map(doc => doc.data()).filter(event => event.date < today),
  ].filter(event => line(event.title));
  rows.sort((a, b) => a.date.localeCompare(b.date) || line(a.time).localeCompare(line(b.time)));
  const sections = [[`일정 · ${today} ~ ${end} (한국시간)`, ...rows.map(scheduleLine)]];
  for (const [type, label] of Object.entries(checklistLabels)) {
    const group = pending.filter(item => item.type === type && line(item.content));
    if (type === 'daily') {
      // 순위를 아직 지정하지 않은 항목은 앱과 같이 생성 순서를 유지한다.
      group.sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER));
    }
    sections.push([`${label} · 미완료`, ...group.map((item, i) =>
      type === 'daily' ? `${i + 1}. ${line(item.content)}` : `• ${line(item.content)}`)]);
  }
  return sections.map(section => section.length === 1 ? section[0] + '\n없음' : section.join('\n')).join('\n\n');
}

export function dotRouter(db, requireFirebaseUser) {
  const router = express.Router();
  const links = db.collection('_privateDotLinks');
  router.use('/link', requireFirebaseUser);
  router.get('/link', async (req, res, next) => {
    try {
      const snapshot = await links.doc(req.firebaseUser.uid).get();
      res.json({ active: snapshot.exists });
    } catch (error) { next(error); }
  });
  router.post('/link', async (req, res, next) => {
    try {
      const token = randomBytes(32).toString('base64url');
      await links.doc(req.firebaseUser.uid).set({ digest: digest(token) });
      res.json({ token });
    } catch (error) { next(error); }
  });
  router.delete('/link', async (req, res, next) => {
    try {
      await links.doc(req.firebaseUser.uid).delete();
      res.sendStatus(204);
    } catch (error) { next(error); }
  });
  router.get('/brief', async (req, res, next) => {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '')?.[1];
    if (!token) return res.sendStatus(401);
    try {
      const match = await links.where('digest', '==', digest(token)).limit(1).get();
      if (match.empty) return res.sendStatus(401);
      const owner = db.collection('users').doc(match.docs[0].id);
      res.type('text/plain').send(await readDotBrief(owner));
    } catch (error) { next(error); }
  });
  router.use((_error, _req, res, _next) => {
    res.status(503).json({ error: { message: 'Dot 일정 연결을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' } });
  });
  return router;
}
