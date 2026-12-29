import React from 'react';
import { durationParts, valueText } from '../utils/healthReports';
import HealthSymbol from './HealthSymbol';
import './HealthSummaryMetrics.css';

export function SummaryValue({ value, unit }: { value?: number; unit: string }) {
    if (value == null) return <span className="hj-unlogged">미기록</span>;
    const parts = unit === '분' ? durationParts(value) : [{ value, unit }];
    return <>{parts.map(part => (
        <span key={part.unit}>{valueText(part.value)}<small>{part.unit}</small></span>
    ))}</>;
}

type Metric = {
    key: React.ComponentProps<typeof HealthSymbol>['name'];
    label: string;
    value?: number;
    unit: string;
    note?: React.ReactNode;
};

export default function HealthSummaryMetrics({ metrics }: { metrics: Metric[] }) {
    return <dl className="hj-metrics">
        {metrics.map(({ key, label, value, unit, note }) => <div key={key}>
            <dt><HealthSymbol name={key}/>{label}</dt>
            <dd><SummaryValue value={value} unit={unit}/></dd>
            {note && <dd className="hj-metric-note">{note}</dd>}
        </div>)}
    </dl>;
}
