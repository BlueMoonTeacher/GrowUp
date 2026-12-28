import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// No Firebase initialization, provider connection or billable requests.
const gateway = 'data:text/javascript,' + encodeURIComponent(`
    export const requests = [];
    export async function generateAIContent(input) {
        requests.push(input);
        return {text:JSON.stringify({protein:'24', kcal:'', student:'비공개', note:'기록', weight:'68'})};
    }
`);
const hook = registerHooks({
    resolve(name, context, next) {
        if (context.parentURL?.endsWith('/healthPhoto.ts') && name === './secureGeminiApi') {
            return {url:gateway, shortCircuit:true};
        }
        return next(name, context);
    },
});
const { chartNumbers, compressHealthPhoto, readHealthPhoto } = await import('./healthPhoto.ts');
const { requests } = await import(gateway);
hook.deregister();

test('health photo OCR requires consent and only supplies the selected image and fixed instruction to the chosen provider', async () => {
    const request = {kind:'meal', model:'gpt-6.1-terra', photo:'data:image/jpeg;base64,YQ==', note:'내 메모'};
    await assert.rejects(readHealthPhoto(request));
    await assert.rejects(readHealthPhoto({...request, consent:false}));
    await assert.rejects(readHealthPhoto({...request, consent:true, photo:'https://example.org/pic'}));
    assert.equal(requests.length, 0);
    const response = await readHealthPhoto({...request, consent:true});
    assert.equal(requests.length, 1);
    assert.deepEqual(response.numbers, {protein:24});
    const sent = requests[0];
    assert.equal(sent.model, request.model);
    assert.equal(sent.exactModel, true);
    assert.deepEqual(sent.contents.parts[0].inlineData, {data:'YQ==', mimeType:'image/jpeg'});
    assert.equal(sent.contents.parts.length, 2);
    assert.doesNotMatch(JSON.stringify(sent), /내 메모|비공개/);
    assert.deepEqual(Object.keys(sent.config.responseSchema.properties), ['kcal','protein','carbs','fat']);
});

test('only numeric values from the corresponding chart are allowed, including an explicit zero', () => {
    assert.deepEqual(chartNumbers('body', {name:'이름', score:101, weight:0, bmi:'23.5', muscle:32.5,
        visceral:'', water:'20 L', abdomen:null, kcal:250, protein:'0', fatRate:-1}),
        {bmi:23.5, muscle:32.5, protein:0});
    assert.deepEqual(chartNumbers('meal', {protein:'', kcal:null, carbs:Infinity, fat:'12%'}), {});
});

test('photo input re-encodes pixels to a bounded JPEG without forwarding source bytes', async t => {
    await assert.rejects(compressHealthPhoto(new File(['invalid'], 'x.svg', {type:'image/svg+xml'})));
    t.after(() => {delete globalThis.Image; delete globalThis.document;});
    let drawn = false;
    const canvas = {
        getContext: () => ({fillRect() {}, drawImage() {drawn=true;}}),
        toDataURL(type, quality) {
            assert.equal(type, 'image/jpeg');
            assert.equal(this.width, 2048);
            assert.equal(this.height, 1024);
            return 'data:image/jpeg;base64,' + (quality >= .8 ? 'A'.repeat(940000) : 'YQ==');
        },
    };
    globalThis.document = {createElement: () => canvas};
    globalThis.Image = class { naturalWidth=4096; naturalHeight=2048; async decode() {} };
    const result = await compressHealthPhoto(new File(['EXIF'], 'x.jpg', {type:'image/jpeg'}));
    assert.equal(drawn, true);
    assert.equal(result, 'data:image/jpeg;base64,YQ==');
    assert.equal(canvas.width, 0);
});
