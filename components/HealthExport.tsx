import React, { useState } from 'react';
import { shiftDay, type HealthEntry, type HealthSettings } from '../utils/healthLog';
import { HealthDialog } from './HealthEditor';
import { healthMetadata } from '../utils/healthReports';

export default function HealthExport({
    today,
    date,
    history,
    settings,
    onClose,
    ensureRange,
    loadPhoto,
}: {
    today: string;
    date: string;
    history: HealthEntry[];
    settings: HealthSettings;
    onClose: () => void;
    ensureRange: (start: string, end: string) => Promise<HealthEntry[]>;
    loadPhoto: (id: string) => Promise<string>;
}) {
    const [start, setStart] = useState([history.at(-1)?.date, date, shiftDay(today, -6)].filter(Boolean).sort()[0]);
    const [end, setEnd] = useState(today);
    const [images, setImages] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const selected = await ensureRange(start, end);
            if (!selected) throw new Error();
            const records = [];
            for (const { scheduleId, photo, ...entry } of selected) {
                const image = images && photo ? await loadPhoto(entry.id) : undefined;
                records.push({ ...entry, ...healthMetadata(entry), image });
            }
            const data = JSON.stringify({ version: 1, start, end, settings, records }, null, 2);
            const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'GrowUp-건강기록-' + start + '_' + end + '.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            onClose();
        } catch {
            setError('내보내지 못했어요. 연결 상태를 확인하거나 1년씩 나눠 조회해 주세요.');
        } finally {
            setBusy(false);
        }
    };
    return (
        <HealthDialog title="건강 데이터 내보내기" busy={busy} onClose={onClose}>
            <form onSubmit={save}>
                <fieldset disabled={busy}>
                    <p>
                        선택한 기간의 건강 기록과 목표, 즐겨찾기, 운동 루틴을 JSON 파일로 저장해요. 개인정보가 담긴 파일은
                        안전한 곳에 보관하세요.
                    </p>
                    <div className="hj-fields">
                        <label>
                            시작일
                            <input type="date" required max={end} value={start} onChange={(e) => setStart(e.target.value)} />
                        </label>
                        <label>
                            종료일
                            <input
                                type="date"
                                required
                                min={start}
                                max={today}
                                value={end}
                                onChange={(e) => setEnd(e.target.value)}
                            />
                        </label>
                    </div>
                    <label className="hj-check">
                        <input type="checkbox" checked={images} onChange={() => setImages(!images)} />
                        첨부 사진 포함
                    </label>
                    <p>구버전에서 기록한 날짜도 조회해요. 이전 기록이 더 있으면 시작일을 앞당겨 주세요.</p>
                </fieldset>
                {error && <p role="alert">{error}</p>}
                <footer>
                    <button className="work-button" type="button" disabled={busy} onClick={onClose}>
                        취소
                    </button>
                    <button className="work-primary" type="submit" disabled={busy}>
                        {busy ? '준비 중' : 'JSON 저장'}
                    </button>
                </footer>
            </form>
        </HealthDialog>
    );
}
