import { bodyKeys, readHealthInput, seoulDate, seoulTime, type BodyInput } from './healthLog.ts';
import { isScheduleDate } from './scheduleRange.ts';

export type InbodyRow = { date: string; input: BodyInput };
type Metric = typeof bodyKeys[number];
type Field = Metric | 'date' | 'time' | 'identity';
type Cell = string | number | Date | boolean | null;
type Grid = Cell[][];
type Column = { field: Field; index: number; unit: string };

const aliases: Record<Field, string[]> = {
    date: ['측정일시', '측정일자', '측정날짜', '측정일', '검사일시', '검사일자', '검사일', '검사날짜',
        '검사날짜시간', '측정날짜시간', '날짜', '일자', '일시', '검사일자시간', '측정일자시간',
        '측정일시간', '검사일시간', '검사년월일', '측정년월일', '날짜시간', '측정일시각', '검사일시각',
        'date', 'datetime', 'dateandtime', 'testdate', 'testdatetime', 'testdateandtime',
        'measurementdate', 'measurementdatetime', 'measurementdateandtime', 'measuredat', 'timestamp', 'datetest'],
    time: ['시각', '시간', '측정시각', '측정시간', '검사시간', '검사시각', 'time', 'testtime', 'measurementtime'],
    identity: ['id', 'userid', 'memberid', 'patientid', 'subjectid', 'clientid', 'customerid', 'inbodyid',
        'name', 'username', 'patientname', 'membername', '이름', '성명', '아이디', '회원명', '회원번호',
        '성함', '사용자', '사용자명', '회원id', '사용자id', '생년월일', 'dateofbirth', 'birthday', '휴대폰번호', '전화번호', 'phone'],
    weight: ['체중', '몸무게', 'weight', 'bodyweight', 'wt'],
    muscle: ['골격근량', '골격근', 'skeletalmusclemass', 'smm'],
    fat: ['체지방량', 'bodyfatmass', 'fatmass', 'bfm'],
    fatRate: ['체지방률', '체지방율', 'percentbodyfat', 'bodyfatpercentage', 'bodyfatpercent', 'pbf'],
    bmi: ['체질량지수', '신체질량지수', 'bodymassindex', 'bmi'],
    visceral: ['내장지방레벨', '내장지방수준', 'visceralfatlevel', 'vfl'],
    abdomen: ['복부지방률', '복부지방율', '허리엉덩이둘레비', 'waisttohipratio', 'waisthipratio', 'whr'],
    water: ['체수분', '체수분량', '총체수분', '총체수분량', 'totalbodywater', 'bodywater', 'tbw'],
    protein: ['단백질', '단백질량', '단백질질량', 'protein', 'proteinmass'],
    minerals: ['무기질', '무기질량', 'minerals', 'mineral', 'mineralmass'],
    metabolic: ['기초대사량', 'basalmetabolicrate', 'bmr'],
    waist: ['허리둘레', '복부둘레', 'waist', 'waistcircumference', 'abdominalcircumference'],
    score: ['인바디점수', '인바디스코어', 'inbodyscore', 'fitnessscore'],
};
const names = new Map(Object.entries(aliases).flatMap(([key, list]) => list.map(v => [v, key as Field] as const)));
const units: Record<Metric, string[]> = {
    weight: ['kg'], muscle: ['kg'], fat: ['kg'], fatRate: ['%'], bmi: ['kg/m2', 'kg/m^2', 'kgm2'],
    visceral: ['level', '레벨', '단계'], abdomen: ['ratio', '비율'], water: ['l', 'ℓ'],
    protein: ['kg'], minerals: ['kg'], metabolic: ['kcal', 'kcal/day', 'kcal/d', 'kcal/일'],
    waist: ['cm'], score: ['점', 'pts', 'points', 'score'],
};
const unitTokens = new Set([...Object.values(units).flat(), 'lb', 'lbs', 'g', 'ml', 'inch', 'in', 'oz', 'cm2', 'kj']);
const normalize = (v: Cell) => String(v ?? '').normalize('NFKC').trim().toLowerCase();
const compact = (s: string) => s.replace(/[\s.,&/_:·%-]/g, '');

function column(value: Cell, index: number): Column | undefined {
    if (typeof value !== 'string') return;
    const name = normalize(value).replace(/^\s*\d+\s*[.):_-]\s*/, '');
    // Exact matches prevent "Weight Control" and "SMM Normal Range" from becoming measurements.
    const parts = name.split(/[[\]()]/).map(s => s.replace(/\s/g, '')).filter(Boolean);
    let base = parts[0] ?? '';
    let unit = parts.find(p => unitTokens.has(p)) ?? '';
    if (!unit) {
        const suffix = base.match(/(kg\/m\^?2|kcal\/day|kcal|kg|cm|lbs?|%|(?<=수분)l)$/)?.[0];
        if (suffix) {
            unit = suffix;
            base = base.slice(0, -unit.length);
        }
    }
    let field = names.get(compact(base));
    if (compact(base) === 'bodyfat' || compact(base) === '체지방') {
        if (unit === '%') field = 'fatRate';
        if (unit === 'kg') field = 'fat';
    }
    if (!field || parts.some(p => /normalrange|lowerlimit|upperlimit|정상범위|하한|상한|^min$|^max$/.test(p))) return;
    return { field, index, unit };
}

function header(grid: Grid) {
    for (let i = 0; i < grid.length; i++) {
        const columns = grid[i].map(column).filter((c): c is Column => !!c);
        const date = columns.find(c => c.field === 'date') ?? columns.find(c => c.field === 'time');
        const measurements = columns.filter(c => bodyKeys.includes(c.field as Metric));
        if (date && measurements.length) return { i, columns, date, measurements };
    }
}

function csvGrid(text: string, separator: string): Grid {
    const rows: Grid = [];
    let row: string[] = [];
    let quoted = false;
    let cell = '';
    for (let i = 0; i <= text.length; i++) {
        const c = text[i] ?? '\n';
        if (c === '"' && (quoted || !cell.trim())) {
            if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
            else quoted = !quoted;
        } else if (!quoted && (c === separator || c === '\n' || c === '\r')) {
            row.push(cell.trim());
            cell = '';
            if (c !== separator) {
                if (row.some(Boolean)) rows.push(row);
                row = [];
                if (c === '\r' && text[i + 1] === '\n') i++;
            }
        } else cell += c;
    }
    if (quoted) throw new Error('CSV의 따옴표와 구분 기호를 확인해 주세요.');
    return rows;
}

async function readTables(file: File): Promise<Grid[]> {
    if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('내용이 있는 10MB 이하 파일을 선택해 주세요.');
    if (/\.xlsx$/i.test(file.name)) {
        try {
            const { default: read } = await import('read-excel-file/universal-single-thread');
            const sheets = await read(file, { detailed: true });
            return sheets.map(s => s.cells.map(row => row.map(c => {
                // Excel stores 21% as .21. Leave ordinary numeric cells in the unit stated by the header.
                if (typeof c?.value === 'number' && (c.format?.includes('%') || [9, 10].includes(c.formatId))) {
                    return Number((c.value * 100).toFixed(8)) + '%';
                }
                return c?.value ?? null;
            })));
        } catch {
            throw new Error('엑셀 파일을 읽지 못했어요. 암호를 해제하고 XLSX 또는 CSV로 다시 저장해 주세요.');
        }
    }
    if (!/\.(csv|tsv)$/i.test(file.name)) throw new Error('XLSX, CSV 또는 TSV 파일을 선택해 주세요.');
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        try { text = new TextDecoder('euc-kr', { fatal: true }).decode(bytes); }
        catch { throw new Error('문자 인코딩을 확인해 주세요. UTF-8 또는 CP949로 저장할 수 있어요.'); }
    }
    let error: Error | undefined;
    for (const sep of [',', ';', '\t']) {
        if (!text.includes(sep)) continue;
        try {
            const grid = csvGrid(text, sep);
            if (header(grid)) return [grid];
        } catch (e) {
            if (e instanceof Error) error = e;
        }
    }
    if (error) throw error;
    return [];
}

const pad = (n: number) => String(n).padStart(2, '0');
const excelStamp = (serial: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86400) * 1000);
function timeOf(value: Cell) {
    if (value instanceof Date) return value.toISOString().slice(11, 16);
    const raw = normalize(value).replace(/^(\d{1,2})(\d{2})(\d{2})$/, '$1:$2:$3');
    if (/^0(?:\.\d+)?$/.test(raw)) return excelStamp(Number(raw)).toISOString().slice(11, 16);
    const match = raw.match(/^(오전|오후|am|pm)?\s*(\d{1,2})(?::|시\s*)?(\d{2})(?:(?::|분\s*)(\d{2})(?:\.\d+)?초?|분)?\s*(am|pm)?$/);
    if (!match) return;
    const half = match[1] ?? match[5];
    let hour = Number(match[2]);
    if (half && (hour < 1 || hour > 12)) return;
    if (half) hour = hour % 12 + (half === 'pm' || half === '오후' ? 12 : 0);
    if (hour > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59) return;
    return pad(hour) + ':' + match[3];
}

function stampOf(value: Cell, clock: Cell) {
    let date: string;
    let time: string | undefined;
    const s = normalize(value);
    if (value instanceof Date || /^\d{5}(?:\.\d+)?$/.test(s)) {
        const iso = (value instanceof Date ? value : excelStamp(Number(s))).toISOString();
        date = iso.slice(0, 10);
        time = iso.slice(11, 16);
    } else {
        const ymd = s.match(/^(\d{4})\s*[./년-]?\s*(\d{1,2})\s*[./월-]?\s*(\d{1,2})[일.]?(.*)$/);
        const mdy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/);
        if (!ymd && !mdy) return;
        const [year, month, day, rest] = ymd ? ymd.slice(1) : [mdy[3], mdy[1], mdy[2], mdy[4]];
        date = year + '-' + pad(Number(month)) + '-' + pad(Number(day));
        if (!isScheduleDate(date)) return;
        const tail = rest.trim().replace(/^t/, '');
        if (/(?:z|[+-]\d\d:?\d\d)$/.test(tail)) {
            const instant = new Date(date + 'T' + tail.toUpperCase());
            if (!Number.isFinite(instant.getTime())) return;
            date = seoulDate(instant);
            time = seoulTime(instant);
        } else if (tail) time = timeOf(tail);
        else time = '00:00';
    }
    if (normalize(clock)) time = timeOf(clock);
    if (!time || date < '1900-03-01' || !isScheduleDate(date)) return;
    return { date, time };
}

function measurement(value: Cell, field: Metric, unit: string) {
    const text = normalize(value);
    if (!text || /^(?:-|—|n\/a|null)$/.test(text)) return;
    const match = text.match(/^(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?|[.,]\d+)\s*([^\d\s].*)?$/);
    if (!match) return NaN;
    const suffix = match[2]?.replace(/\s/g, '') ?? unit;
    if (suffix && !units[field].includes(suffix)) return NaN;
    const raw = match[1];
    const n = Number(raw.includes('.') || (field === 'metabolic' && /,\d{3}$/.test(raw))
        ? raw.replaceAll(',', '') : raw.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || (n === 0 && ['weight', 'bmi', 'metabolic', 'waist'].includes(field))) return NaN;
    return n;
}

export async function parseInbodyFile(file: File): Promise<{ rows: InbodyRow[]; skipped: number }> {
    const tables = (await readTables(file)).flatMap(grid => {
        const h = header(grid);
        return h ? [{ grid, ...h }] : [];
    });
    if (!tables.length) throw new Error('측정일 또는 측정일시 열과 체중, 골격근량 등 측정값 열이 있는지 확인해 주세요.');
    if (tables.length > 1) throw new Error('측정표가 여러 시트에 있어요. 본인 기록만 한 시트에 담아 주세요.');
    const { grid, i, date, measurements, columns } = tables[0];
    const time = columns.find(c => c.field === 'time' && c !== date);
    const identities = columns.filter(c => c.field === 'identity');
    const uniqueFields = columns.filter(c => c.field !== 'identity').map(c => c.field);
    if (new Set(uniqueFields).size !== uniqueFields.length) throw new Error('같은 항목의 열이 여러 개예요. 항목별로 한 열만 남겨 주세요.');
    const rows: InbodyRow[] = [];
    let skipped = 0;
    const seen = new Map<number, string>();
    const now = new Date();
    const last = seoulDate(now) + seoulTime(now);
    let dataStart = i + 1;
    const possibleUnits = grid[dataStart];
    if (possibleUnits && measurements.some(c => unitTokens.has(compactUnit(possibleUnits[c.index])))) {
        for (const c of measurements) {
            const unit = compactUnit(possibleUnits[c.index]);
            if (unit && unit !== '-') c.unit = unit;
        }
        dataStart++;
    }
    for (const c of measurements) {
        if (c.unit && !units[c.field as Metric].includes(c.unit)) throw new Error('측정값 단위를 확인해 주세요. kg, cm, L, %, kcal 기준으로 불러올 수 있어요.');
    }
    const dataRows = grid.slice(dataStart);
    if (header(dataRows)) throw new Error('측정표가 여러 개예요. 본인 기록을 한 표에 정리해 주세요.');
    for (const row of dataRows) {
        if (row.every(v => !normalize(v))) continue;
        // Unquoted thousands or decimal commas can shift every subsequent column.
        if (row.slice(grid[i].length).some(v => normalize(v))) { skipped++; continue; }
        const stamp = stampOf(row[date.index], time && row[time.index]);
        if (!stamp || stamp.date + stamp.time > last) { skipped++; continue; }
        for (const c of identities) {
            const id = String(row[c.index] ?? '').trim();
            if (!id) continue;
            if (seen.has(c.index) && seen.get(c.index) !== id) {
                throw new Error('여러 사람의 기록이 섞여 있어요. 본인 기록만 남긴 파일을 선택해 주세요.');
            }
            seen.set(c.index, id);
        }
        const input: BodyInput = { kind: 'body', source: 'inbody', time: stamp.time };
        for (const c of measurements) {
            const field = c.field as Metric;
            const n = measurement(row[c.index], field, c.unit);
            if (n != null) input[field] = n;
        }
        const body = readHealthInput(input);
        if (body?.kind !== 'body' || (body.weight != null && [body.fat, body.muscle, body.water, body.protein, body.minerals]
            .some(v => v != null && v > body.weight))) {
            skipped++;
            continue;
        }
        rows.push({ date: stamp.date, input: body });
    }
    return { rows, skipped };
}

function compactUnit(value: Cell) {
    return normalize(value).replace(/[\s()[\]]/g, '');
}
