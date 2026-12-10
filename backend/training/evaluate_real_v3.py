"""Diagnose LSTM v2 on the real BDRY data, then build and evaluate LSTM v3.

Run from the repository root (after evaluate_real.py has written the v2 results):

    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_real_v3.py

Step 1 (diagnosis, v2 unchanged): per split and horizon, mean/std of actual
log-returns, mean predicted log-return, bias, and how much of the squared error
is bias; plus train vs test level ranges.

Step 2 (v3): every choice is made on VALIDATION only.
  a. loss: MSE vs Huber (SmoothL1) vs L1
  b. inputs: raw levels (as v2) vs stationary (1-step log-return and
     log(price / trailing 60-row mean) for each of the 4 series)
  c. rolling window: train on the most recent TRAIN_TAIL windows only
  d. shrinkage k in [0, 1] on predicted log-returns, chosen per horizon
Each variant is a 3-seed ensemble (mean of predicted log-returns). Selection
metric = mean over horizons of (val MAE / val persistence MAE).
Only the chosen variant is then scored on the test split, once.

Protocol is unchanged: chronological split before scaling, 60-row purge gaps,
scaler fit on train rows only, forward-fill only, early stopping on val loss.
LSTM v2 numbers in real_eval_results.json are not modified; v3 is added as
"lstm_v3". Re-running evaluate_real.py rewrites that file, so run this after it.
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
import evaluate_real as er  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

SEEDS = (42, 43, 44)
MA_ROWS = 60
TRAIN_TAIL = 500  # windows kept by the rolling-window variant
SHRINK_GRID = np.round(np.arange(0.0, 1.0001, 0.1), 2)
SELECTION_PATH = v2.PROJECT_ROOT / "data" / "model" / "lstm_v3_real_selection.json"
H = v2.HORIZONS
LOSSES = {"mse": nn.MSELoss, "huber": nn.SmoothL1Loss, "l1": nn.L1Loss}


# --------------------------------------------------------------------------
# Step 1: diagnosis of v2
# --------------------------------------------------------------------------
def diagnose(data: dict, model: nn.Module) -> None:
    sp = data["splits"]
    print("\n=== STEP 1: LSTM v2 diagnosis (log-returns log(rate[t+h]/rate[t])) ===")
    print("| split | h | mean actual | std actual | mean pred | bias (pred-actual) | bias^2 / MSE |")
    print("|---|---|---|---|---|---|---|")
    for name in ("train", "val", "test"):
        with torch.no_grad():
            pred = model(torch.from_numpy(sp[name]["X"])).numpy().astype(np.float64)
        y = sp[name]["y_log"].astype(np.float64)
        for k, h in enumerate(H):
            bias = pred[:, k].mean() - y[:, k].mean()
            mse = np.mean((pred[:, k] - y[:, k]) ** 2)
            print(f"| {name} | {h} | {y[:, k].mean():+.4f} | {y[:, k].std():.4f} | "
                  f"{pred[:, k].mean():+.4f} | {bias:+.4f} | {bias ** 2 / mse:.2f} |")
    rate, ranges = data["rate"], data["ranges"]
    for name in ("train", "val", "test"):
        a, b = ranges[name]
        print(f"BDRY level {name:5s} rows [{a},{b}): min {rate[a:b].min():.2f}  "
              f"max {rate[a:b].max():.2f}  mean {rate[a:b].mean():.2f}")
    tr_a, tr_b = ranges["train"]
    te_a, te_b = ranges["test"]
    below = float(np.mean(rate[te_a:te_b] < rate[tr_a:tr_b].min()))
    print(f"Test rows below the training minimum: {below * 100:.1f}%; test mean / train mean = "
          f"{rate[te_a:te_b].mean() / rate[tr_a:tr_b].mean():.2f}")
    # Scaled-input extremity of the test period for the v2 inputs.
    xte = sp["test"]["X"]
    print(f"v2 scaled test inputs per column, mean: {np.round(xte.reshape(-1, xte.shape[-1]).mean(0), 2).tolist()} "
          f"(train is 0 by construction)")


# --------------------------------------------------------------------------
# Step 2: features, training, selection
# --------------------------------------------------------------------------
def stationary_values(frame: pd.DataFrame, columns: list[str]) -> np.ndarray:
    feats = []
    for c in columns:
        x = frame[c].astype(float)
        assert (x > 0).all(), f"{c} has non-positive values; log features undefined"
        feats.append(np.log(x).diff())
        feats.append(np.log(x / x.rolling(MA_ROWS).mean()))
    return np.column_stack(feats)  # first MA_ROWS-1 rows are NaN


def build_splits(data: dict, stationary: bool) -> dict:
    frame, ranges, rate = data["frame"], data["ranges"], data["rate"]
    dates = frame["date"].to_numpy()
    if stationary:
        values = stationary_values(frame, data["columns"])
        first_valid = MA_ROWS  # rows before this have NaN features
    else:
        values = frame[data["columns"]].to_numpy(dtype=np.float64)
        first_valid = 0
    tr_a, tr_b = ranges["train"]
    tr_a = max(tr_a, first_valid)
    mean = values[tr_a:tr_b].mean(axis=0)
    scale = values[tr_a:tr_b].std(axis=0)
    scale[scale == 0] = 1.0
    out = {}
    for name, (lo, hi) in ranges.items():
        w = v2._windows(values, rate, dates, max(lo, first_valid) if name == "train" else lo, hi)
        w["X"] = ((w["X_raw"] - mean) / scale).astype(np.float32)
        out[name] = w
    return out


def fit(splits: dict, loss: str, seed: int, tail: int | None) -> nn.Module:
    torch.manual_seed(seed)
    np.random.seed(seed)
    xtr, ytr = splits["train"]["X"], splits["train"]["y_log"]
    if tail:
        xtr, ytr = xtr[-tail:], ytr[-tail:]
    train_loader = DataLoader(TensorDataset(torch.from_numpy(xtr), torch.from_numpy(ytr)),
                              batch_size=v2.BATCH_SIZE, shuffle=True)
    val_loader = DataLoader(TensorDataset(torch.from_numpy(splits["val"]["X"]),
                                          torch.from_numpy(splits["val"]["y_log"])),
                            batch_size=v2.BATCH_SIZE)
    model = v2.FreightLSTM(input_dim=xtr.shape[-1])
    criterion = LOSSES[loss]()
    optimizer = torch.optim.Adam(model.parameters(), lr=v2.LEARNING_RATE)
    best, best_state, stale = float("inf"), None, 0
    for _ in range(v2.MAX_EPOCHS):
        model.train()
        for bx, by in train_loader:
            optimizer.zero_grad()
            criterion(model(bx), by).backward()
            optimizer.step()
        val_loss = v2._loss_over(model, val_loader, criterion)  # early stopping on VALIDATION loss
        if val_loss < best - 1e-9:
            best, stale = val_loss, 0
            best_state = {k: v.detach().clone() for k, v in model.state_dict().items()}
        else:
            stale += 1
            if stale >= v2.PATIENCE:
                break
    model.load_state_dict(best_state)
    return model.eval()


def predict_log(models: list[nn.Module], x: np.ndarray) -> np.ndarray:
    with torch.no_grad():
        return np.mean([m(torch.from_numpy(x)).numpy().astype(np.float64) for m in models], axis=0)


def price_mae(split: dict, pred_log: np.ndarray, shrink: float | np.ndarray = 1.0) -> np.ndarray:
    pred = split["rate_t"][:, None] * np.exp(pred_log * shrink)
    return np.mean(np.abs(pred - split["future_rate"]), axis=0)


def main() -> None:
    data = er.prepare()
    v2_model, _, _ = er.train_lstm(data)
    diagnose(data, v2_model)

    print("\n=== STEP 2: LSTM v3 selection (validation only) ===")
    val_persist = price_mae(data["splits"]["val"], np.zeros((len(data["splits"]["val"]["X"]), len(H))))
    print(f"validation persistence MAE per horizon {H}: {np.round(val_persist, 3).tolist()} "
          f"({len(data['splits']['val']['X'])} overlapping windows)")

    split_cache = {False: build_splits(data, False), True: build_splits(data, True)}
    variants = {}  # name -> dict(models, splits, val_mae)

    def run_variant(name: str, stationary: bool, loss: str, tail: int | None = None) -> None:
        splits = split_cache[stationary]
        models = [fit(splits, loss, s, tail) for s in SEEDS]
        val_log = predict_log(models, splits["val"]["X"])
        mae = price_mae(splits["val"], val_log)
        variants[name] = {"models": models, "splits": splits, "val_log": val_log, "val_mae": mae,
                          "stationary": stationary, "loss": loss, "tail": tail,
                          "score": float(np.mean(mae / val_persist))}

    for stationary in (False, True):
        for loss in LOSSES:
            run_variant(f"{'stationary' if stationary else 'raw'}+{loss}", stationary, loss)
    best_name = min(variants, key=lambda n: variants[n]["score"])
    b = variants[best_name]
    run_variant(best_name + "+rolling", b["stationary"], b["loss"], TRAIN_TAIL)

    print("\n| variant | val MAE 7 | 14 | 30 | 60 | mean ratio to persistence |")
    print("|---|---|---|---|---|---|")
    print(f"| persistence | " + " | ".join(f"{x:.3f}" for x in val_persist) + " | 1.000 |")
    for n, v in variants.items():
        print(f"| {n} | " + " | ".join(f"{x:.3f}" for x in v["val_mae"]) + f" | {v['score']:.3f} |")
    best_name = min(variants, key=lambda n: variants[n]["score"])
    best = variants[best_name]
    print(f"\nWinner before shrinkage (validation): {best_name}")

    # c. per-horizon shrinkage on validation
    shrink = []
    print("\nShrinkage grid (val MAE per horizon):")
    print("| k | " + " | ".join(f"{h}" for h in H) + " |")
    print("|---|---|---|---|---|")
    grid = np.array([price_mae(best["splits"]["val"], best["val_log"], k) for k in SHRINK_GRID])
    for k, row in zip(SHRINK_GRID, grid):
        print(f"| {k:.1f} | " + " | ".join(f"{x:.3f}" for x in row) + " |")
    shrink = SHRINK_GRID[np.argmin(grid, axis=0)]
    val_final = np.array([grid[list(SHRINK_GRID).index(s), j] for j, s in enumerate(shrink)])
    print(f"Chosen shrinkage per horizon {H}: {shrink.tolist()}  -> val MAE {np.round(val_final, 3).tolist()} "
          f"(ratio {np.mean(val_final / val_persist):.3f})")
    if np.all(shrink == 0):
        print("NOTE: validation prefers k=0 everywhere, so v3 collapses to persistence.")

    # ---- single read of the test split, chosen variant only ----
    test = best["splits"]["test"]
    test_log = predict_log(best["models"], test["X"])
    pred = test["rate_t"][:, None] * np.exp(test_log * shrink[None, :])
    ref = json.loads(er.OUT_PATH.read_text(encoding="utf-8"))
    ref_ts = test["end_dates"]
    ref_first = ref["test_origins"]["first"]
    assert str(ref_ts[0])[:10] == ref_first and len(ref_ts) == ref["n_test_windows"], \
        "v3 test windows differ from the v2 reference windows"

    print("\n=== TEST (chosen variant only, read once) ===")
    print("| h | model | MAE | RMSE | MAPE % | Dir % |")
    print("|---|---|---|---|---|---|")
    v3_metrics = {}
    for k, h in enumerate(H):
        m = v2.compute_metrics(test["rate_t"], test["future_rate"][:, k], pred[:, k])
        if float(shrink[k]) == 0.0:
            m["directional_accuracy_pct"] = None  # k = 0 forecast is persistence: no direction
        v3_metrics[f"{h}-Day"] = m
        for label, mm in (("persistence", ref["horizons"][f"{h}-Day"]["persistence"]), ("lstm_v2", ref["horizons"][f"{h}-Day"]["lstm_v2"]), ("lstm_v3", m)):
            da = "n/a" if mm["directional_accuracy_pct"] is None else f"{mm['directional_accuracy_pct']:.1f}"
            print(f"| {h} | {label} | {mm['mae']:.3f} | {mm['rmse']:.3f} | {mm['mape_pct']:.2f} | {da} |")
    print("\nv3 MAE / persistence MAE: " + ", ".join(
        f"{h}: {v3_metrics[f'{h}-Day']['mae'] / ref['horizons'][f'{h}-Day']['persistence']['mae']:.3f}" for h in H))

    # ---- write results (v2 untouched) ----
    for h in H:
        ref["horizons"][f"{h}-Day"]["lstm_v3"] = v3_metrics[f"{h}-Day"]
    ref["lstm_v3"] = {
        "variant": best_name, "loss": best["loss"], "inputs": "stationary" if best["stationary"] else "raw",
        "rolling_window_windows": best["tail"], "seeds": list(SEEDS),
        "shrinkage_per_horizon": {f"{h}-Day": float(s) for h, s in zip(H, shrink)},
        "selected_on": "validation only",
    }
    text = json.dumps(ref, indent=2)
    er.OUT_PATH.write_text(text, encoding="utf-8")
    er.PUBLIC_PATH.write_text(text, encoding="utf-8")
    SELECTION_PATH.write_text(json.dumps({
        "validation_persistence_mae": dict(zip(map(str, H), val_persist.tolist())),
        "variants": {n: {"val_mae": dict(zip(map(str, H), v["val_mae"].tolist())), "ratio_to_persistence": v["score"]}
                     for n, v in variants.items()},
        "shrinkage_grid_val_mae": {f"{k:.1f}": dict(zip(map(str, H), row.tolist())) for k, row in zip(SHRINK_GRID, grid)},
        "chosen": ref["lstm_v3"],
    }, indent=2), encoding="utf-8")
    print(f"\nSaved: {er.OUT_PATH}\n       {er.PUBLIC_PATH}\n       {SELECTION_PATH}")


if __name__ == "__main__":
    main()
