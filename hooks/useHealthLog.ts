import { useEffect, useMemo, useRef, useState } from 'react';
import firebase, { auth, firestore } from '../firebase';
import {
    defaultHealthSettings,
    readHealthInput,
    readHealthSettings,
    updateSettings,
    seoulDate,
    shiftDay,
    weekStart,
    weekThrough,
    type HealthEntry,
    type HealthInput,
    type HealthSettings,
} from '../utils/healthLog';
import { isScheduleDate } from '../utils/scheduleRange';
import { exerciseHasWork } from '../utils/healthExercise';
import { healthMetadata } from '../utils/healthReports';
import { offersSchoolLunch, schoolLunchEntry, schoolLunchId, type SchoolLunch } from '../utils/healthLunch';
import { reviewInbody } from '../utils/healthInbodyRows';
import type { InbodyRow } from '../utils/healthInbodyImport';

type Snapshot = {
    uid: string;
    days: Record<string, HealthEntry[]>;
    ready?: boolean;
    settings?: HealthSettings;
    error?: string;
    range?: string;
    blockedLunches?: Set<string>;
    excludedLunchDate?: string;
};
export type EntryChange = {
    date: string;
    input: HealthInput;
    id?: string;
    originalDate?: string;
    photo?: string | null;
    scheduleId?: string;
    markComplete?: boolean;
};
type Query = firebase.firestore.QuerySnapshot;
// Generate a stable draft ID locally, including on older mobile browsers.
export function newHealthEntryId() {
    return firestore.collection('users').doc().id;
}

function decodeDay(result: Query, date: string) {
    const entries: HealthEntry[] = [];
    for (const doc of result.docs) {
        const data = doc.data();
        // An excluded lunch stays available for undo, but is absent from every intake/report.
        if (doc.id === schoolLunchId(date) && data.lunchExcluded === true) continue;
        const input = readHealthInput(data);
        if (input)
            entries.push({
                ...input,
                id: doc.id,
                date,
                ...(data.photo === true && { photo: true }),
                ...(data.calendarMark === true && { calendarMark: true }),
                ...(typeof data.scheduleId === 'string' && { scheduleId: data.scheduleId }),
                ...(typeof data.createdAt === 'number' && { createdAt: data.createdAt }),
                ...(typeof data.updatedAt === 'number' && { updatedAt: data.updatedAt }),
            });
    }
    return entries.sort((a, b) => b.time.localeCompare(a.time) || (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

// Earlier releases stored only entries, without the date document. Check
// specific legacy days using the same owner-only SDK path as the daily view.
async function readDates(dates: Iterable<string>, read: (day: string) => Promise<void>) {
    const queue = Array.from(dates);
    await Promise.all(
        Array.from({ length: 6 }, async () => {
            while (queue.length) await read(queue.pop()!);
        })
    );
}

export function useHealthLog(uid: string, date: string, weekly = false) {
    const [attempt, setAttempt] = useState(0);
    const [snapshot, setSnapshot] = useState<Snapshot>();
    const [saving, setSaving] = useState(false);
    const lock = useRef(false);
    const me = auth.currentUser?.uid === uid && !!uid;
    const refs = useMemo(() => {
        if (!me) return;
        const owner = firestore.collection('users').doc(uid);
        const days = owner.collection('healthDays');
        return {
            days,
            entries: (day: string) => days.doc(day).collection('entries'),
            settings: owner.collection('healthPreferences').doc('default'),
            schedules: owner.collection('schedules'),
            marks: owner.collection('healthCompletions'),
            photos: owner.collection('healthPhotos'),
        };
    }, [uid, me, attempt]);
    const current = me && snapshot?.uid === uid ? snapshot : undefined;
    const history = useMemo(
        () =>
            Object.keys(current?.days ?? {})
                .sort()
                .reverse()
                .flatMap((day) => current!.days[day]),
        [current?.days]
    );
    const settings = current?.settings ?? defaultHealthSettings;
    const selected = useRef(date);
    selected.current = date;

    useEffect(() => {
        if (!refs) return;
        const controller = new AbortController();
        const { signal } = controller;
        setSnapshot({ uid, days: {} });
        const update = (change: (prev: Snapshot) => Partial<Snapshot>) => {
            if (!signal.aborted) setSnapshot((prev) => (prev?.uid === uid ? { ...prev, ...change(prev) } : prev));
        };
        const fail = () => update(() => ({ error: '건강 기록을 불러오지 못했습니다. 연결을 확인해 주세요.' }));
        const stopSettings = refs.settings.onSnapshot((doc) => {
            const value = doc.exists ? readHealthSettings(doc.data()) : defaultHealthSettings;
            if (!value) return fail();
            update(() => ({ settings: value }));
        }, fail);
        const versions = new Map<string, number>();
        const readDay = async (day: string) => {
            if (signal.aborted || day === selected.current) return;
            const version = (versions.get(day) ?? 0) + 1;
            versions.set(day, version);
            const data = decodeDay(await refs.entries(day).get(), day);
            if (versions.get(day) === version && day !== selected.current)
                update((prev) => ({ days: { ...prev.days, [day]: data } }));
        };
        let initial = true;
        const stopDays = refs.days.onSnapshot(async (changes) => {
            try {
                const blockedLunches = new Set(changes.docs.filter(doc => doc.get('skipAutoLunch') === true).map(doc => doc.id));
                update(() => ({ blockedLunches }));
                if (initial) {
                    initial = false;
                    const dates = new Set(changes.docs.map((doc) => doc.id).filter(isScheduleDate));
                    for (let i = 0; i <= 7; i++) dates.add(shiftDay(seoulDate(), -i));
                    await readDates(dates, readDay);
                    update(() => ({ ready: true }));
                } else {
                    await Promise.all(
                        changes
                            .docChanges()
                            .map((change) => change.doc.id)
                            .filter(isScheduleDate)
                            .map(readDay)
                    );
                }
            } catch {
                fail();
            }
        }, fail);
        return () => {
            controller.abort();
            stopDays();
            stopSettings();
        };
    }, [refs, uid]);

    useEffect(() => {
        if (!refs || !isScheduleDate(date)) return;
        return refs.entries(date).onSnapshot(
            (result) => {
                const data = decodeDay(result, date);
                const excluded = result.docs.some(doc => doc.id === schoolLunchId(date) && doc.get('lunchExcluded') === true);
                setSnapshot((prev) => (prev?.uid === uid ? {
                    ...prev, days: { ...prev.days, [date]: data }, excludedLunchDate: excluded ? date : undefined,
                } : prev));
            },
            () =>
                setSnapshot((prev) => (prev?.uid === uid ? { ...prev, error: '선택한 날짜의 기록을 읽지 못했어요.' } : prev))
        );
    }, [refs, uid, date]);

    const week = weekStart(date);
    const today = seoulDate();
    const from = weekly ? shiftDay(weekThrough(date, today), -29) : shiftDay(week, -7);
    const range = week + '-' + today + '-' + from;
    const ensureRange = async (from: string, to: string, signal?: AbortSignal) => {
        if (
            !refs ||
            !isScheduleDate(from) ||
            !isScheduleDate(to) ||
            from > to ||
            to > seoulDate() ||
            auth.currentUser?.uid !== uid
        )
            throw new Error('조회할 날짜를 확인해 주세요.');
        const missing = [];
        for (let day = from; day && day <= to; day = shiftDay(day, 1)) {
            if (!current?.days[day]) missing.push(day);
            if (missing.length > 366) throw new Error('구버전 기록은 1년씩 나눠 조회해 주세요.');
        }
        const found: Record<string, HealthEntry[]> = {};
        await readDates(missing, async (day) => {
            if (signal?.aborted || auth.currentUser?.uid !== uid) return;
            found[day] = decodeDay(await refs.entries(day).get(), day);
        });
        if (signal?.aborted || auth.currentUser?.uid !== uid) return;
        setSnapshot((prev) => (prev?.uid === uid ? { ...prev, days: { ...found, ...prev.days } } : prev));
        return Object.entries({ ...found, ...current?.days })
            .filter(([day]) => day >= from && day <= to)
            .flatMap(([, items]) => items);
    };
    useEffect(() => {
        if (!current?.ready || !refs) return;
        const controller = new AbortController();
        const end = shiftDay(week, 7);
        ensureRange(from, end > today ? today : end, controller.signal)
            .then(() => {
                if (!controller.signal.aborted) setSnapshot((prev) => (prev?.uid === uid ? { ...prev, range } : prev));
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    setSnapshot((prev) => (prev?.uid === uid ? { ...prev, error: '이전 기록을 불러오지 못했어요.' } : prev));
            });
        return () => controller.abort();
    }, [current?.ready, refs, range, uid]);

    async function write(fn: () => Promise<void>) {
        if (lock.current || !refs || auth.currentUser?.uid !== uid) throw new Error('로그인 상태를 확인해 주세요.');
        lock.current = true;
        setSaving(true);
        try {
            await fn();
        } finally {
            lock.current = false;
            setSaving(false);
        }
    }
    function recordSchoolLunch(menu: SchoolLunch) {
        return write(async () => {
            const data = schoolLunchEntry(date, menu);
            const day = refs.days.doc(date);
            const entry = refs.entries(date).doc(schoolLunchId(date));
            await firestore.runTransaction(async tx => {
                const [dayDoc, existing, preferences] = await Promise.all([tx.get(day), tx.get(entry), tx.get(refs.settings)]);
                const prefs = preferences.exists ? readHealthSettings(preferences.data()) : defaultHealthSettings;
                if (existing.exists || dayDoc.get('skipAutoLunch') || !prefs || prefs.hidden.includes('meals') ||
                    !await offersSchoolLunch(date, prefs)) return;
                // Also check old entries from versions without a parent day document.
                // All current writers touch the parent, so a concurrent save retries this check.
                const lunches = await refs.entries(date).where('meal', '==', '점심').limit(1).get({source: 'server'});
                if (!lunches.empty || selected.current !== date || date !== seoulDate() || auth.currentUser?.uid !== uid) return;
                const now = Date.now();
                tx.set(entry, { ...data, ...healthMetadata(data), uid, date, createdAt: now, updatedAt: now });
                tx.set(day, {updatedAt: firebase.firestore.FieldValue.serverTimestamp()}, {merge: true});
            });
        });
    }
    function excludeSchoolLunch(excluded: boolean) {
        return write(async () => {
            const entry = refs.entries(date).doc(schoolLunchId(date));
            await firestore.runTransaction(async tx => {
                const data = (await tx.get(entry)).data();
                if (!data?.school || data.kind !== 'meal' || data.meal !== '점심' ||
                    auth.currentUser?.uid !== uid || selected.current !== date) throw new Error();
                if (!excluded) {
                    // A replacement lunch on another device should not be counted twice.
                    await tx.get(refs.days.doc(date));
                    const lunches = await refs.entries(date).where('meal', '==', '점심').get({source: 'server'});
                    if (lunches.docs.some(doc => doc.id !== entry.id)) throw new Error();
                }
                tx.update(entry, {lunchExcluded: excluded, updatedAt: Date.now()});
                tx.set(refs.days.doc(date), {updatedAt: firebase.firestore.FieldValue.serverTimestamp()}, {merge: true});
            });
        });
    }
    function commit(change: EntryChange, remove = false) {
        return write(async () => {
            const { date: day, originalDate = day, input, id, photo, markComplete, scheduleId } = change;
            const data = readHealthInput(input);
            if (!data || !isScheduleDate(day) || day > seoulDate() || !isScheduleDate(originalDate) || id?.includes('/'))
                throw new Error();
            const entry = id ? refs.entries(day).doc(id) : refs.entries(day).doc();
            const old = history.find((row) => row.date === originalDate && row.id === id);
            if ((remove || change.originalDate) && !old) throw new Error('기록을 찾을 수 없습니다.');
            const batch = firestore.batch();
            // Removing or moving a lunch is an explicit choice for the original day.
            const removedLunch = old?.kind === 'meal' && old.meal === '점심' &&
                (remove || day !== originalDate || data.kind !== 'meal' || data.meal !== '점심');
            const touch = (date: string) =>
                batch.set(
                    refs.days.doc(date),
                    { updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                        ...(removedLunch && date === originalDate && {skipAutoLunch: true}) },
                    { merge: true }
                );
            const now = Date.now();
            if (remove || originalDate !== day) {
                batch.delete(refs.entries(originalDate).doc(entry.id));
                if (originalDate !== day) touch(originalDate);
            }
            const skipped = data.kind === 'meal' && ['결식', '미기록'].includes(data.status);
            const picture = skipped ? null : photo;
            if (picture !== undefined || (remove && old?.photo)) {
                if (remove || !picture) batch.delete(refs.photos.doc(entry.id));
                else {
                    if (
                        !['meal', 'body'].includes(input.kind) ||
                        !picture.startsWith('data:image/jpeg;base64,') ||
                        picture.length > 950000
                    )
                        throw new Error();
                    batch.set(refs.photos.doc(entry.id), { image: picture, updatedAt: now });
                }
            }
            // Keep standalone markers out of schedules and its external calendar brief.
            const linked = scheduleId || old?.scheduleId;
            const mark =
                !remove &&
                data.kind === 'exercise' &&
                exerciseHasWork(data) &&
                ['헬스', '배구', '농구 지도'].includes(data.name) &&
                settings.calendar &&
                markComplete;
            if (mark && !linked && data.kind === 'exercise')
                batch.set(refs.marks.doc(entry.id), { date: day, name: data.name });
            else if (old?.calendarMark) batch.delete(refs.marks.doc(entry.id));
            if (!remove) {
                batch.set(entry, {
                    ...data,
                    ...healthMetadata(data),
                    uid,
                    date: day,
                    createdAt: old?.createdAt ?? now,
                    updatedAt: now,
                    ...(linked && { scheduleId: linked }),
                    ...(mark && !linked && { calendarMark: true }),
                    ...((picture === undefined ? old?.photo : !!picture) && { photo: true }),
                });
                if (mark && linked && !linked.includes('/')) batch.update(refs.schedules.doc(linked), { isCompleted: true });
            }
            touch(day);
            await batch.commit();
        });
    }
    async function importInbody(rows: InbodyRow[], onProgress: (completed: number) => void) {
        let count = 0;
        await write(async () => {
            const pending = reviewInbody(rows, history).filter(item => !item.status);
            for (let start = 0; start < pending.length; start += 100) {
                const group = pending.slice(start, start + 100).map(({ id, date, input }) => {
                    const data = readHealthInput(input);
                    if (!isScheduleDate(date) || date > seoulDate() || data?.kind !== 'body' || data.source !== 'inbody')
                        throw new Error('측정값을 확인해 주세요.');
                    return { id, date, data, ref: refs.entries(date).doc(id) };
                });
                // A parallel retry cannot replace measurements, edits or photos already saved under the same ID.
                const imported = await firestore.runTransaction(async tx => {
                    if (auth.currentUser?.uid !== uid) throw new Error();
                    const docs = await Promise.all(group.map(item => tx.get(item.ref)));
                    const fresh = group.filter((_, i) => !docs[i].exists);
                    const now = Date.now();
                    for (const { date, data, ref } of fresh) {
                        tx.set(ref, { ...data, ...healthMetadata(data), uid, date, createdAt: now, updatedAt: now });
                    }
                    for (const date of new Set(fresh.map(item => item.date))) {
                        tx.set(refs.days.doc(date), { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
                    }
                    return fresh.map(({ id, date, data }) => ({ ...data, id, date, createdAt: now, updatedAt: now }));
                });
                count += imported.length;
                setSnapshot(prev => {
                    if (prev?.uid !== uid) return prev;
                    const days = { ...prev.days };
                    for (const entry of imported) {
                        const items = days[entry.date] ?? [];
                        if (!items.some(e => e.id === entry.id))
                            days[entry.date] = [...items, entry].sort((a,b) => b.time.localeCompare(a.time));
                    }
                    return { ...prev, days };
                });
                onProgress(count);
            }
        });
        return count;
    }
    async function loadPhoto(id: string): Promise<string> {
        if (!refs || id.includes('/') || auth.currentUser?.uid !== uid) throw new Error();
        const image = (await refs.photos.doc(id).get()).data()?.image;
        if (auth.currentUser?.uid !== uid || typeof image !== 'string' || !image.startsWith('data:image/jpeg;base64,'))
            throw new Error();
        return image;
    }
    const error = !refs ? '로그인 상태를 확인해 주세요.' : current?.error;
    return {
        entries: current?.days[date] ?? [],
        lunchExcluded: current?.excludedLunchDate === date,
        lunchBlocked: current?.blockedLunches?.has(date) ?? false,
        recordSchoolLunch,
        excludeSchoolLunch,
        settings,
        history,
        error,
        saving,
        ensureRange,
        loading: !error && (!current?.days[date] || !current?.settings || !current?.ready || current?.range !== range),
        retry: () => setAttempt((n) => n + 1),
        commit,
        importInbody,
        loadPhoto,
        saveSettings: (patch: Partial<HealthSettings>) =>
            write(async () => {
                await firestore.runTransaction(async (tx) => {
                    const doc = await tx.get(refs.settings);
                    const prev = doc.exists ? readHealthSettings(doc.data()) : defaultHealthSettings;
                    const data = prev && updateSettings(prev, patch);
                    if (!data) throw new Error('입력한 목표를 확인해 주세요.');
                    // Avoid merging nested routine fields, but preserve unknown top-level settings.
                    tx.set(refs.settings, data, { mergeFields: Object.keys(data) });
                });
            }),
    };
}
