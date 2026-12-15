import React from 'react';
import type { AttendanceType, AttendanceCategory } from '../types';
import { getAttendanceSymbol } from '../utils/attendanceUtils';

interface MarkProps {
  type: AttendanceType;
  category: AttendanceCategory;
  print?: boolean;
}

export function AttendanceMark({ type, category, print }: MarkProps) {
  const mark = getAttendanceSymbol(type, category);
  const label = (category === '인정' ? '출석인정' : category) + ' ' + type;
  return (
    <span className={print ? 'neis-mark' : 'att-mark'} data-kind={category} aria-label={label} title={label}>
      {mark === '∽' ? (
        // 일부 글꼴은 U+223D를 짧은 물결로 표시한다. 복사할 문자는 유지하고 나이스 모양으로 그린다.
        <span className="att-reversed-tilde">
          <span>{mark}</span>
          <svg aria-hidden="true" viewBox="0 0 24 16">
            <path d="M8 4.5A4.4 4.4 0 1 0 9.4 11L14.6 5A4.4 4.4 0 1 1 16 11.5"/>
          </svg>
        </span>
      ) : mark}
    </span>
  );
}
