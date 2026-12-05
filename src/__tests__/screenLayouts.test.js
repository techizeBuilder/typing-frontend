// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findLayout, isLayoutScreen, layoutIdOf, mergeLayout, parseLayouts, screenTypeFor, serializeLayouts, withLegacyFields } from '../features/screenLayout/screenLayout';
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

describe('per-component placement', () => {
  it('old layouts keep their look: timer, all buttons and candidate follow the old positions', () => {
    const l = mergeLayout({ timerPosition: 'Left Bottom', buttonPosition: 'Right Top', candidatePosition: 'Top' });
    expect(l.placement.timer).toBe('Left Bottom');
    for (const k of ['fontSize', 'hideText', 'fullScreen', 'pause', 'submit']) expect(l.placement[k]).toBe('Right Top');
    expect(l.placement.candidate).toBe('Above Passage');
    expect(l.placement.logo).toBe('Header Left');
    expect(l.widths).toEqual({ passage: 100, typing: 100, candidate: 220 });
    expect(l.workArrangement).toBe('Stacked');
  });

  it('each component keeps its own slot; bad values fall back', () => {
    const l = mergeLayout({ placement: { submit: 'Header Right', pause: 'Left Bottom', candidate: 'Header Center', timer: 'Left of Passage' }, order: ['submit', 'nope', 'logo'] });
    expect(l.placement.submit).toBe('Header Right');
    expect(l.placement.pause).toBe('Left Bottom');
    expect(l.placement.candidate).toBe('Header Center');
    expect(l.placement.timer).toBe('Right Top'); // side column is for candidate details only
    expect(l.order.slice(0, 2)).toEqual(['submit', 'logo']);
    expect(l.order).toHaveLength(12);
  });

  it('box sizes are kept within limits', () => {
    const l = mergeLayout({ heightUnit: 'pt', heights: { passage: 500, typing: 700 }, widths: { passage: 55, typing: 5 } });
    expect(l.heights.passage).toBe(500);
    expect(l.heights.typing).toBe(120);
    expect(l.widths.passage).toBe(55);
    expect(l.widths.typing).toBe(100);
  });

  it('saving also writes the older single-position fields', () => {
    const l = mergeLayout({ placement: { timer: 'Header Right', candidate: 'Left of Passage', fontSize: 'Header Left', pause: 'Center Top' } });
    const legacy = withLegacyFields(l);
    expect(legacy.timerPosition).toBe('Right Top'); // header slot: older apps keep the previous value
    expect(legacy.candidatePosition).toBe('Left');
    expect(legacy.buttonPosition).toBe('Center Bottom'); // first button that is in a bar (hideText)
    const saved = JSON.parse(serializeLayouts([{ id: 'x', name: 'X', description: '', active: true, layout: l }]));
    expect(saved[0].layout.candidatePosition).toBe('Left');
    expect(saved[0].layout.placement.timer).toBe('Header Right');
  });
});
