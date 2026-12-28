import { auth, firestore } from '../firebase';
import type { Student } from '../types';
import type { Bank } from '../utils/commentComposer';

export type CommentScope = { uid: string; subject: string; semester: string; schoolYear: string };

function assertOwner(uid: string) {
    if (!uid || auth.currentUser?.uid !== uid) throw new Error('로그인을 확인한 후 다시 시도해 주세요.');
}

function owner(uid: string) {
    assertOwner(uid);
    return firestore.collection('users').doc(uid);
}

export async function loadPhrases({uid, subject}: CommentScope): Promise<Bank> {
    const snapshot = await owner(uid).collection('commentPhrases').where('subject', '==', subject).get();
    const bank: Bank = {};
    for (const doc of snapshot.docs) {
        const {sentences} = doc.data();
        if (Array.isArray(sentences)) bank[doc.id] = sentences.filter(s => typeof s === 'string' && s.trim());
    }
    return bank;
}

// Each rubric + level combination is independent. Never replace another device's edits.
export async function savePhrases({uid, subject}: CommentScope, original: Bank, changes: Bank) {
    const collection = owner(uid).collection('commentPhrases');
    const refs = Object.keys(changes).map(key => collection.doc(key));
    return firestore.runTransaction(async tx => {
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        assertOwner(uid);
        for (const [i, ref] of refs.entries()) {
            const data = snapshots[i].data();
            if ((data && data.subject !== subject) ||
                JSON.stringify(data?.sentences ?? []) !== JSON.stringify(original[ref.id] ?? [])) return false;
        }
        for (const ref of refs) {
            const sentences = changes[ref.id];
            if (sentences.length) tx.set(ref, {subject, sentences, updatedAt: Date.now()});
            else tx.delete(ref);
        }
        return true;
    });
}

// A conflict in one subject must leave other subjects free to save. Only the
// subjects listed in saved can have their local drafts cleared.
export async function saveSubjectPhrases(
    scope: CommentScope, originals: ReadonlyMap<string, Bank>, changes: ReadonlyMap<string, Bank>,
): Promise<{saved: string[]; conflicts: string[]; failed: string[]}> {
    const saved: string[] = [];
    const conflicts: string[] = [];
    const failed: string[] = [];
    for (const [subject, edits] of changes) {
        if (!Object.keys(edits).length) continue;
        const original = originals.get(subject);
        if (!original) {
            failed.push(subject);
            continue;
        }
        try {
            const committed = await savePhrases({...scope, subject}, original, edits);
            if (committed) saved.push(subject);
            else conflicts.push(subject);
        } catch {
            failed.push(subject);
        }
    }
    return {saved, conflicts, failed};
}

export type CommentEntry = { student: Student; comment: string };

export async function loadSubjectComments(
    {uid, semester, subject, schoolYear}: CommentScope, studentIds: ReadonlySet<string>,
): Promise<Record<string, string>> {
    const snapshot = await owner(uid).collection('subjectComments')
        .where('semester', '==', semester)
        .where('subject', '==', subject)
        .get();
    assertOwner(uid);
    const loaded: Record<string, string> = {};
    for (const doc of snapshot.docs) {
        const data = doc.data();
        if (data.schoolYear && data.schoolYear !== schoolYear) continue;
        if (studentIds.has(data.studentId) && typeof data.comment === 'string' && data.comment.trim()) {
            loaded[data.studentId] = data.comment;
        }
    }
    return loaded;
}

// Keep the original document ids. Read all targets before writing so a concurrent
// edit triggers a retry, even when the preview was opened on another device.
export async function saveComments(
    scope: CommentScope, entries: CommentEntry[],
    manual?: { expected: string } | { expectedById: ReadonlyMap<string, string> },
) {
    const {uid, subject, semester, schoolYear} = scope;
    const comments = owner(uid).collection('subjectComments');
    const refs = entries.map(({student}) => comments.doc(student.id + '_' + subject + '_' + semester));
    // Keep the preview's originals fixed across transaction retries.
    const expectedById = manual && 'expectedById' in manual ? new Map(manual.expectedById) : undefined;
    return firestore.runTransaction(async tx => {
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        assertOwner(uid);
        const saved: string[] = [];
        entries.forEach(({student, comment}, i) => {
            const current = snapshots[i].data();
            if (current && (
                (current.schoolYear && current.schoolYear !== schoolYear) ||
                (current.studentId && current.studentId !== student.id) ||
                (current.subject && current.subject !== subject) ||
                (current.semester && current.semester !== semester) ||
                (current.comment != null && typeof current.comment !== 'string')
            )) return;
            const previous = current?.comment ?? '';
            if (expectedById) {
                if (!previous.trim() || !comment.trim() || expectedById.get(student.id) !== previous) return;
            } else if (manual && 'expected' in manual) {
                if (previous !== manual.expected && (previous.trim() || manual.expected.trim())) return;
            } else if (previous.trim() || !comment.trim()) return;
            tx.set(refs[i], {
                studentId: student.id, studentName: student.name.hangul, subject, semester,
                schoolYear, comment, updatedAt: Date.now()
            }, {merge: true});
            saved.push(student.id);
        });
        return saved;
    });
}

// A blocked student is already protected by the transaction. A failed subject
// has no confirmed writes and should keep all its drafts available for retry.
export async function saveComposedSubjects(
    scope: CommentScope, entries: ReadonlyMap<string, CommentEntry[]>,
): Promise<{saved: Map<string, string[]>; skipped: Map<string, string[]>; failed: string[]}> {
    const saved = new Map<string, string[]>();
    const skipped = new Map<string, string[]>();
    const failed: string[] = [];
    for (const [subject, rows] of entries) {
        const targets = rows.filter(row => row.comment.trim());
        if (!targets.length) continue;
        try {
            const committed = await saveComments({...scope, subject}, targets);
            const ids = new Set(committed);
            const blocked = targets.map(row => row.student.id).filter(id => !ids.has(id));
            if (committed.length) saved.set(subject, committed);
            if (blocked.length) skipped.set(subject, blocked);
        } catch {
            failed.push(subject);
        }
    }
    return {saved, skipped, failed};
}
