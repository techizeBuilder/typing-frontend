// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import PracticeWords from '../pages/student/PracticeWords';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React; // the test transform compiles JSX in imported pages to React.createElement
let host; let root;

const type = (value) => {
  const input = host.querySelector('input[aria-label="Type the word above"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  act(() => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
  return input;
};
const attempt = () => host.textContent.match(/Attempt (\d) \/ 3/)?.[1];
const bigWord = () => host.querySelector('p.font-display')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(
    <MemoryRouter initialEntries={[{ pathname: '/practice-words', state: { words: ['drip', 'Hello,'] } }]}>
      <PracticeWords />
    </MemoryRouter>,
  ));
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

describe('Practise Your Mistake Words', () => {
  it('has no Check button', () => {
    expect([...host.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Check')).toBe(false);
  });

  it('checks automatically once the word length is typed, then moves on', () => {
    type('dri');
    expect(host.textContent).not.toMatch(/Correct!/);
    const input = type('drip');
    expect(host.textContent).toMatch(/Correct!/);
    act(() => vi.advanceTimersByTime(400));
    expect(input.value).toBe('');
    expect(attempt()).toBe('1');
    type('drip'); act(() => vi.advanceTimersByTime(400));
    type('drip'); act(() => vi.advanceTimersByTime(400));
    expect(bigWord()).toBe('Hello,'); // 3 correct → next word
  });

  it('a wrong word is shown, the box clears for another try (no attempt counted)', () => {
    const input = type('drap');
    expect(host.textContent).toMatch(/Not quite/);
    type('drapx'); // ignored while feedback shows
    act(() => vi.advanceTimersByTime(1000));
    expect(input.value).toBe('');
    expect(attempt()).toBe('0');
    expect(host.textContent).toMatch(/Not quite/); // hint stays until they type again
    type('d');
    expect(host.textContent).not.toMatch(/Not quite/);
  });

  it('needs exact punctuation: "Hello" alone does not auto-check for "Hello,"', () => {
    act(() => host.querySelectorAll('ul button')[1].click());
    type('Hello');
    expect(host.textContent).not.toMatch(/Correct!|Not quite/);
    type('Hello,');
    expect(host.textContent).toMatch(/Correct!/);
  });
});
