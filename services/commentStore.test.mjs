import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { commentColumn } from '../utils/commentClipboard.ts';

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
const {loadSubjectComments, saveComments, saveComposedSubjects, savePhrases, saveSubjectPhrases} =
    await import('./commentStore.ts');
hook.deregister();
const {auth, firestore} = await import(stub);

const scope = {uid: 'teacher', semester: '2', schoolYear: '2026', subject: '음악'};
const entry = id => ({student: {id, name: {hangul: '연습' + id}}, comment: '장단을 표현함.'});
function transaction(collection, existing) {
    const writes = [];
    firestore.collection = root => ({doc: uid => ({collection: name => {
        assert.deepEqual([root, uid, name], ['users', scope.uid, collection]);
        const filters = [];
        return {
            doc: id => ({id}),
            where(field, op, value) {
                assert.equal(op, '==');
                filters.push(row => row[field] === value);
                return this;
            },
            async get() {
                return {docs: Object.values(existing)
                    .filter(row => filters.every(match => match(row)))
                    .map(row => ({data: () => row}))};
            },
        };
    }})});
    firestore.runTransaction = async callback => {
        const pending = [];
        const result = await callback({
            async get({id}) {
                assert.equal(pending.length, 0);
                return {data: () => existing[id]};
            },
            set(ref, data, options) { pending.push({id: ref.id, data, options}); },
            delete(ref) { pending.push({id: ref.id}); },
        });
        for (const {id, data} of pending) {
            if (data) existing[id] = data;
            else delete existing[id];
        }
        writes.push(...pending);
        return result;
    };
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

test('batch revision updates only selected exact originals and skips conflicts and out-of-scope rows', async () => {
    const existing = {
        'a_음악_2': {schoolYear: scope.schoolYear, comment: '  원문.  '},
        'b_음악_2': {comment: '다른 기기에서 수정함.'},
        'c_음악_2': {comment: '원문.'},
        'd_음악_2': {schoolYear: '2025', comment: '원문.'},
        'e_음악_2': {comment: '원문.'},
        'f_음악_2': {comment: '이전 문장.'},
        'g_음악_2': {studentId: 'x', comment: '원문.'},
        'h_음악_2': {subject: '수학', comment: '원문.'},
        'i_음악_2': {semester: '1', comment: '원문.'},
    };
    const writes = transaction('subjectComments', existing);
    const entries = ['a','b','c','d','e','f','g','h','i'].map(entry);
    const expectedById = new Map([
        ['a', '  원문.  '], ['b', '원문.'], ['c', '  원문.  '], ['d', '원문.'],
        ['f', '이전 문장.'], ['g', '원문.'], ['h', '원문.'], ['i', '원문.'],
    ]);
    assert.deepEqual(await saveComments(scope, entries, {expectedById}), ['a', 'f']);
    assert.deepEqual(writes.map(w => w.id), ['a_음악_2', 'f_음악_2']);
    assert.equal(existing['a_음악_2'].comment, entry('a').comment);
    assert.equal(existing['f_음악_2'].schoolYear, scope.schoolYear);
});

test('batch revision never creates missing comments, fills blanks or erases a saved comment', async () => {
    const writes = transaction('subjectComments', {
        'b_음악_2': {comment: '   '},
        'c_음악_2': {comment: ''},
        'd_음악_2': {comment: '원문.'},
        'e_음악_2': {comment: '원문.'},
    });
    const expectedById = new Map([
        ['a', '원문.'], ['b', '   '], ['c', ''], ['d', '원문.'], ['e', '원문.'],
    ]);
    const entries = [entry('a'), entry('b'), entry('c'), {...entry('d'), comment: '  '}, {...entry('e'), comment: ''}];
    assert.deepEqual(await saveComments(scope, entries, {expectedById}), []);
    assert.deepEqual(await saveComments(scope, [entry('a'), entry('d')], {expectedById: new Map()}), []);
    assert.deepEqual(writes, []);
});

test('subject comments load only in-scope nonblank records, including legacy entries without a year', async () => {
    const record = (studentId, fields = {}) => ({
        studentId, subject: scope.subject, semester: scope.semester, schoolYear: scope.schoolYear,
        comment: '기존 문장.', ...fields,
    });
    const writes = transaction('subjectComments', {
        current: record('a', {comment: '  원문 유지.  '}),
        legacy: record('b', {schoolYear: undefined}),
        oldYear: record('c', {schoolYear: '2025'}),
        otherSemester: record('d', {semester: '1'}),
        otherSubject: record('e', {subject: '국어'}),
        blank: record('f', {comment: '   '}),
        invalid: record('g', {comment: 42}),
        outsideRoster: record('h'),
    });
    const roster = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    assert.deepEqual(await loadSubjectComments(scope, roster), {a: '  원문 유지.  ', b: '기존 문장.'});
    assert.deepEqual(await loadSubjectComments({...scope, subject: '국어'}, roster), {e: '기존 문장.'});
    await assert.rejects(loadSubjectComments({...scope, uid: 'other'}, roster), /로그인/);
    assert.deepEqual(writes, []);
});

test('independently loaded subjects produce separate copy columns with the same roster positions', async () => {
    const students = ['10', '1', '3'].map(number => ({id: 's' + number, number}));
    const ids = new Set(students.map(student => student.id));
    const writes = transaction('subjectComments', {
        a: {...scope, subject: '국어', studentId: 's1', comment: '글을 읽음.'},
        b: {...scope, subject: '국어', studentId: 's10', comment: '글을 씀.'},
        c: {...scope, subject: '음악', studentId: 's3', comment: '악기를 연주함.'},
        d: {...scope, subject: '음악', studentId: 's1', semester: '1', comment: '다른 학기'},
        e: {...scope, subject: '수학', studentId: 's10', schoolYear: '2025', comment: '다른 해'},
    });
    const columns = await Promise.all(['음악', '국어', '수학'].map(async subject => {
        const comments = await loadSubjectComments({...scope, subject}, ids);
        return [Object.keys(comments).length, commentColumn(students, comments)];
    }));
    assert.deepEqual(columns, [[1, '\n악기를 연주함.\n'], [2, '글을 읽음.\n\n글을 씀.'], [0, '\n\n']]);
    assert.deepEqual(writes, []);
});

test('multi-subject composition rechecks concurrent edits and separates protected rows from failures', async () => {
    const existing = {
        'b_음악_2': {studentId: 'x', comment: ''},
        'c_음악_2': {subject: '국어', comment: ''},
        'a_과학_2': {schoolYear: '2025', comment: ''},
        'b_과학_2': {semester: '1', comment: ''},
    };
    const writes = transaction('subjectComments', existing);
    const roster = new Set(['a','b','c','d']);
    assert.deepEqual(await loadSubjectComments(scope, roster), {});
    existing['a_음악_2'] = {studentId: 'a', subject: '음악', semester: '2', comment: '다른 기기의 평어.'};
    const run = firestore.runTransaction;
    let calls = 0;
    firestore.runTransaction = callback => {
        if (++calls === 2) throw new Error('synthetic write failure');
        return run(callback);
    };
    const entries = new Map([
        ['음악', ['a','b','c','d'].map(entry)],
        ['수학', [entry('a')]],
        ['미술', [{...entry('a'), comment: '   '}]],
        ['국어', [{...entry('a'), comment: '작품을 감상함.'}, {...entry('b'), comment: ''}]],
        ['과학', [entry('a'), entry('b')]],
        ['사회', []],
    ]);
    assert.deepEqual(await saveComposedSubjects(scope, entries), {
        saved: new Map([['음악', ['d']], ['국어', ['a']]]),
        skipped: new Map([['음악', ['a', 'b', 'c']], ['과학', ['a', 'b']]]),
        failed: ['수학'],
    });
    assert.equal(calls, 4);
    assert.deepEqual(writes.map(w => w.id), ['d_음악_2', 'a_국어_2']);
    assert.deepEqual(await loadSubjectComments(scope, roster), {a: '다른 기기의 평어.', d: entry('d').comment});
    assert.deepEqual(await loadSubjectComments({...scope, subject: '국어'}, roster), {a: '작품을 감상함.'});
});

test('account switch during composition prevents all pending comment writes', async t => {
    t.after(() => { auth.currentUser = {uid: scope.uid}; });
    const writes = transaction('subjectComments', {});
    const run = firestore.runTransaction;
    firestore.runTransaction = callback => run(tx => callback({...tx, async get(ref) {
        const snapshot = await tx.get(ref);
        auth.currentUser = null;
        return snapshot;
    }}));
    const targets = new Map([['음악', [entry('a')]], ['국어', [entry('b')]]]);
    assert.deepEqual(await saveComposedSubjects(scope, targets), {
        saved: new Map(), skipped: new Map(), failed: ['음악', '국어'],
    });
    assert.deepEqual(writes, []);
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

test('multi-subject save commits separately and isolates stale edits, failed writes and unloaded banks', async () => {
    const existing = {
        a: {subject: '음악', sentences: ['이전 문장']},
        b: {subject: '국어', sentences: ['다른 기기에서 저장함.']},
    };
    const writes = transaction('commentPhrases', existing);
    const run = firestore.runTransaction;
    let calls = 0;
    let busy = false;
    firestore.runTransaction = async callback => {
        assert.equal(busy, false);
        busy = true;
        try {
            if (++calls === 3) throw new Error('synthetic connection failure');
            return await run(callback);
        } finally { busy = false; }
    };
    const originals = new Map([
        ['음악', {a: ['이전 문장']}], ['국어', {b: ['이전 문장']}], ['수학', {}], ['과학', {}], ['도덕', {}],
    ]);
    const edits = new Map([
        ['음악', {a: ['장단을 표현함.']}],
        ['국어', {b: [], c: ['글의 내용을 파악함.']}],
        ['수학', {d: ['계산함.']}],
        ['사회', {e: ['지도에서 위치를 찾음.']}],
        ['도덕', {}],
        ['과학', {f: ['실험 결과를 설명함.']}],
    ]);
    assert.deepEqual(await saveSubjectPhrases(scope, originals, edits), {
        saved: ['음악', '과학'], conflicts: ['국어'], failed: ['수학', '사회'],
    });
    assert.equal(calls, 4);
    assert.deepEqual(writes.map(w => [w.id, w.data.subject]), [['a', '음악'], ['f', '과학']]);
    assert.deepEqual(existing.b.sentences, ['다른 기기에서 저장함.']);
});

test('a phrase key already assigned to another subject cannot be overwritten or deleted', async () => {
    const writes = transaction('commentPhrases', {});
    const originals = new Map([['음악', {}], ['국어', {a: ['문장']}], ['수학', {a: ['문장']}]]);
    const edits = new Map([['음악', {a: ['문장']}], ['국어', {a: ['다른 문장']}], ['수학', {a: []}]]);
    assert.deepEqual(await saveSubjectPhrases(scope, originals, edits), {
        saved: ['음악'], conflicts: ['국어', '수학'], failed: [],
    });
    assert.deepEqual(writes.map(w => w.data.subject), ['음악']);
});

test('changing accounts during a read prevents that subject and subsequent subjects from writing', async t => {
    t.after(() => { auth.currentUser = {uid: scope.uid}; });
    const writes = transaction('commentPhrases', {});
    const run = firestore.runTransaction;
    let calls = 0;
    firestore.runTransaction = callback => run(tx => {
        calls++;
        return callback({...tx, async get(ref) {
            const snapshot = await tx.get(ref);
            auth.currentUser = {uid: 'other'};
            return snapshot;
        }});
    });
    const originals = new Map([['음악', {}], ['국어', {}]]);
    const edits = new Map([['음악', {a: ['가락을 표현함.']}], ['국어', {b: ['시를 낭송함.']}]]);
    assert.deepEqual(await saveSubjectPhrases(scope, originals, edits), {
        saved: [], conflicts: [], failed: ['음악', '국어'],
    });
    assert.equal(calls, 1);
    assert.deepEqual(writes, []);
});
