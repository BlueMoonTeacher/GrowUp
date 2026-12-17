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

// Keep the original document ids. Read all targets before writing so a concurrent
// edit triggers a retry, even when the preview was opened on another device.
export async function saveComments(scope: CommentScope, entries: CommentEntry[], manual?: { expected: string }) {
    const {uid, subject, semester, schoolYear} = scope;
    const comments = owner(uid).collection('subjectComments');
    const refs = entries.map(({student}) => comments.doc(student.id + '_' + subject + '_' + semester));
    return firestore.runTransaction(async tx => {
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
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
            if (manual) {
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
