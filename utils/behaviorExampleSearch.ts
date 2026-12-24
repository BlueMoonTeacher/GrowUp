import type { BehaviorObservationType } from '../types';
import {
  BEHAVIOR_RECORD_EXAMPLES,
  getBehaviorExampleTraitGroups,
  type BehaviorArea,
  type BehaviorRecordExample,
} from '../constants/behaviorRecordHelper.ts';

export interface BehaviorExampleFilters {
  area?: BehaviorArea;
  category?: string;
  scene?: string;
  traitGroup?: string;
  type?: BehaviorObservationType | 'all';
  query?: string;
}

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, '');

// Index the observation and its traits once. Alternative situations share the same observation.
const indexedExamples = BEHAVIOR_RECORD_EXAMPLES.map(example => {
  const traitGroups = getBehaviorExampleTraitGroups(example);
  const searchable = [
    example.title, example.area, example.category, example.scene, example.content, example.followUp,
    ...example.traits, ...traitGroups,
  ].map(normalize).join(' ');
  const contexts = [example.context, ...(example.otherContexts ?? [])];
  return { example, traitGroups, searchable, contexts };
});

export function findBehaviorExamples({
  area, category, scene, traitGroup, type, query = '',
}: BehaviorExampleFilters) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results: { example: BehaviorRecordExample; traitGroups: string[] }[] = [];

  for (const { example, traitGroups, searchable, contexts } of indexedExamples) {
    if (area && example.area !== area) continue;
    if (category && example.category !== category) continue;
    if (scene && example.scene !== scene) continue;
    if (traitGroup && !traitGroups.includes(traitGroup)) continue;
    if (type && type !== 'all' && example.observationType !== type) continue;

    // A match must be visible in a single context, including when applying it to the form.
    const remaining = terms.filter(term => !searchable.includes(term));
    const context = contexts.find(text => remaining.every(term => normalize(text).includes(term)));
    if (context) {
      results.push({
        example: context === example.context ? example : { ...example, context },
        traitGroups,
      });
    }
  }
  return results;
}
