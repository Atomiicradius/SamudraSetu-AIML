import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import HoloCard, { HoloGrid } from './HoloCard.jsx';

afterEach(cleanup);

describe('HoloCard', () => {
  it('renders every variant with its text', () => {
    const { container } = render(
      <HoloGrid cols={2}>
        <HoloCard title="T" lead="Lead.">Body text</HoloCard>
        <HoloCard variant="stat" value="3.9×" label="worse" />
        <HoloCard variant="warning" title="W">Careful</HoloCard>
        <HoloCard variant="note" title="N">Aside</HoloCard>
      </HoloGrid>,
    );
    expect(container.querySelectorAll('.holo')).toHaveLength(4);
    expect(container.querySelector('.is-stat .holo-value').textContent).toBe('3.9×');
    expect(container.querySelector('.is-warning')).toBeTruthy();
    expect(container.textContent).toContain('Lead. Body text');
  });
});
