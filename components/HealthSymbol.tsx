import React from 'react';
import type { HealthInput } from '../utils/healthLog';

// A shared outline, rounded corners and a small area of soft colour for each category.
const shapes = {
    water: <>
        <path fill="#a1e1ed" d="M15 3C12 8 6 13.5 6 18.3a9 9 0 0 0 18 0C24 13.5 18 8 15 3Z"/>
        <path d="M10 18.2c0 2.8 1.9 4.6 4.2 4.9" stroke="white" strokeWidth="2.4"/>
    </>,
    beverages: <>
        <path d="m16 17 4-13 5-1"/>
        <path fill="#b1e7d2" stroke="none" d="M6.8 15q4-2.5 8 0t8 0l-1.3 10q-.2 2-2.2 2h-9q-2 0-2.2-2Z"/>
        <path d="M6 9h18l-2.2 16q-.3 2-2.3 2h-9q-2 0-2.3-2ZM7 15q4-2.5 8 0t8 0"/>
        <path d="m11 18 .6 4" stroke="white" strokeWidth="2.2"/>
    </>,
    coffee: <>
        <path d="M21 12h2.7a3.6 3.6 0 0 1 0 7.2H21M4 26h21M10 3c-2.5 2.1 2 2.9 0 5m6-5c-2.5 2.1 2 2.9 0 5"/>
        <path fill="#f7ddbb" d="M5 11h16.5v6.5a6.5 6.5 0 0 1-6.5 6.4h-3.5A6.5 6.5 0 0 1 5 17.5Z"/>
        <path stroke="white" d="M8.6 14.5v2.6"/>
    </>,
    exercise: <g transform="rotate(-30 15 15)">
        <path d="M2 15h26" strokeWidth="3"/>
        <rect fill="#abdfc5" x="5" y="7" width="5.5" height="16" rx="2"/>
        <rect fill="#abdfc5" x="19.5" y="7" width="5.5" height="16" rx="2"/>
        <path d="M2 12v6m26-6v6"/>
    </g>,
    activeDays: <>
        <rect x="3.5" y="5.5" width="23" height="21" rx="4" fill="#e5f7fb"/>
        <path d="M4 11h22M9 3v5m12-5v5"/>
        <path d="m10 18 3.2 3.2L20 15" strokeWidth="2.4"/>
    </>,
    stopwatch: <>
        <circle cx="15" cy="17" r="10.5" fill="#fff4d7"/>
        <path d="M12 2.5h6M15 3v3m8 3 2-2M15 11v6l4 2"/>
    </>,
    cardio: <>
        <path d="M3 17 5 8c.4-1.6 1.8-1.7 2.6-.5 2.5 3.9 4.5 4 7.6 1.3l5.4 6c1.6 1.8 6.4 1.2 6.4 5.2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" fill="#dddffb"/>
        <path d="M3 18c6 0 9 3 15 3h9M16.8 11l-2.4 2.2M20 14l-2.4 2.2"/>
    </>,
    volleyball: <>
        <circle cx="15" cy="15" r="12" fill="#fff"/>
        <path d="M15 15c-5.7-.3-9.1-1.9-11-5.1A12 12 0 0 1 17 3.2C20 7 17.8 12 15 15Z" fill="#fde39b" stroke="none"/>
        <path d="M15 15c4.3-5.7 3.6-9 2-11.8M15 15c4 1.2 8 4.4 8.6 8.3M15 15c-4.2 3.5-7.7 3.4-11.5 3.3M4 10c5 5 12 4 13 4M9 5c1 3 4 5 8 5M7 24c10-1 13-6 13-6M22 6c1.8 3.3 1 7.9-1.2 11.8" strokeWidth="1.45"/>
    </>,
    basketball: <>
        <circle cx="15" cy="15" r="12" fill="#ffd2a2"/>
        <path d="m6.5 6.5 17 17m0-17-17 17M3.3 12A12 12 0 0 1 12 26.7M18 3.3A12 12 0 0 0 26.7 18" strokeWidth="1.5"/>
    </>,
    rest: <>
        <path d="M15 24c-7 0-11-5-11-11 5 0 9 2 11 7 2-5 6-7 11-7 0 6-4 11-11 11Z" fill="#b8e6d2"/>
        <path d="M10 14c0-4 2-7 5-10 3 3 5 6 5 10m-5 6v4"/>
    </>,
    meal: <>
        <path d="M6 14a5 5 0 0 1 4.7-5 5.7 5.7 0 0 1 9.5.5A4.4 4.4 0 0 1 25 14" fill="white"/>
        <path d="M3 14h24c-.6 6.9-5.5 11-12 11S3.7 21 3 14Z" fill="#ace1c9"/>
        <path d="M11 26.5h8M6 18h18M18 7l6-4m-2.5 6 6-2.5"/>
    </>,
    protein: <>
        <path d="M24.5 17.7c0 5.5-4.1 9.3-9.5 9.3s-9.5-3.8-9.5-9.3C5.5 11.6 10.1 3 15 3s9.5 8.6 9.5 14.7Z" fill="#fffdf6"/>
        <circle cx="15" cy="18" r="4.7" fill="#f9cd68" stroke="#cca249" strokeWidth="1.25"/>
    </>,
    sleep: <>
        <path fill="#d3d5f7" d="M12 4a11.8 11.8 0 0 0 14 14A11.6 11.6 0 1 1 12 4Z"/>
        <path fill="#f5d77f" d="m21 3 1.3 3.7L26 8l-3.7 1.3L21 13l-1.3-3.7L16 8l3.7-1.3Z" strokeWidth="1.45"/>
    </>,
    pain: <>
        <path fill="#f9d7d3" d="M15 26C10 22.4 3 17.5 3 11.5a6.6 6.6 0 0 1 12-4 6.6 6.6 0 0 1 12 4C27 17.5 20 22.4 15 26Z"/>
        <path d="M8 15h4l2-4 2.6 8 2-4H22"/>
    </>,
    average: <>
        <rect x="4" y="11" width="5" height="15" rx="1.5" fill="#c5ebdd"/>
        <rect x="12.5" y="4" width="5" height="22" rx="1.5" fill="#99ddc7"/>
        <rect x="21" y="15" width="5" height="11" rx="1.5" fill="#def5ed"/>
        <path d="M2 11h26" strokeDasharray="2 3"/>
    </>,
    peak: <>
        <path d="M3 25 13.5 5a1.6 1.6 0 0 1 3 0L27 25Z" fill="#ffdfa9"/>
        <path d="m10 12 3 2 3-3 4 3" fill="none"/>
    </>,
    alcohol: <>
        <path d="M8 4h14v7a7 7 0 0 1-14 0Zm7 14v8m-5 0h10"/>
        <path fill="#decce9" d="M8 10h14v1a7 7 0 0 1-14 0Z"/>
    </>,
    body: <>
        <rect x="4" y="4" width="22" height="22" rx="6" fill="#c9edda"/>
        <path d="M9 10q6-4 12 0l-3 5h-6Z" fill="white"/>
        <path d="m15 15 2-4"/>
    </>,
    fat: <>
        <circle cx="14.5" cy="9" r="6" fill="#ffedc9"/>
        <circle cx="9" cy="20" r="6" fill="#ffdc95"/>
        <circle cx="21" cy="20" r="6" fill="#fff4d7"/>
        <path d="M12 8.5a2.5 2.5 0 0 1 2-2M6.5 19.5a2.5 2.5 0 0 1 2-2" stroke="white"/>
    </>,
    fatRate: <>
        <circle cx="15" cy="15" r="11.8" fill="#ffe1da"/>
        <path d="M10 21 20 9"/>
        <circle cx="10.5" cy="10.5" r="2.2" fill="white"/>
        <circle cx="19.5" cy="19.5" r="2.2" fill="white"/>
    </>,
    tape: <>
        <path d="M3 11v8a8 5 0 0 0 8 5h16V14H11Z" fill="#ffebbb"/>
        <ellipse cx="11" cy="10.5" rx="8" ry="4.5" fill="#fff6df"/>
        <path d="M9 10.5h4M10 21v3m5-5v5m5-3v3"/>
    </>,
    minerals: <>
        <path d="m4 18 3-9 6 3 5-9 7 7-3 14-11 3Z" fill="#daeffa"/>
        <path d="m13 12-2 15m0 0 7-13 7-4m-7 4V3"/>
    </>,
    metabolic: <>
        <path d="M15 27C5 27 2 17 9 11l2 4c4-4 5-9 4-13 14 10 13 25 0 25Z" fill="#ffc18e"/>
        <path d="M15 26c-4 0-5-5 0-10 5 5 4 10 0 10Z" fill="#fff2bd" stroke="none"/>
    </>,
    score: <>
        <rect x="5" y="5" width="20" height="22" rx="4" fill="#e6e1ff"/>
        <rect x="10" y="3" width="10" height="5" rx="2" fill="white"/>
        <path d="m10 17 3.4 3.4L20 14" strokeWidth="2.3"/>
    </>
} satisfies Record<HealthInput['kind'] | 'protein' | 'beverages' | 'activeDays' | 'stopwatch' | 'cardio' | 'average' | 'peak' |
    'volleyball' | 'basketball' | 'rest' | 'fat' | 'fatRate' | 'tape' | 'minerals' | 'metabolic' | 'score', React.ReactNode>;

export default function HealthSymbol({name}: {name: keyof typeof shapes}) {
    return <svg className="hj-symbol" viewBox="0 0 30 30" aria-hidden="true" focusable="false"
        stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" fill="none">
        {shapes[name]}
    </svg>;
}
