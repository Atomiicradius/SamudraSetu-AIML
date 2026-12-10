import { forwardRef } from 'react';

// Train / validation / test strip with the scaler's "fit" bracket. The page sets
// --fit (0 to 1) as the reader scrolls: at 0 the bracket covers the training
// block only (what it should do), at 1 it has stretched over the test block.
const SplitTimeline = forwardRef(function SplitTimeline({ protocol }, ref) {
  const train = (protocol.trainFrac ?? 0.7) * 100;
  const val = (protocol.valFrac ?? 0.1) * 100;
  const test = 100 - train - val;
  return (
    <div className="sb-timeline" ref={ref} style={{ '--train': train, '--fit': 1 }} aria-label={`Chronological split: ${train.toFixed(0)}% train, ${val.toFixed(0)}% validation, ${test.toFixed(0)}% test`} role="img">
      <div className="sb-tl-bar">
        <span className="sb-tl-seg is-train" style={{ flex: train }}>train</span>
        <span className="sb-tl-seg is-val" style={{ flex: val }}>val</span>
        <span className="sb-tl-seg is-test" style={{ flex: test }}>test</span>
      </div>
      <div className="sb-tl-fit"><span className="sb-tl-fit-line" /></div>
      <div className="sb-tl-label">
        <span className="sb-tl-ok">scaler fit on training rows only</span>
        <span className="sb-tl-leak">scaler fit on the whole series, test block included</span>
      </div>
    </div>
  );
});

export default SplitTimeline;
