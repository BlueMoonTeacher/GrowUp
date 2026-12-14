import React from 'react';
import type { Student } from '../types';

type StudentNumberProps = {
    student: Pick<Student, 'number' | 'gender'>;
    withUnit?: boolean;
};

export function StudentNumber({ student, withUnit = false }: StudentNumberProps) {
    const gender = student.gender?.trim();
    return (
        <span className="student-number" data-gender={gender} title={gender || undefined}>
            {student.number}{withUnit && '번'}
        </span>
    );
}
