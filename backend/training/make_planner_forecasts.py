"""Precompute per-index forecasts for the planner page.

Run from the repository root with the TimesFM environment:

    .\\.venv-tfm\\Scripts\\python.exe backend/training/make_planner_forecasts.py

Writes frontend/public/planner_forecasts.json. For each real index available as
a CSV in data/real/raw/ (git-ignored, same loading rules as the evaluation
scripts) it stores, as of the last date: the last value, a 60-row display
window, and for persistence, Holt, LSTM and TimesFM the point forecast at 7, 14,
30 and 60 steps (TimesFM also P10 and P90, plus its full 60-step path).

* BDI and BCI are always required. Their LSTMs are trained exactly like the
  evaluated ones (same split, train-only scaler, chosen loss and shrinkage, same
  seeds) and applied to the latest rows.
* Panamax (BPI), Supramax (BSI) and Handysize (BHSI) are used only if a CSV named
  bpi_*.csv, bsi_*.csv or bhsi_*.csv with columns date,<name>_points exists (these
  files are git-ignored). BPI and BHSI have an evaluation (evaluate_index.py), so
  their LSTM uses the BCI recipe with the loss and shrinkage chosen there. An index
  without an evaluation file gets persistence, Holt and TimesFM only (LSTM null).
Steps are business-day rows; future dates are plain weekdays (no holidays).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate_bci as bci  # noqa: E402
import evaluate_bdi as bdi  # noqa: E402
import evaluate_course as ec  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

ROOT = v2.PROJECT_ROOT
RAW = ROOT / "data" / "real" / "raw"
OUT = ROOT / "frontend" / "public" / "planner_forecasts.json"
HISTORY = 60  # display window only; the full series is not redistributed
STEPS = 60
H = list(v2.HORIZONS)

OPTIONAL = {
    "bpi": "Baltic Panamax Index",
    "bsi": "Baltic Supramax Index",
    "bhsi": "Baltic Handysize Index",
}


def load_optional(code: str):
    files = sorted(RAW.glob(f"{code}_*.csv"))
    if not files:
        return None
    df = pd.read_csv(files[0], parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    col = f"{code}_points"
    df[col] = df[col].ffill()  # causal fill only
    return df.dropna().reset_index(drop=True), col


def timesfm_path(rate: np.ndarray, positive: bool):
    import timesfm  # only available in .venv-tfm

    model = timesfm.TimesFM_2p5_200M_torch.from_pretrained(ec.TIMESFM_REPO, torch_compile=False)
    model.compile(timesfm.ForecastConfig(
        max_context=ec.TIMESFM_CONTEXT, max_horizon=ec.TIMESFM_MAX_HORIZON, normalize_inputs=True,
        use_continuous_quantile_head=True, force_flip_invariance=True, infer_is_positive=positive,
        fix_quantile_crossing=True, per_core_batch_size=1))
    point, quant = model.forecast(horizon=STEPS, inputs=[rate[-ec.TIMESFM_CONTEXT:].astype(np.float32)])
    return point[0], quant[0, :, ec.Q10_INDEX], quant[0, :, ec.Q90_INDEX]


def lstm_bdi(rate, dates) -> np.ndarray:
    chosen = json.loads(bdi.OUT_PATH.read_text(encoding="utf-8"))["lstm_wf"]["chosen"]
    n = len(rate)
    feat = bdi.features(rate)
    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    mean, scale = bdi.scaler(feat, 0, train_end)
    train_w = bdi.make_windows(feat, rate, dates, 0, train_end, mean, scale)
    val_w = bdi.make_windows(feat, rate, dates, train_end + v2.PURGE_ROWS, val_end, mean, scale)
    models = [bdi.fit(train_w, val_w, chosen["loss"], s) for s in bdi.SEEDS]
    x = ((feat[n - v2.LOOKBACK:n] - mean) / scale).astype(np.float32)[None]
    return rate[-1] * np.exp(bdi.ensemble_log(models, x)[0] * chosen["shrinkage"])


def lstm_bci(rate, dates, results_path=None) -> np.ndarray:
    """BCI recipe (also used for BPI and BHSI, whose evaluation uses the same code)."""
    chosen = json.loads((results_path or bci.OUT_PATH).read_text(encoding="utf-8"))["lstm_wf"]["chosen"]
    n = len(rate)
    feat = bci.features(rate)
    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    tr, es = (0, train_end), (train_end + v2.PURGE_ROWS, val_end)
    ev = (val_end + v2.PURGE_ROWS, n)
    train_w, val_w, _test, ysd = bci.segment_windows(feat, rate, dates, tr, es, ev)
    fsd = bci.feature_scale(feat, *tr)
    models = [bci.fit(train_w, val_w, chosen["loss"], s, ysd) for s in bci.SEEDS]
    x = (feat[n - v2.LOOKBACK:n] / fsd).astype(np.float32)[None]
    return rate[-1] + chosen["shrinkage"] * bci.ensemble_pts(models, x, ysd)[0]


def build(code: str, label: str, rate: np.ndarray, dates: np.ndarray, lstm: np.ndarray | None, positive: bool) -> dict:
    last_date = pd.Timestamp(dates[-1])
    future = pd.bdate_range(last_date + pd.Timedelta(days=1), periods=STEPS)
    holt = ec.holt_predictions(rate, np.array([len(rate) - 1]))[0]
    median, p10, p90 = timesfm_path(rate, positive)
    at = lambda arr: {str(h): float(arr[i]) for i, h in enumerate(H)}  # noqa: E731
    return {
        "code": code, "label": label, "unit": "points", "as_of": str(last_date.date()), "last": float(rate[-1]),
        "history_note": "History is a short display window (the last 60 rows), not the full series.",
        "history": [{"date": str(pd.Timestamp(d).date()), "value": float(v)} for d, v in zip(dates[-HISTORY:], rate[-HISTORY:])],
        "future_dates": [str(d.date()) for d in future],
        "forecasts": {
            "persistence": at(np.repeat(rate[-1], len(H))),
            "holt": at(holt),
            "lstm": at(lstm) if lstm is not None else None,
            "timesfm": {str(h): {"median": float(median[h - 1]), "p10": float(p10[h - 1]), "p90": float(p90[h - 1])} for h in H},
        },
        "timesfm_path": {"median": [float(v) for v in median], "p10": [float(v) for v in p10], "p90": [float(v) for v in p90]},
        "tested": lstm is not None,
    }


def main() -> None:
    out = {
        "generated_by": "backend/training/make_planner_forecasts.py",
        "note": "Precomputed snapshot of forecasts for the vessel-class indices. Steps are business-day rows; future dates are plain weekdays.",
        "indices": {},
    }
    raw = bdi.load()
    rate, dates = raw["bdi_points"].to_numpy(dtype=np.float64), raw["date"].to_numpy()
    out["indices"]["bdi"] = build("bdi", "Baltic Dry Index", rate, dates, lstm_bdi(rate, dates), True)
    raw = bci.load()
    rate, dates = raw["bci_points"].to_numpy(dtype=np.float64), raw["date"].to_numpy()
    out["indices"]["bci"] = build("bci", "Baltic Capesize Index", rate, dates, lstm_bci(rate, dates), False)
    for code, label in OPTIONAL.items():
        loaded = load_optional(code)
        if loaded is None:
            print(f"{code}: no CSV in {RAW}, skipped")
            continue
        df, col = loaded
        rate, dates = df[col].to_numpy(dtype=np.float64), df["date"].to_numpy()
        results_path = ROOT / "data" / "model" / f"{code}_eval_results.json"
        lstm = lstm_bci(rate, dates, results_path) if results_path.exists() else None  # None: not evaluated
        out["indices"][code] = build(code, label, rate, dates, lstm, False)
    OUT.write_text(json.dumps(out, indent=1), encoding="utf-8")
    for code, d in out["indices"].items():
        print(f"{code} as of {d['as_of']}: last {d['last']:.0f}, TimesFM {d['forecasts']['timesfm']['7']['median']:.0f} @7, "
              f"LSTM {d['forecasts']['lstm'] and round(d['forecasts']['lstm']['7'])} @7")
    print(f"Saved: {OUT}")


if __name__ == "__main__":
    main()
