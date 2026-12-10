// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseStates } from '../features/exams/examStates';

describe('exam states', () => {
  it('falls back to the built-in list', () => {
    for (const raw of ['', undefined, 'not json', '{}']) {
      const { states, custom } = parseStates(raw);
      expect(custom).toBe(false);
      expect(states.map((s) => s.name)).toEqual(['Delhi', 'UP', 'MP', 'Rajasthan', 'Haryana', 'Bihar', 'Other State']);
    }
  });
  it('uses the saved list in its order', () => {
    const { states, custom } = parseStates(JSON.stringify([{ name: 'Punjab', logo_url: '/uploads/settings/a.png' }, { name: 'Delhi', icon: 'Delhi' }, null]));
    expect(custom).toBe(true);
    expect(states).toEqual([{ name: 'Punjab', icon: '', logo_url: '/uploads/settings/a.png' }, { name: 'Delhi', icon: 'Delhi', logo_url: '' }]);
  });
});
