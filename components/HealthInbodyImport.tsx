import React, { useMemo, useRef, useState } from 'react';
import writeXlsxFile from 'write-excel-file/browser';
import { parseInbodyFile, type InbodyRow } from '../utils/healthInbodyImport';
import { reviewInbody } from '../utils/healthInbodyRows';
import type { HealthEntry } from '../utils/healthLog';
import { bodyMetrics, metrics, type Metric } from '../utils/healthReports';
import { HealthDialog } from './HealthEditor';

type Props = {
    history: HealthEntry[];
    onImport: (items: InbodyRow[], progress: (count: number) => void) => Promise<number>;
    onSaved: (count: number, metric: Metric) => void;
    onClose: () => void;
};
const label = (metric: Metric) => {
    const [name, unit] = bodyMetrics[metric];
    return name + (unit ? ' (' + unit + ')' : '');
};

export default function HealthInbodyImport({ history, onImport, onSaved, onClose }: Props) {
    const picker = useRef<HTMLInputElement>(null);
    const [rows, setRows] = useState<InbodyRow[]>([]);
    const [skipped, setSkipped] = useState(0);
    const [excluded, setExcluded] = useState<Set<string>>(new Set());
    const [error, setError] = useState('');
    const [reading, setReading] = useState(false);
    const [progress, setProgress] = useState<number>();
    const busy = reading || progress != null;
    const list = useMemo(() => reviewInbody(rows,history), [history,rows]);
    const valid = list.filter(r => !r.status);
    const picked = valid.filter(r => !excluded.has(r.id));
    const columns = metrics.filter(k => rows.some(r => r.input[k] != null));
    const [page, setPage] = useState(0);
    const size = 25;
    const choose = async (file: File) => {
        setReading(true);
        setError('');
        setRows([]);
        setSkipped(0);
        setExcluded(new Set());
        setPage(0);
        try {
            const { rows, skipped } = await parseInbodyFile(file);
            setRows(rows);
            setSkipped(skipped);
            if (!rows.length) setError('등록할 측정값이 없어요. 측정일, 미래 시각, 단위를 확인해 주세요.');
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : '파일을 읽지 못했어요.');
        } finally {
            setReading(false);
        }
    };
    const download = async () => {
        const names = ['측정일시', ...metrics.map(label)];
        try {
            await writeXlsxFile([names.map(value => ({ value, fontWeight: 'bold' as const }))], {
                sheet: '인바디', columns: names.map(() => ({width: 23})), stickyRowsCount: 1,
            }).toFile('GrowUp-인바디-양식.xlsx');
        } catch {
            setError('양식을 내려받지 못했어요. 파일 저장 설정을 확인해 주세요.');
        }
    };
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy || !picked.length) return;
        setError('');
        setProgress(0);
        try {
            const metric = columns.find(k => picked.some(r => r.input[k] != null))!;
            const count = await onImport(picked, setProgress);
            onSaved(count, metric);
        } catch {
            setError('저장을 완료하지 못했어요. 이미 저장된 행은 제외되니 연결을 확인하고 다시 시도해 주세요.');
            setProgress(undefined);
        }
    };
    return <HealthDialog title="인바디 파일 가져오기" large busy={busy} onClose={onClose}>
        <form className="hr-import" onSubmit={save}>
            <div className="hj-row">
                <button className="work-button" type="button" disabled={busy} onClick={() => picker.current?.click()}>
                    {reading ? '읽는 중' : rows.length ? '파일 다시 선택' : '엑셀·CSV 선택'}
                </button>
                <button className="hj-text" type="button" disabled={busy} onClick={download}>엑셀 양식 받기</button>
                <input hidden ref={picker} type="file" aria-label="인바디 측정 파일" accept=".xlsx,.csv,.tsv" disabled={busy}
                    onChange={e => {
                        const file = e.currentTarget.files?.[0];
                        e.currentTarget.value = '';
                        if (file) void choose(file);
                    }}/>
            </div>
            {!rows.length && <p>측정일시와 체중, 골격근량 등 한 가지 이상의 지표가 있는 본인 파일을 선택하세요.
                한글·영문 열을 지원해요. XLSX, CSV, TSV 형식으로 10MB까지 읽을 수 있어요.</p>}
            <p>원본 파일은 이 기기에서만 읽어요. 본인 기록인지 확인한 뒤 선택한 날짜와 수치만 계정에 저장하세요.
                측정 시각이 없으면 00:00으로 표시해요.</p>
            {skipped > 0 && <p role="status">날짜나 수치를 확인할 수 없는 행 {skipped}건을 제외했어요.</p>}
            {list.length > 0 && <>
                <div className="hj-row">
                    <strong aria-live="polite">{list.length}건 중 {picked.length}건 선택</strong>
                    {list.length > valid.length && <span>중복·시각 겹침 {list.length - valid.length}건 제외</span>}
                </div>
                <div className="hr-preview" tabIndex={0} aria-label="등록할 측정값 확인">
                    <table>
                        <thead><tr>
                            <th><input aria-label="등록 가능한 모든 측정값 선택" type="checkbox" disabled={busy || !valid.length}
                                checked={!!valid.length && picked.length === valid.length}
                                onChange={e => setExcluded(new Set(e.target.checked ? [] : valid.map(r => r.id)))}/></th>
                            <th scope="col">측정일시</th>
                            {columns.map(k => <th key={k} scope="col">{label(k)}</th>)}
                        </tr></thead>
                        <tbody>{list.slice(page*size,(page+1)*size).map(({date,id,input,status},index) =>
                            <tr key={id + ':' + index} data-skip={!!status || excluded.has(id)}>
                                <td><input aria-label={date + ' ' + input.time + ' 선택'} type="checkbox" disabled={busy || !!status}
                                    checked={!status && !excluded.has(id)} onChange={e => {
                                        const next = new Set(excluded);
                                        if (e.target.checked) next.delete(id); else next.add(id);
                                        setExcluded(next);
                                    }}/></td>
                                <th scope="row">{date}　{input.time}{status && <small>{status}</small>}</th>
                                {columns.map(k => <td key={k}>{input[k] ?? '—'}</td>)}
                            </tr>)}</tbody>
                    </table>
                </div>
                {list.length > size && <div className="hj-row">
                    <button className="work-button" type="button" disabled={page === 0} onClick={() => setPage(page-1)}>이전</button>
                    <span>{page+1} / {Math.ceil(list.length/size)}</span>
                    <button className="work-button" type="button" disabled={(page+1)*size >= list.length} onClick={() => setPage(page+1)}>다음</button>
                </div>}
            </>}
            {error && <p role="alert">{error}</p>}
            <footer>
                <button type="button" className="work-button" disabled={busy} onClick={onClose}>닫기</button>
                <button className="work-primary" disabled={busy || !picked.length} type="submit">
                    {progress != null ? progress + '건 저장 중' : picked.length ? picked.length + '건 등록' : '선택한 기록 등록'}
                </button>
            </footer>
        </form>
    </HealthDialog>;
}
