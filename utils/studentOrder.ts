import type { Student } from '../types';

function rosterNumber(student: Student) {
    const number = Number.parseInt(student.number, 10);
    return number > 0 ? number : Infinity;
}

export function byStudentNumber(a: Student, b: Student) {
    return rosterNumber(a) - rosterNumber(b) || a.name.hangul.localeCompare(b.name.hangul, 'ko');
}
