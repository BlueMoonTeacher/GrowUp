import { useEffect, useState } from 'react';
import { auth, firestore } from '../firebase';
import type { BasicSchedule } from '../types';

export function useBasicSchedule() {
    const [schedule, setSchedule] = useState<BasicSchedule>({});
    const uid = auth.currentUser?.uid;

    useEffect(() => {
        if (!uid) return;
        let cancelled = false;
        const doc = firestore.collection('users').doc(uid).collection('appData').doc('basicSchedule');
        doc.get().then(snapshot => {
            if (!cancelled && snapshot.exists) setSchedule(snapshot.data() as BasicSchedule);
        }).catch(error => console.error('Error loading basic schedule', error));
        return () => { cancelled = true; };
    }, [uid]);

    return [schedule, setSchedule] as const;
}
