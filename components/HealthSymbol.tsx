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
    alcohol: <>
        <path d="M8 4h14v7a7 7 0 0 1-14 0Zm7 14v8m-5 0h10"/>
        <path fill="#decce9" d="M8 10h14v1a7 7 0 0 1-14 0Z"/>
    </>,
    body: <>
        <rect x="4" y="4" width="22" height="22" rx="6" fill="#c9edda"/>
        <path d="M9 10q6-4 12 0l-3 5h-6Z" fill="white"/>
        <path d="m15 15 2-4"/>
    </>
} satisfies Record<HealthInput['kind'] | 'protein' | 'beverages', React.ReactNode>;

export default function HealthSymbol({name}: {name: keyof typeof shapes}) {
    return <svg className="hj-symbol" viewBox="0 0 30 30" aria-hidden="true" focusable="false"
        stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" fill="none">
        {shapes[name]}
    </svg>;
}
