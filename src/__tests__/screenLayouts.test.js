// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findLayout, isLayoutScreen, layoutIdOf, mergeLayout, parseLayouts, screenTypeFor } from '../features/screenLayout/screenLayout';
import { screenLabel, screenOptions } from '../features/exams/adminExamData';

describe('several screen layouts', () => {
  it('uses the old single layout as "Default Layout" until a list is saved', () => {
    const list = parseLayouts('', JSON.stringify({ timerPosition: 'Left Top' }));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'default', name: 'Default Layout', active: true });
    expect(list[0].layout.timerPosition).toBe('Left Top');
    expect(list[0].layout.candidatePosition).toBe('Right');
  });

  it('maps screen_type to a layout id and back', () => {
    expect(isLayoutScreen('Screen 7')).toBe(true);
    expect(isLayoutScreen('Screen 7:abc')).toBe(true);
    expect(isLayoutScreen('Screen 1')).toBe(false);
    expect(layoutIdOf('Screen 7')).toBe('default');
    expect(layoutIdOf('Screen 7:abc')).toBe('abc');
    expect(layoutIdOf('Screen 3')).toBe(null);
    expect(screenTypeFor('default')).toBe('Screen 7');
    expect(screenTypeFor('abc')).toBe('Screen 7:abc');
  });

  it('falls back to the default layout for an unknown id', () => {
    const list = parseLayouts(JSON.stringify([
      { id: 'default', name: 'Default Layout', layout: {} },
      { id: 'dark', name: 'Dark', active: false, layout: { colors: { bodyBg: '#000000' } } },
    ]));
    expect(findLayout(list, 'dark').layout.colors.bodyBg).toBe('#000000');
    expect(findLayout(list, 'gone').id).toBe('default');
    expect(mergeLayout({ candidatePosition: 'Nowhere' }).candidatePosition).toBe('Right');
  });

  it('lists active layouts in the exam dropdown (and the current one even if inactive)', () => {
    const list = parseLayouts(JSON.stringify([
      { id: 'default', name: 'Default Layout', layout: {} },
      { id: 'dark', name: 'Dark', active: false, layout: {} },
    ]));
    const values = (cur) => screenOptions(list, cur).map(([v]) => v);
    expect(values('Screen 1')).toEqual(['Screen 1', 'Screen 2', 'Screen 3', 'Screen 4', 'Screen 5', 'Screen 6', 'Screen 7']);
    expect(values('Screen 7:dark')).toContain('Screen 7:dark');
    expect(screenLabel('Screen 7:dark', list)).toBe('Dark (Custom Layout)');
    expect(screenLabel('Screen 7', list)).toBe('Default Layout (Custom Layout)');
    expect(screenLabel('Screen 5', list)).toBe('Screen 5 (TCS)');
  });
});
