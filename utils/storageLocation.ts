export const STORAGE_BUCKET = 'forstudents-e1117-growup-seoul';

const firebaseBuckets = 'https://firebasestorage.googleapis.com/v0/b/';
const files = firebaseBuckets + STORAGE_BUCKET + '/o/';
const legacyFiles = firebaseBuckets + 'forstudents-e1117.firebasestorage.app/o/';

export const TEMPLATE_FILE_URL = files + encodeURIComponent('forms/Sample form.hwp') + '?alt=media';

// 기존 일정의 저장된 주소는 그대로 두고, 표시할 때만 버킷을 바꾼다.
export function storageDownloadUrl(url: string): string {
    return url?.startsWith(legacyFiles) ? files + url.slice(legacyFiles.length) : url;
}
