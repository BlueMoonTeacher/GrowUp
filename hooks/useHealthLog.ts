import { useEffect, useMemo, useState } from 'react';
import { auth, firestore } from '../firebase';
import {
    defaultHealthSettings, readHealthInput, readHealthSettings,
    type HealthEntry, type HealthInput, type HealthSettings,
} from '../utils/healthLog';
import { isScheduleDate } from '../utils/scheduleRange';

function healthRefs(uid: string, date: string) {
    if (!uid || !isScheduleDate(date)) return;
    const owner = firestore.collection('users').doc(uid);
    return {
        entries: owner.collection('healthDays').doc(date).collection('entries'),
        settings: owner.collection('healthPreferences').doc('default'),
    };
}

type HealthSnapshot = {
    refs: ReturnType<typeof healthRefs>;
    entries?: HealthEntry[];
    settings?: HealthSettings;
    error?: string;
};

export function useHealthLog(uid: string, date: string) {
    const [attempt, setAttempt] = useState(0);
    const refs = useMemo(() => healthRefs(uid, date), [uid, date, attempt]);
    const [snapshot, setSnapshot] = useState<HealthSnapshot>();
    const [pending, setPending] = useState(0);
    // 계정이나 날짜가 바뀐 첫 렌더에서도 이전 기록을 노출하지 않는다.
    const owner = !!refs && auth.currentUser?.uid === uid;
    const current = owner && snapshot?.refs === refs ? snapshot : undefined;
    const error = owner ? current?.error || '' : '로그인 상태와 날짜를 확인해 주세요.';

    useEffect(() => {
        if (!owner) return;
        let active = true;
        const update = (fields: Partial<HealthSnapshot>) => {
            if (active) setSnapshot(prev => ({ ...(prev?.refs === refs ? prev : { refs }), ...fields }));
        };
        const fail = () => update({ error: '건강 기록을 불러오지 못했습니다. 다시 시도해 주세요.' });
        const stopSettings = refs.settings.onSnapshot(doc => {
            update({ settings: readHealthSettings(doc.data()) ?? defaultHealthSettings });
        }, fail);
        const stopEntries = refs.entries.onSnapshot(result => {
            const entries: HealthEntry[] = [];
            for (const doc of result.docs) {
                const input = readHealthInput(doc.data());
                if (input) entries.push({ ...input, id: doc.id, date });
            }
            update({ entries: entries.sort((a, b) => b.time.localeCompare(a.time)) });
        }, fail);
        return () => {
            active = false;
            stopSettings();
            stopEntries();
        };
    }, [refs, owner, date]);

    async function write(action: () => Promise<void>) {
        if (!refs || auth.currentUser?.uid !== uid) throw new Error('로그인 상태와 날짜를 확인해 주세요.');
        setPending(n => n + 1);
        try {
            await action();
        } finally {
            setPending(n => n - 1);
        }
    }

    return {
        entries: current?.entries ?? [],
        settings: current?.settings ?? defaultHealthSettings,
        error,
        loading: !error && (!current?.entries || !current?.settings),
        saving: pending > 0,
        retry: () => setAttempt(n => n + 1),
        saveEntry: (input: HealthInput, id?: string) => write(() => {
            const data = readHealthInput(input);
            if (!data) throw new Error('입력한 건강 기록을 확인해 주세요.');
            const doc = id ? refs.entries.doc(id) : refs.entries.doc();
            return doc.set(data);
        }),
        removeEntry: (id: string) => write(() => refs.entries.doc(id).delete()),
        saveSettings: (value: HealthSettings) => write(() => {
            const data = readHealthSettings(value);
            if (!data) throw new Error('입력한 목표와 기본량을 확인해 주세요.');
            return refs.settings.set(data);
        }),
    };
}
