"""Real-market benchmark: persistence vs Holt vs LSTM v2 vs TimesFM on BDRY.

Run from the repository root. TimesFM needs its own environment:

    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_real.py
    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_real.py --skip-timesfm

Dataset: data/real/processed/real_market_daily.csv. Target is bdry_etf_usd, the
Breakwave Dry Bulk Shipping ETF in USD/share. It is a stand-in for dry-bulk
freight, NOT a route quote in USD/MT. Inputs: target + USD/INR + Brent + monthly
coal (already shifted +1 month and forward-filled in the CSV).

Protocol (same as train_lstm_v2.py / evaluate_course.py):
* forward-fill only (no backfill); leading NaN rows dropped
* chronological 70/10/20 split BEFORE scaling, 60-row purge gap between segments,
  windows built inside each segment
* scaler statistics from TRAIN rows only
* LSTM v2 predicts log(rate[t+h] / rate[t]); early stopping on VAL loss
  (patience 8); the test split is read once, at the end
* Holt: damped trend on the trailing 365 rows ending at t. TimesFM: zero-shot,
  trailing 512 rows, median point, 0.1/0.9 quantile band
* "days" are trading-day rows; horizons are 7/14/30/60 rows ahead

Writes data/model/real_eval_results.json and a copy at
frontend/public/real_eval_results.json (same shape as course_eval_results.json
plus dataset metadata). Does not touch any existing artifact.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate_course as ec  # noqa: E402  (Holt + TimesFM helpers)
import train_lstm_v2 as v2  # noqa: E402  (model, windows, metrics, constants)

PROJECT_ROOT = v2.PROJECT_ROOT
DATA_PATH = PROJECT_ROOT / "data" / "real" / "processed" / "real_market_daily.csv"
OUT_PATH = PROJECT_ROOT / "data" / "model" / "real_eval_results.json"
PUBLIC_PATH = PROJECT_ROOT / "frontend" / "public" / "real_eval_results.json"
BUNDLE_BENCH = Path(r"d:/Downloads/extracted_datasets/extracted_datasets/benchmarks/real_market_benchmark.csv")
TARGET = "bdry_etf_usd"


def prepare() -> dict:
    raw = pd.read_csv(DATA_PATH, parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    columns = [c for c in raw.columns if c != "date"]
    filled = raw.copy()
    filled[columns] = filled[columns].ffill()  # causal fill only
    filled = filled.dropna().reset_index(drop=True)
    n = len(filled)

    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    ranges = {
        "train": (0, train_end),
        "val": (train_end + v2.PURGE_ROWS, val_end),
        "test": (val_end + v2.PURGE_ROWS, n),
    }
    values = filled[columns].to_numpy(dtype=np.float64)
    rate = filled[TARGET].to_numpy(dtype=np.float64)
    dates = filled["date"].to_numpy()

    a, b = ranges["train"]
    mean = values[a:b].mean(axis=0)
    scale = values[a:b].std(axis=0)
    scale[scale == 0] = 1.0

    splits = {}
    for name, (lo, hi) in ranges.items():
        w = v2._windows(values, rate, dates, lo, hi)
        w["X"] = ((w["X_raw"] - mean) / scale).astype(np.float32)
        splits[name] = w
    return {"columns": columns, "frame": filled, "rate": rate, "ranges": ranges,
            "splits": splits, "mean": mean, "scale": scale, "n_rows": n}


def train_lstm(data: dict) -> tuple[nn.Module, int, float]:
    torch.manual_seed(v2.SEED)
    np.random.seed(v2.SEED)
    sp = data["splits"]

    def loader(name: str, shuffle: bool) -> DataLoader:
        ds = TensorDataset(torch.from_numpy(sp[name]["X"]), torch.from_numpy(sp[name]["y_log"]))
        return DataLoader(ds, batch_size=v2.BATCH_SIZE, shuffle=shuffle)

    train_loader, val_loader = loader("train", True), loader("val", False)
    model = v2.FreightLSTM(input_dim=len(data["columns"]))
    criterion = nn.SmoothL1Loss()
    optimizer = torch.optim.Adam(model.parameters(), lr=v2.LEARNING_RATE)
    best_val, best_epoch, best_state, stale = float("inf"), 0, None, 0
    for epoch in range(1, v2.MAX_EPOCHS + 1):
        model.train()
        for bx, by in train_loader:
            optimizer.zero_grad()
            criterion(model(bx), by).backward()
            optimizer.step()
        val_loss = v2._loss_over(model, val_loader, criterion)
        if val_loss < best_val - 1e-9:
            best_val, best_epoch, stale = val_loss, epoch, 0
            best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}
        else:
            stale += 1
            if stale >= v2.PATIENCE:
                break
    model.load_state_dict(best_state)
    model.eval()
    return model, best_epoch, best_val


def _row(h: int, name: str, m: dict) -> str:
    def f(key, spec):
        return "n/a" if m.get(key) is None else format(m[key], spec)
    return (f"| {h}d | {name} | {m['mae']:.3f} | {m['rmse']:.3f} | {m['mape_pct']:.2f} | "
            f"{f('directional_accuracy_pct', '.1f')} | {f('p10_p90_coverage_pct', '.1f')} |")


def compare_with_bundle(results: dict) -> None:
    if not BUNDLE_BENCH.exists():
        return
    bundle = pd.read_csv(BUNDLE_BENCH)
    names = {"persistence": "Persistence (Naive)", "holt": "Holt Exponential Smoothing",
             "lstm_v2": "LSTM v2 (Leakage-Safe)", "timesfm": "TimesFM 2.5 (Zero-Shot)"}
    print("\nMAE: recomputed vs bundle's reported (bundle unverified; it used an 80/20 split, 379 windows)")
    print("| Horizon | Model | Recomputed | Bundle |")
    print("|---|---|---|---|")
    for h in v2.HORIZONS:
        for key, label in names.items():
            mine = results["horizons"][f"{h}-Day"].get(key)
            row = bundle[(bundle["Model"] == label) & (bundle["Horizon"] == f"{h}-Day")]
            if mine is None or row.empty:
                continue
            print(f"| {h}d | {key} | {mine['mae']:.3f} | {float(row['MAE'].iloc[0]):.3f} |")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skip-timesfm", action="store_true", help="skip TimesFM entirely")
    args = parser.parse_args()

    data = prepare()
    sp, ranges, frame = data["splits"], data["ranges"], data["frame"]
    test = sp["test"]
    print(f"Rows after causal fill: {data['n_rows']} ({frame['date'].iloc[0].date()} -> {frame['date'].iloc[-1].date()})")
    for name, (a, b) in ranges.items():
        print(f"  {name:5s} rows [{a},{b}) windows={len(sp[name]['X'])} "
              f"origins {str(sp[name]['end_dates'][0])[:10]} -> {str(sp[name]['end_dates'][-1])[:10]}")

    model, best_epoch, best_val = train_lstm(data)
    print(f"LSTM v2 trained: best epoch {best_epoch}, best val loss {best_val:.6f}")
    with torch.no_grad():  # single read of the test split
        lstm_pred = test["rate_t"][:, None] * np.exp(model(torch.from_numpy(test["X"])).numpy().astype(np.float64))

    rate = data["rate"]
    origin_pos = pd.Index(frame["date"]).get_indexer(pd.to_datetime(test["end_dates"]))
    predictions = {
        "persistence": np.repeat(test["rate_t"][:, None], len(v2.HORIZONS), axis=1),
        "holt": ec.holt_predictions(rate, origin_pos),
        "lstm_v2": lstm_pred,
    }
    bands: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    tfm_note = None
    if not args.skip_timesfm:
        try:
            point, q10, q90 = ec.timesfm_predictions(rate, origin_pos)
            predictions["timesfm"] = point
            bands["timesfm"] = (q10, q90)
        except Exception as exc:  # keep the other results if TimesFM is unavailable
            tfm_note = f"TimesFM not run: {type(exc).__name__}: {exc}"
            print(tfm_note)

    results: dict = {
        "dataset": "real_market_bdry",
        "dataset_label": "Real market (BDRY ETF)",
        "target": TARGET,
        "target_label": "BDRY dry-bulk freight ETF (stand-in for freight, not a route quote)",
        "target_unit": "USD/share",
        "step_unit": "trading-day rows",
        "n_rows": data["n_rows"],
        "n_test_windows": int(len(test["X"])),
        "test_origins": {"first": str(test["end_dates"][0])[:10], "last": str(test["end_dates"][-1])[:10]},
        "split": {"train_frac": v2.TRAIN_FRAC, "val_frac": v2.VAL_FRAC, "purge_rows": v2.PURGE_ROWS,
                  "scaler_fit_on": "train rows only", "fill": "forward-fill only"},
        "lstm_v2": {"seed": v2.SEED, "best_epoch": best_epoch, "best_val_loss": best_val,
                    "input_columns": data["columns"]},
        "horizons": {},
    }
    if tfm_note:
        results["notes"] = [tfm_note]

    print(f"\n### Real market (BDRY, USD/share), {results['n_test_windows']} test windows\n")
    print("| Horizon | Model | MAE | RMSE | MAPE % | Dir. acc % | P10-P90 cov % |")
    print("|---|---|---|---|---|---|---|")
    for k, h in enumerate(v2.HORIZONS):
        actual = test["future_rate"][:, k]
        per_model = {}
        for name, pred in predictions.items():
            m = v2.compute_metrics(test["rate_t"], actual, pred[:, k])  # percent scale; None for persistence
            if name in bands:
                lo, hi = bands[name]
                m["p10_p90_coverage_pct"] = float(np.mean((actual >= lo[:, k]) & (actual <= hi[:, k])) * 100.0)
            per_model[name] = m
            print(_row(h, name, m))
        results["horizons"][f"{h}-Day"] = per_model

    print("\nVerdict vs persistence (needs lower MAE AND lower RMSE):")
    for h in v2.HORIZONS:
        per_model = results["horizons"][f"{h}-Day"]
        base = per_model["persistence"]
        for name in [n for n in per_model if n != "persistence"]:
            ok = per_model[name]["mae"] < base["mae"] and per_model[name]["rmse"] < base["rmse"]
            print(f"  {h:>2}d {name:<8}: {'beats' if ok else 'does NOT beat'} persistence "
                  f"(MAE {per_model[name]['mae']:.3f} vs {base['mae']:.3f})")

    compare_with_bundle(results)
    text = json.dumps(results, indent=2)
    OUT_PATH.write_text(text, encoding="utf-8")
    PUBLIC_PATH.write_text(text, encoding="utf-8")
    print(f"\nSaved: {OUT_PATH}\n       {PUBLIC_PATH}")


if __name__ == "__main__":
    main()
