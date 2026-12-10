import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CountUp, { formatNumber } from './CountUp.jsx';
import Reveal from './Reveal.jsx';
import { reducedMotionNow } from './motion.js';

describe('motion plumbing in static (reduced-motion) mode', () => {
  it('reads the reduced-motion preference', () => {
    expect(reducedMotionNow()).toBe(true);
  });

  it('CountUp shows the final value immediately', () => {
    render(<CountUp value={0.968} decimals={3} suffix="x" />);
    expect(screen.getByText('0.968x')).toBeTruthy();
  });

  it('formatNumber is safe for missing values', () => {
    expect(formatNumber(null, 2)).toBe('-');
    expect(formatNumber(1.005, 1)).toBe('1.0');
  });

  it('Reveal renders its children', () => {
    render(<Reveal><p>hello</p></Reveal>);
    expect(screen.getByText('hello')).toBeTruthy();
  });
});
