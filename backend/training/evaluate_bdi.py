"""Baltic Dry Index (BDI) benchmark: persistence, Holt, LSTM, TimesFM.

Run from the repository root (TimesFM needs its own environment):

    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_bdi.py

Input: data/real/raw/bdi_daily_2006_2026.csv (date, bdi_points). The file is
git-ignored (source terms); download it again after cloning, see
data/real/README_DATA.md. The target is the BDI only (univariate), in index
points. One row = one step (business days); rows are used as given.

Protocol: forward-fill only; chronological 70/10/20 split BEFORE scaling, 60-row
purge gaps, scaler fit on train rows only, test read once at the end. Horizons
7/14/30/60 rows.

LSTM: stationary inputs (1-step log-return, log(price / trailing 60-row mean)),
predicts log(bdi[t+h] / bdi[t]). Candidate variants = loss {MSE, L1} x one
shrinkage factor k in {0, 0.1, ..., 1} applied to predicted log-returns. The
variant is chosen by the mean (over 4 expanding-window walk-forward folds inside
the pre-test period) of the mean-over-horizons MAE ratio vs persistence. Each
fold trains a 3-seed ensemble, with its own train-only scaler and an early-stopping
block (last 10% of the fold's training rows, separated by purge gaps). Only the
chosen variant is trained on the real train split and scored on test, once.

TimesFM: zero-shot, trailing 512 rows. Split-conformal scale k per horizon fitted
on pre-test windows only (target at least PURGE_ROWS before the first test
origin), applied once to the test windows.

Significance: paired moving-block bootstrap (block 20, 2,000 resamples) of the
MAE ratio vs persistence, 95% percentile interval. "Better" = interval entirely
below 1.0.

Writes data/model/bdi_eval_results.json and frontend/public/bdi_eval_results.json.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

sys.path.insert(0, str(Path(__file__).resolve().parent))
import calibrate_timesfm as ct  # noqa: E402  (conformal helpers)
import evaluate_course as ec  # noqa: E402  (Holt + TimesFM)
import train_lstm_v2 as v2  # noqa: E402

ROOT = v2.PROJECT_ROOT
DATA_PATH = ROOT / "data" / "real" / "raw" / "bdi_daily_2006_2026.csv"
OUT_PATH = ROOT / "data" / "model" / "bdi_eval_results.json"
PUBLIC_PATH = ROOT / "frontend" / "public" / "bdi_eval_results.json"
H = v2.HORIZONS
MA_ROWS = 60
SEEDS = (42, 43, 44)
N_FOLDS = 4
LOSSES = {"mse": nn.MSELoss, "l1": nn.L1Loss}
SHRINK_GRID = [round(x, 1) for x in np.arange(0.0, 1.0001, 0.1)]
BLOCK, N_BOOT, BOOT_SEED = 20, 2000, 20260101


def load() -> pd.DataFrame:
    if not DATA_PATH.exists():
        raise SystemExit(f"Missing {DATA_PATH}. This file is not in the repository; download Baltic Dry Index "
                         "history (see data/real/README_DATA.md) and save it there.")
    raw = pd.read_csv(DATA_PATH, parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    raw["bdi_points"] = raw["bdi_points"].ffill()  # causal fill only
    raw = raw.dropna().reset_index(drop=True)
    assert (raw["bdi_points"] > 0).all()
    return raw


def features(x: np.ndarray) -> np.ndarray:
    s = pd.Series(x)
    return np.column_stack([np.log(s).diff(), np.log(s / s.rolling(MA_ROWS).mean())])  # NaN for first 59 rows


def make_windows(feat, rate, dates, lo, hi, mean, scale):
    lo = max(lo, MA_ROWS)  # features undefined before MA_ROWS
    w = v2._windows(feat, rate, dates, lo, hi)
    w["X"] = ((w["X_raw"] - mean) / scale).astype(np.float32)
    return w


def scaler(feat: np.ndarray, lo: int, hi: int):
    lo = max(lo, MA_ROWS)
    mean, scale = feat[lo:hi].mean(axis=0), feat[lo:hi].std(axis=0)
    scale[scale == 0] = 1.0
    return mean, scale


def fit(train_w: dict, es_w: dict, loss: str, seed: int) -> nn.Module:
    torch.manual_seed(seed)
    np.random.seed(seed)
    tl = DataLoader(TensorDataset(torch.from_numpy(train_w["X"]), torch.from_numpy(train_w["y_log"])),
                    batch_size=v2.BATCH_SIZE, shuffle=True)
    vl = DataLoader(TensorDataset(torch.from_numpy(es_w["X"]), torch.from_numpy(es_w["y_log"])),
                    batch_size=v2.BATCH_SIZE)
    model = v2.FreightLSTM(input_dim=train_w["X"].shape[-1])
    crit = LOSSES[loss]()
    opt = torch.optim.Adam(model.parameters(), lr=v2.LEARNING_RATE)
    best, state, stale = float("inf"), None, 0
    for _ in range(v2.MAX_EPOCHS):
        model.train()
        for bx, by in tl:
            opt.zero_grad()
            crit(model(bx), by).backward()
            opt.step()
        val = v2._loss_over(model, vl, crit)  # early stopping on held-out block, never on test
        if val < best - 1e-9:
            best, stale, state = val, 0, {k: v.detach().clone() for k, v in model.state_dict().items()}
        else:
            stale += 1
            if stale >= v2.PATIENCE:
                break
    model.load_state_dict(state)
    return model.eval()


def ensemble_log(models, x):
    with torch.no_grad():
        return np.mean([m(torch.from_numpy(x)).numpy().astype(np.float64) for m in models], axis=0)


def mae_vec(w: dict, pred_log: np.ndarray, k: float) -> np.ndarray:
    pred = w["rate_t"][:, None] * np.exp(pred_log * k)
    return np.mean(np.abs(pred - w["future_rate"]), axis=0)


def walk_forward(feat, rate, dates, pre_test_end: int) -> dict:
    """Expanding-window folds inside rows [0, pre_test_end)."""
    block = int(0.15 * pre_test_end)
    starts = [int(0.40 * pre_test_end) + j * block for j in range(N_FOLDS)]
    scores = {(loss, k): [] for loss in LOSSES for k in SHRINK_GRID}
    folds = []
    for j, e in enumerate(starts):
        m = int(0.10 * e)
        es = (e - v2.PURGE_ROWS - m, e - v2.PURGE_ROWS)
        tr = (0, es[0] - v2.PURGE_ROWS)
        ev = (e, min(e + block, pre_test_end))
        mean, scale = scaler(feat, *tr)
        train_w = make_windows(feat, rate, dates, *tr, mean, scale)
        es_w = make_windows(feat, rate, dates, *es, mean, scale)
        ev_w = make_windows(feat, rate, dates, *ev, mean, scale)
        persist = mae_vec(ev_w, np.zeros((len(ev_w["X"]), len(H))), 1.0)
        folds.append({"train_rows": list(tr), "early_stop_rows": list(es), "eval_rows": list(ev),
                      "eval_windows": int(len(ev_w["X"]))})
        for loss in LOSSES:
            models = [fit(train_w, es_w, loss, s) for s in SEEDS]
            pred = ensemble_log(models, ev_w["X"])
            for k in SHRINK_GRID:
                scores[(loss, k)].append(float(np.mean(mae_vec(ev_w, pred, k) / persist)))
        print(f"  fold {j + 1}/{N_FOLDS} done (train {tr}, eval {ev}, {len(ev_w['X'])} windows)", flush=True)
    return {"scores": scores, "folds": folds}


def block_bootstrap_ratio(err_m: np.ndarray, err_p: np.ndarray, rng: np.random.Generator) -> dict:
    n = len(err_m)
    nb = int(np.ceil(n / BLOCK))
    starts = rng.integers(0, n - BLOCK + 1, size=(N_BOOT, nb))
    idx = (starts[:, :, None] + np.arange(BLOCK)).reshape(N_BOOT, -1)[:, :n]
    ratios = err_m[idx].mean(axis=1) / err_p[idx].mean(axis=1)
    lo, hi = np.percentile(ratios, [2.5, 97.5])
    return {"mae_ratio_vs_persistence": float(err_m.mean() / err_p.mean()),
            "mae_ratio_ci95": [float(lo), float(hi)],
            "significantly_better": bool(hi < 1.0), "significantly_worse": bool(lo > 1.0)}


def main() -> None:
    raw = load()
    rate = raw["bdi_points"].to_numpy(dtype=np.float64)
    dates = raw["date"].to_numpy()
    n = len(rate)
    weekdays_missing = len(pd.bdate_range(raw["date"].iloc[0], raw["date"].iloc[-1]).difference(raw["date"]))
    feat = features(rate)

    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    ranges = {"train": (0, train_end), "val": (train_end + v2.PURGE_ROWS, val_end),
              "test": (val_end + v2.PURGE_ROWS, n)}
    print(f"BDI rows {n} ({raw['date'].iloc[0].date()} -> {raw['date'].iloc[-1].date()}), "
          f"{weekdays_missing} weekdays have no row; splits {ranges}")

    # ---- LSTM variant selection: walk-forward inside the pre-test period ----
    print("\nWalk-forward selection (pre-test rows only)...")
    wf = walk_forward(feat, rate, dates, val_end)
    print("\n| loss | shrink k | fold 1 | fold 2 | fold 3 | fold 4 | mean ratio |")
    print("|---|---|---|---|---|---|---|")
    table = {}
    for (loss, k), s in wf["scores"].items():
        table[f"{loss}@{k}"] = {"fold_ratios": s, "mean_ratio": float(np.mean(s))}
        print(f"| {loss} | {k:.1f} | " + " | ".join(f"{x:.3f}" for x in s) + f" | {np.mean(s):.3f} |")
    chosen = min(wf["scores"], key=lambda key: float(np.mean(wf["scores"][key])))
    loss, shrink = chosen
    print(f"\nChosen variant (lowest mean fold ratio): loss={loss}, shrinkage k={shrink}  "
          f"(mean ratio {np.mean(wf['scores'][chosen]):.3f})")
    if shrink == 0.0:
        print("NOTE: k=0 means the chosen LSTM forecast is persistence.")

    # ---- final LSTM on the real train split; test read once ----
    mean, scale = scaler(feat, *ranges["train"])
    train_w = make_windows(feat, rate, dates, *ranges["train"], mean, scale)
    val_w = make_windows(feat, rate, dates, *ranges["val"], mean, scale)
    test = make_windows(feat, rate, dates, *ranges["test"], mean, scale)
    models = [fit(train_w, val_w, loss, s) for s in SEEDS]
    lstm_log = ensemble_log(models, test["X"])
    origin_pos = pd.Index(dates).get_indexer(test["end_dates"])
    print(f"Test windows {len(test['X'])}, origins {str(test['end_dates'][0])[:10]} -> {str(test['end_dates'][-1])[:10]}")

    predictions = {
        "persistence": np.repeat(test["rate_t"][:, None], len(H), axis=1),
        "holt": ec.holt_predictions(rate, origin_pos),
        "lstm_wf": test["rate_t"][:, None] * np.exp(lstm_log * shrink),
    }

    # ---- TimesFM + conformal calibration (pre-test windows only) ----
    first_test = int(origin_pos[0])
    cal_origins = np.arange(120, first_test - v2.PURGE_ROWS - v2.MAX_H)
    point, q10, q90 = ec.timesfm_predictions(rate, np.concatenate([cal_origins, origin_pos]))
    nc = len(cal_origins)
    predictions["timesfm"] = point[nc:]
    print(f"TimesFM calibration windows: {nc}")

    results = {
        "dataset": "bdi", "dataset_label": "Real index (Baltic Dry Index)",
        "target": "bdi_points", "target_label": "Baltic Dry Index", "target_unit": "points",
        "step_unit": "business-day rows (rows as given; some weekdays have no row)",
        "n_rows": int(n), "weekdays_without_row": int(weekdays_missing),
        "n_test_windows": int(len(test["X"])),
        "test_origins": {"first": str(test["end_dates"][0])[:10], "last": str(test["end_dates"][-1])[:10]},
        "split": {"train_frac": v2.TRAIN_FRAC, "val_frac": v2.VAL_FRAC, "purge_rows": v2.PURGE_ROWS,
                  "scaler_fit_on": "train rows only", "fill": "forward-fill only"},
        "lstm_wf": {"selected_on": f"mean MAE ratio vs persistence over {N_FOLDS} expanding-window walk-forward folds (pre-test rows only)",
                    "inputs": "stationary: log-return and log(price / 60-row mean)", "seeds": list(SEEDS),
                    "chosen": {"loss": loss, "shrinkage": shrink, "mean_fold_ratio": float(np.mean(wf["scores"][chosen]))},
                    "folds": wf["folds"], "variant_scores": table},
        "bootstrap": {"method": "paired moving-block bootstrap of MAE ratio vs persistence",
                      "block_length": BLOCK, "resamples": N_BOOT, "interval": "95% percentile"},
        "horizons": {},
    }

    rng = np.random.default_rng(BOOT_SEED)
    cal_info = {}
    print(f"\n### BDI (points), {results['n_test_windows']} test windows\n")
    print("| h | model | MAE | RMSE | ratio vs persistence (95% CI) | cov % | cal cov % | width | cal width |")
    print("|---|---|---|---|---|---|---|---|---|")
    for k_idx, h in enumerate(H):
        actual = test["future_rate"][:, k_idx]
        per_model = {}
        err_p = np.abs(predictions["persistence"][:, k_idx] - actual)
        for name, pred in predictions.items():
            m = v2.compute_metrics(test["rate_t"], actual, pred[:, k_idx])
            if name == "lstm_wf" and shrink == 0.0:
                m["directional_accuracy_pct"] = None
            err = np.abs(pred[:, k_idx] - actual)
            m.update(block_bootstrap_ratio(err, err_p, rng) if name != "persistence"
                     else {"mae_ratio_vs_persistence": 1.0, "mae_ratio_ci95": None,
                           "significantly_better": False, "significantly_worse": False})
            if name == "timesfm":
                cal_actual = rate[cal_origins + h]
                p50c, p10c, p90c = point[:nc, k_idx], q10[:nc, k_idx], q90[:nc, k_idx]
                kk = ct.conformal_k(ct.scores(cal_actual, p10c, p50c, p90c))
                p50, p10, p90 = point[nc:, k_idx], q10[nc:, k_idx], q90[nc:, k_idx]
                lo, hi = p50 - kk * (p50 - p10), p50 + kk * (p90 - p50)
                m["p10_p90_coverage_pct"] = float(np.mean((actual >= p10) & (actual <= p90)) * 100)
                m["p10_p90_band_width"] = float(np.mean(p90 - p10))
                m["p10_p90_coverage_calibrated_pct"] = float(np.mean((actual >= lo) & (actual <= hi)) * 100)
                m["p10_p90_band_width_calibrated"] = float(np.mean(hi - lo))
                m["calibration_k"] = float(kk)
                cal_info[f"{h}-Day"] = {
                    "calibration_coverage_before_pct": float(np.mean((cal_actual >= p10c) & (cal_actual <= p90c)) * 100),
                    "calibration_coverage_after_pct": float(np.mean(
                        (cal_actual >= p50c - kk * (p50c - p10c)) & (cal_actual <= p50c + kk * (p90c - p50c))) * 100)}
            per_model[name] = m
            ci = m["mae_ratio_ci95"]
            ci_s = "-" if ci is None else f"{m['mae_ratio_vs_persistence']:.2f} [{ci[0]:.2f}, {ci[1]:.2f}]"
            cov = "" if "p10_p90_coverage_pct" not in m else (
                f"{m['p10_p90_coverage_pct']:.1f} | {m['p10_p90_coverage_calibrated_pct']:.1f} | "
                f"{m['p10_p90_band_width']:.0f} | {m['p10_p90_band_width_calibrated']:.0f}")
            print(f"| {h} | {name} | {m['mae']:.1f} | {m['rmse']:.1f} | {ci_s} | {cov or '| | |'} |")
        results["horizons"][f"{h}-Day"] = per_model
    results["timesfm_calibration"] = {
        "method": "split conformal on pre-test windows only (asymmetric scale around the median)",
        "target_coverage_pct": 80.0, "n_calibration_windows": int(nc), "purge_rows": v2.PURGE_ROWS,
        "horizons": cal_info}

    verdict = [f"{h}d {name}" for h in H for name, m in results["horizons"][f"{h}-Day"].items() if m["significantly_better"]]
    print("\nModels significantly better than persistence (CI entirely below 1.0):", verdict or "none")
    text = json.dumps(results, indent=2)
    OUT_PATH.write_text(text, encoding="utf-8")
    PUBLIC_PATH.write_text(text, encoding="utf-8")
    print(f"\nSaved: {OUT_PATH}\n       {PUBLIC_PATH}")


if __name__ == "__main__":
    main()
