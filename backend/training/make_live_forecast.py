"""Precompute a live-style BDI forecast snapshot for the front end.

Run from the repository root with the TimesFM environment:

    .\\.venv-tfm\\Scripts\\python.exe backend/training/make_live_forecast.py

Reads data/real/raw/bdi_daily_2006_2026.csv (git-ignored; see
data/real/README_DATA.md) and the chosen LSTM settings stored in
data/model/bdi_eval_results.json, then writes
frontend/public/live_forecast_bdi.json with

* the last 60 real BDI points (a short display window, not the series),
* a 60-step zero-shot TimesFM median with P10 and P90 (raw band, not calibrated),
* the LSTM forecast at 7, 14, 30 and 60 steps (the LSTM only has those four
  outputs, so it is not a full path),
* the as-of date (last BDI row).

The LSTM is trained exactly like the evaluated one (same split, train-only
scaler, same loss, shrinkage and seeds) and applied to the latest 30 rows.
Steps are business-day rows; future dates are plain weekdays and do not model holidays.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate_bdi as bdi  # noqa: E402
import evaluate_course as ec  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

OUT = v2.PROJECT_ROOT / "frontend" / "public" / "live_forecast_bdi.json"
HISTORY = 60  # display window only; the full series is not redistributed
STEPS = 60


def timesfm_path(rate: np.ndarray):
    import timesfm  # only available in .venv-tfm

    model = timesfm.TimesFM_2p5_200M_torch.from_pretrained(ec.TIMESFM_REPO, torch_compile=False)
    model.compile(timesfm.ForecastConfig(
        max_context=ec.TIMESFM_CONTEXT, max_horizon=ec.TIMESFM_MAX_HORIZON, normalize_inputs=True,
        use_continuous_quantile_head=True, force_flip_invariance=True, infer_is_positive=True,
        fix_quantile_crossing=True, per_core_batch_size=1))
    point, quant = model.forecast(horizon=STEPS, inputs=[rate[-ec.TIMESFM_CONTEXT:].astype(np.float32)])
    return point[0], quant[0, :, ec.Q10_INDEX], quant[0, :, ec.Q90_INDEX]


def main() -> None:
    raw = bdi.load()
    rate = raw["bdi_points"].to_numpy(dtype=np.float64)
    dates = raw["date"].to_numpy()
    n = len(rate)
    ref = json.loads(bdi.OUT_PATH.read_text(encoding="utf-8"))
    chosen = ref["lstm_wf"]["chosen"]

    feat = bdi.features(rate)
    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    ranges = {"train": (0, train_end), "val": (train_end + v2.PURGE_ROWS, val_end)}
    mean, scale = bdi.scaler(feat, *ranges["train"])
    train_w = bdi.make_windows(feat, rate, dates, *ranges["train"], mean, scale)
    val_w = bdi.make_windows(feat, rate, dates, *ranges["val"], mean, scale)
    models = [bdi.fit(train_w, val_w, chosen["loss"], s) for s in bdi.SEEDS]
    x = ((feat[n - v2.LOOKBACK:n] - mean) / scale).astype(np.float32)[None]
    log_ret = bdi.ensemble_log(models, x)[0] * chosen["shrinkage"]
    lstm_vals = rate[-1] * np.exp(log_ret)

    median, p10, p90 = timesfm_path(rate)
    last = pd.Timestamp(dates[-1])
    future = pd.bdate_range(last + pd.Timedelta(days=1), periods=STEPS)
    out = {
        "dataset": "bdi", "target_label": "Baltic Dry Index", "unit": "points",
        "as_of": str(last.date()), "generated_by": "backend/training/make_live_forecast.py",
        "note": "Precomputed snapshot. Steps are business-day rows; future dates are plain weekdays. The band is TimesFM's raw P10 to P90.",
        "history_note": "History is a short display window (the last 60 rows), not the full series.",
        "history": [{"date": str(pd.Timestamp(d).date()), "value": float(v)} for d, v in zip(dates[-HISTORY:], rate[-HISTORY:])],
        "timesfm": {
            "model": "TimesFM 2.5 (zero-shot)", "context_rows": ec.TIMESFM_CONTEXT,
            "dates": [str(d.date()) for d in future],
            "median": [float(v) for v in median], "p10": [float(v) for v in p10], "p90": [float(v) for v in p90],
        },
        "lstm": {
            "model": "LSTM (walk-forward tuned)", "loss": chosen["loss"], "shrinkage": chosen["shrinkage"],
            "steps": list(v2.HORIZONS), "dates": [str(future[h - 1].date()) for h in v2.HORIZONS],
            "values": [float(v) for v in lstm_vals],
        },
    }
    OUT.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"as of {out['as_of']}: last {rate[-1]:.0f}; TimesFM +60 median {median[-1]:.0f} "
          f"[{p10[-1]:.0f}, {p90[-1]:.0f}]; LSTM at {v2.HORIZONS}: {np.round(lstm_vals).tolist()}")
    print(f"Saved: {OUT}")


if __name__ == "__main__":
    main()
