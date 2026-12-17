import assert from 'node:assert/strict';
import test from 'node:test';
import { STORAGE_BUCKET, TEMPLATE_FILE_URL, storageDownloadUrl } from './storageLocation.ts';

const host = 'https://firebasestorage.googleapis.com';
const oldBucket = 'forstudents-e1117.firebasestorage.app';
const oldPrefix = host + '/v0/b/' + oldBucket + '/o/';
const seoulPrefix = host + '/v0/b/forstudents-e1117-growup-seoul/o/';

test('new uploads and the public template use Seoul without a template token', () => {
    assert.equal(STORAGE_BUCKET, 'forstudents-e1117-growup-seoul');
    assert.equal(TEMPLATE_FILE_URL, seoulPrefix + 'forms%2FSample%20form.hwp?alt=media');
});

test('legacy schedule links keep the exact encoded object, query and fragment', () => {
    const suffix = 'users%2Fu%2FscheduleAttachments%2Fe%2F%ED%95%9C%20%252F.png?alt=media&token=demo%2Babc%3D#preview';
    const migrated = storageDownloadUrl(oldPrefix + suffix);
    assert.equal(migrated, seoulPrefix + suffix);
    assert.equal(storageDownloadUrl(migrated), migrated);
});

test('other hosts, buckets, local previews and embedded URLs stay unchanged', () => {
    for (const url of [
        host + '.example.com/v0/b/' + oldBucket + '/o/file',
        host + '/v0/b/' + oldBucket + '-other/o/file',
        host + '/v0/b/' + oldBucket + '/other/file',
        'https://example.com/?target=' + oldPrefix + 'file',
        'blob:https://example.com/preview',
        '',
    ]) assert.equal(storageDownloadUrl(url), url);
});
