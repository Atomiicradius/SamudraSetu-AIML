"""Baltic index benchmark for BPI (Panamax) and BHSI (Handysize): the BCI run, parameterised.

Run from the repository root (TimesFM needs its own environment):

    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_index.py bpi
    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_index.py bhsi

Inputs (git-ignored, see data/real/README_DATA.md):
    data/real/raw/bpi_daily_2012_2025.csv   (date, bpi_points)
    data/real/raw/bhsi_daily_2012_2025.csv  (date, bhsi_points)

The recipe is identical to evaluate_bci.py, which is left untouched, so the BDI and BCI
results are not affected: chronological 70/10/20 split before scaling, 60-row purge gaps,
train-only scaler, forward-fill only, test read once; LSTM on point changes (no logs),
loss {MSE, L1} x shrinkage k in {0, 0.1..1} chosen on 4 expanding-window walk-forward
folds in the pre-test rows (3-seed ensembles); TimesFM zero-shot with context 512,
infer_is_positive off, raw and split-conformal calibrated P10-P90; paired moving-block
bootstrap (block 20, 2,000 resamples) of the MAE ratio vs persistence.

Writes data/model/<code>_eval_results.json and frontend/public/<code>_eval_results.json.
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
import calibrate_timesfm as ct  # noqa: E402
import evaluate_bdi as bdi  # noqa: E402  (bootstrap + shared constants only)
import evaluate_course as ec  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

INDICES = {
    "bpi": {"label": "Baltic Panamax Index", "file": "bpi_daily_2012_2025.csv"},
    "bhsi": {"label": "Baltic Handysize Index", "file": "bhsi_daily_2012_2025.csv"},
}
if len(sys.argv) != 2 or sys.argv[1] not in INDICES:
    raise SystemExit("usage: evaluate_index.py bpi|bhsi")
CODE = sys.argv[1]
LABEL = INDICES[CODE]["label"]
COL = f"{CODE}_points"
ROOT = v2.PROJECT_ROOT
DATA_PATH = ROOT / "data" / "real" / "raw" / INDICES[CODE]["file"]
OUT_PATH = ROOT / "data" / "model" / f"{CODE}_eval_results.json"
PUBLIC_PATH = ROOT / "frontend" / "public" / f"{CODE}_eval_results.json"
H = v2.HORIZONS
MA_ROWS, SEEDS, N_FOLDS = bdi.MA_ROWS, bdi.SEEDS, bdi.N_FOLDS
LOSSES, SHRINK_GRID = bdi.LOSSES, bdi.SHRINK_GRID
BOOT_SEED = 20260102


def load() -> pd.DataFrame:
    if not DATA_PATH.exists():
        raise SystemExit(f"Missing {DATA_PATH}. This file is not in the repository; download "
                         f"{LABEL} history (see data/real/README_DATA.md) and save it there.")
    raw = pd.read_csv(DATA_PATH, parse_dates=["date"]).sort_values("date").reset_index(drop=True)
    raw[COL] = raw[COL].ffill()  # causal fill only
    return raw.dropna().reset_index(drop=True)


def features(x: np.ndarray) -> np.ndarray:
    s = pd.Series(x)
    return np.column_stack([s.diff(), s - s.rolling(MA_ROWS).mean()])  # valid for negatives; NaN for early rows


def feature_scale(feat: np.ndarray, lo: int, hi: int) -> np.ndarray:
    lo = max(lo, MA_ROWS)
    sd = feat[lo:hi].std(axis=0)
    sd[sd == 0] = 1.0
    return sd


def windows(feat, rate, dates, lo, hi, fsd) -> dict:
    lo = max(lo, MA_ROWS)
    xs, rt, fut, ends = [], [], [], []
    for i in range(lo + v2.LOOKBACK - 1, hi - v2.MAX_H):
        xs.append(feat[i - v2.LOOKBACK + 1: i + 1])
        rt.append(rate[i])
        fut.append([rate[i + h] for h in H])
        ends.append(dates[i])
    if not xs:
        raise SystemExit(f"segment [{lo},{hi}) too short")
    rt, fut = np.asarray(rt), np.asarray(fut)
    return {"X": (np.asarray(xs) / fsd).astype(np.float32), "rate_t": rt, "future_rate": fut,
            "y_pts": fut - rt[:, None], "end_dates": np.asarray(ends)}


def fit(train_w: dict, es_w: dict, loss: str, seed: int, ysd: np.ndarray) -> nn.Module:
    torch.manual_seed(seed)
    np.random.seed(seed)
    ytr = (train_w["y_pts"] / ysd).astype(np.float32)
    yes = (es_w["y_pts"] / ysd).astype(np.float32)
    tl = DataLoader(TensorDataset(torch.from_numpy(train_w["X"]), torch.from_numpy(ytr)),
                    batch_size=v2.BATCH_SIZE, shuffle=True)
    vl = DataLoader(TensorDataset(torch.from_numpy(es_w["X"]), torch.from_numpy(yes)), batch_size=v2.BATCH_SIZE)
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
        val = v2._loss_over(model, vl, crit)
        if val < best - 1e-9:
            best, stale, state = val, 0, {k: v.detach().clone() for k, v in model.state_dict().items()}
        else:
            stale += 1
            if stale >= v2.PATIENCE:
                break
    model.load_state_dict(state)
    return model.eval()


def ensemble_pts(models, x, ysd) -> np.ndarray:
    with torch.no_grad():
        return np.mean([m(torch.from_numpy(x)).numpy().astype(np.float64) for m in models], axis=0) * ysd


def mae_vec(w: dict, delta: np.ndarray, k: float) -> np.ndarray:
    return np.mean(np.abs(w["rate_t"][:, None] + k * delta - w["future_rate"]), axis=0)


def metrics(rate_t, actual, pred) -> dict:
    err = pred - actual
    out = {"mae": float(np.mean(np.abs(err))), "rmse": float(np.sqrt(np.mean(err ** 2))),
           "mape_pct": None, "smape_pct": None}  # undefined for an index that crosses zero
    moved = actual != rate_t
    if np.all(pred == rate_t) or not moved.any():
        out["directional_accuracy_pct"] = None
    else:
        out["directional_accuracy_pct"] = float(
            np.mean(np.sign(pred[moved] - rate_t[moved]) == np.sign(actual[moved] - rate_t[moved])) * 100.0)
    return out


def segment_windows(feat, rate, dates, tr, es, ev):
    fsd = feature_scale(feat, *tr)
    train_w = windows(feat, rate, dates, *tr, fsd)
    ysd = train_w["y_pts"].std(axis=0)
    ysd[ysd == 0] = 1.0
    return train_w, windows(feat, rate, dates, *es, fsd), windows(feat, rate, dates, *ev, fsd), ysd


def walk_forward(feat, rate, dates, pre_test_end: int) -> dict:
    block = int(0.15 * pre_test_end)
    starts = [int(0.40 * pre_test_end) + j * block for j in range(N_FOLDS)]
    scores = {(loss, k): [] for loss in LOSSES for k in SHRINK_GRID}
    folds = []
    for j, e in enumerate(starts):
        m = int(0.10 * e)
        es = (e - v2.PURGE_ROWS - m, e - v2.PURGE_ROWS)
        tr = (0, es[0] - v2.PURGE_ROWS)
        ev = (e, min(e + block, pre_test_end))
        train_w, es_w, ev_w, ysd = segment_windows(feat, rate, dates, tr, es, ev)
        persist = mae_vec(ev_w, np.zeros((len(ev_w["X"]), len(H))), 1.0)
        folds.append({"train_rows": list(tr), "early_stop_rows": list(es), "eval_rows": list(ev),
                      "eval_windows": int(len(ev_w["X"]))})
        for loss in LOSSES:
            models = [fit(train_w, es_w, loss, s, ysd) for s in SEEDS]
            pred = ensemble_pts(models, ev_w["X"], ysd)
            for k in SHRINK_GRID:
                scores[(loss, k)].append(float(np.mean(mae_vec(ev_w, pred, k) / persist)))
        print(f"  fold {j + 1}/{N_FOLDS} done (train {tr}, eval {ev}, {len(ev_w['X'])} windows)", flush=True)
    return {"scores": scores, "folds": folds}


def main() -> None:
    raw = load()
    rate = raw[COL].to_numpy(dtype=np.float64)
    dates = raw["date"].to_numpy()
    n = len(rate)
    neg = int((rate < 0).sum())
    missing = len(pd.bdate_range(raw["date"].iloc[0], raw["date"].iloc[-1]).difference(raw["date"]))
    feat = features(rate)
    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    ranges = {"train": (0, train_end), "val": (train_end + v2.PURGE_ROWS, val_end),
              "test": (val_end + v2.PURGE_ROWS, n)}
    print(f"{CODE.upper()} rows {n} ({raw['date'].iloc[0].date()} -> {raw['date'].iloc[-1].date()}), {neg} negative rows kept, "
          f"{missing} weekdays without a row; splits {ranges}")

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
    print(f"\nChosen variant: loss={loss}, shrinkage k={shrink} (mean ratio {np.mean(wf['scores'][chosen]):.3f})")
    if shrink == 0.0:
        print("NOTE: k=0 means the chosen LSTM forecast is persistence.")

    train_w, val_w, test, ysd = segment_windows(feat, rate, dates, ranges["train"], ranges["val"], ranges["test"])
    models = [fit(train_w, val_w, loss, s, ysd) for s in SEEDS]
    delta = ensemble_pts(models, test["X"], ysd)
    origin_pos = pd.Index(dates).get_indexer(test["end_dates"])
    print(f"Test windows {len(test['X'])}, origins {str(test['end_dates'][0])[:10]} -> {str(test['end_dates'][-1])[:10]}")

    predictions = {
        "persistence": np.repeat(test["rate_t"][:, None], len(H), axis=1),
        "holt": ec.holt_predictions(rate, origin_pos),
        "lstm_wf": test["rate_t"][:, None] + shrink * delta,
    }
    first_test = int(origin_pos[0])
    cal_origins = np.arange(120, first_test - v2.PURGE_ROWS - v2.MAX_H)
    point, q10, q90 = ec.timesfm_predictions(rate, np.concatenate([cal_origins, origin_pos]), infer_is_positive=False)
    nc = len(cal_origins)
    predictions["timesfm"] = point[nc:]
    print(f"TimesFM calibration windows: {nc}")

    results = {
        "dataset": CODE, "dataset_label": LABEL,
        "target": COL, "target_label": LABEL, "target_unit": "points",
        "step_unit": "business-day rows (rows as given; some weekdays have no row)",
        "n_rows": int(n), "negative_rows_kept": neg, "weekdays_without_row": int(missing),
        "data_range": {"first": str(raw["date"].iloc[0].date()), "last": str(raw["date"].iloc[-1].date())},
        "n_test_windows": int(len(test["X"])),
        "test_origins": {"first": str(test["end_dates"][0])[:10], "last": str(test["end_dates"][-1])[:10]},
        "split": {"train_frac": v2.TRAIN_FRAC, "val_frac": v2.VAL_FRAC, "purge_rows": v2.PURGE_ROWS,
                  "scaler_fit_on": "train rows only", "fill": "forward-fill only"},
        "lstm_wf": {"selected_on": f"mean MAE ratio vs persistence over {N_FOLDS} expanding-window walk-forward folds (pre-test rows only)",
                    "inputs": "stationary: 1-step point change and level minus 60-row mean, divided by train std",
                    "target": "rate[t+h] - rate[t] in points (no logs)", "seeds": list(SEEDS),
                    "chosen": {"loss": loss, "shrinkage": shrink, "mean_fold_ratio": float(np.mean(wf["scores"][chosen]))},
                    "folds": wf["folds"], "variant_scores": table},
        "bootstrap": {"method": "paired moving-block bootstrap of MAE ratio vs persistence",
                      "block_length": bdi.BLOCK, "resamples": bdi.N_BOOT, "interval": "95% percentile"},
        "horizons": {},
    }

    rng = np.random.default_rng(BOOT_SEED)
    cal_info = {}
    print(f"\n### {CODE.upper()} (points), {results['n_test_windows']} test windows\n")
    print("| h | model | MAE | RMSE | ratio vs persistence (95% CI) | cov % | cal cov % | width | cal width |")
    print("|---|---|---|---|---|---|---|---|---|")
    for k_idx, h in enumerate(H):
        actual = test["future_rate"][:, k_idx]
        err_p = np.abs(predictions["persistence"][:, k_idx] - actual)
        per_model = {}
        for name, pred in predictions.items():
            m = metrics(test["rate_t"], actual, pred[:, k_idx])
            if name == "lstm_wf" and shrink == 0.0:
                m["directional_accuracy_pct"] = None
            err = np.abs(pred[:, k_idx] - actual)
            m.update(bdi.block_bootstrap_ratio(err, err_p, rng) if name != "persistence"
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
