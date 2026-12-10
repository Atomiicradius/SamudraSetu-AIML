// One look for every chart: fonts, grid lines at low opacity, and a tooltip
// with the panel background and a lime border.
export const AXIS = '#8A97AD';
export const INK = '#E6EDF7';
export const PANEL = '#0E1626';
export const LIME = '#C6F432';
export const GRID_LINE = 'rgba(255,255,255,0.08)';
export const FONT = 'Inter, system-ui, sans-serif';

export const tooltipStyle = {
  backgroundColor: PANEL,
  borderColor: LIME,
  borderWidth: 1,
  padding: [8, 12],
  textStyle: { color: INK, fontFamily: FONT, fontSize: 12 },
  extraCssText: 'box-shadow:0 8px 30px rgba(0,0,0,.45);border-radius:10px;',
};

export const axisLine = { lineStyle: { color: GRID_LINE } };
export const splitLine = { lineStyle: { color: GRID_LINE } };

// Merge the shared base into a chart option.
export const themed = (option) => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: FONT, color: AXIS },
  ...option,
});
