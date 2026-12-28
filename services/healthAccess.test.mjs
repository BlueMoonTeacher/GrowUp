import test from 'node:test';
import assert from 'node:assert/strict';

// Run only against the local auth and Firestore emulators using the repository's rules.
const { FIREBASE_AUTH_EMULATOR_HOST: auth, FIRESTORE_EMULATOR_HOST: db } = process.env;
const local = host => /^127\.0\.0\.1:\d+$/.test(host || '');

test('health documents only allow the owner to read and write', { skip: !local(auth) || !local(db) }, async () => {
    async function identity() {
        const response = await fetch('http://' + auth + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-growup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnSecureToken: true }),
        });
        assert.equal(response.status, 200);
        return response.json();
    }
    const [owner, other] = await Promise.all([identity(),identity()]);
    const base = 'http://' + db + '/v1/projects/demo-growup/databases/(default)/documents/users/' + owner.localId + '/';
    const request = async (who, path, method) => {
        const response = await fetch(base + path, {
            method, headers: { 'Content-Type':'application/json', ...(who && {Authorization:'Bearer ' + who.idToken}) },
            body: method === 'PATCH' ? JSON.stringify({fields:{sample:{booleanValue:true}}}) : undefined,
        });
        return response.status;
    };
    for (const path of ['healthDays/2026-12-28/entries/item','healthDays/2026-12-28',
        'healthPreferences/default','healthPhotos/item','healthCompletions/item']) {
        assert.equal(await request(owner,path,'PATCH'),200);
        for (const stranger of [other,null]) {
            for (const method of ['GET','PATCH','DELETE']) {
                assert.equal(await request(stranger,path,method),403,path+' '+method);
            }
        }
        assert.equal(await request(owner,path,'GET'),200);
        assert.equal(await request(owner,path,'DELETE'),200);
    }
});
