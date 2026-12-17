import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Replace only the app's Firebase entry point. Fail if any write precedes a transaction read.
const stub = 'data:text/javascript,export const auth={currentUser:{uid:"teacher"}},firestore={}';
const hook = registerHooks({
    resolve(id, context, next) {
        if (id === '../firebase' && context.parentURL.endsWith('/commentStore.ts')) {
            return {url: stub, shortCircuit: true};
        }
        return next(id, context);
    }
});
const {saveComments, savePhrases} = await import('./commentStore.ts');
hook.deregister();
const {firestore} = await import(stub);

const scope = {uid: 'teacher', semester: '2', schoolYear: '2026', subject: '음악'};
const entry = id => ({student: {id, name: {hangul: '연습' + id}}, comment: '장단을 표현함.'});
function transaction(collection, existing) {
    const writes = [];
    firestore.collection = root => ({doc: uid => ({collection: name => {
        assert.deepEqual([root, uid, name], ['users', scope.uid, collection]);
        return {doc: id => ({id})};
    }})});
    firestore.runTransaction = async callback => callback({
        async get({id}) {
            assert.equal(writes.length, 0);
            return {data: () => existing[id]};
        },
        set(ref, data, options) { writes.push({id: ref.id, data, options}); },
        delete(ref) { writes.push({id: ref.id}); },
    });
    return writes;
}

test('automatic save rechecks existing, legacy, concurrent and foreign records and fills only blanks', async () => {
    const entries = ['a','b','c','d','e','f','g','h'].map(entry);
    entries[7].comment = ' ';
    const writes = transaction('subjectComments', {
        'a_음악_2': {comment: '기존 평어'},
        'b_음악_2': {schoolYear: '2025', comment: ''},
        'c_음악_2': {schoolYear: '2026', comment: '다른 기기에서 저장한 평어'},
        'd_음악_2': {studentId: 'x', comment: ''},
        'e_음악_2': {comment: 42},
        'f_음악_2': {comment: '  '},
    });
    assert.deepEqual(await saveComments(scope, entries), ['f','g']);
    assert.deepEqual(writes.map(w => w.id), ['f_음악_2', 'g_음악_2']);
    for (const {data, options} of writes) {
        assert.equal(options.merge, true);
        assert.equal(data.comment, entry('g').comment);
        assert.equal(data.schoolYear, scope.schoolYear);
    }
    await assert.rejects(saveComments({...scope, uid: 'another'}, entries), /로그인/);
});

test('manual edits require the same original text the teacher opened', async () => {
    const writes = transaction('subjectComments', {'a_음악_2': {comment: '수정된 평어'}});
    assert.deepEqual(await saveComments(scope, [entry('a')], {expected: '이전 평어'}), []);
    assert.deepEqual(await saveComments(scope, [entry('a')], {expected: '수정된 평어'}), ['a']);
    assert.equal(writes.length, 1);
});

test('a concurrent library edit prevents both overwrites and deletions in the same save', async () => {
    const writes = transaction('commentPhrases', {
        a: {subject: '음악', sentences: ['이전 문장']},
        b: {subject: '음악', sentences: ['새 문장']},
    });
    const original = {a: ['이전 문장'], b: ['이전 문장']};
    assert.equal(await savePhrases(scope, original, {a: [], b: ['다른 문장']}), false);
    assert.deepEqual(writes, []);
});
