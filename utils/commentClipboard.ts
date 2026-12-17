import type { Student } from '../types';
import { byStudentNumber } from './studentOrder.ts';

// One plain-text column. A missing comment still occupies its student's row,
// including at either end of the roster. A gap in student numbers is not a row.
export function commentColumn(students: readonly Student[], comments: Readonly<Record<string, string>>) {
    return [...students].sort(byStudentNumber).map(({id}) =>
        (comments[id] ?? '').trim().replace(/[\s\u0085]+/g, space =>
            /[\t-\r\u0085\u2028\u2029]/.test(space) ? ' ' : space)
    ).join('\n');
}
