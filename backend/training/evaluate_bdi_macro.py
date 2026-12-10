"""Exploratory: do Brent and USD/INR inputs help the BDI LSTM?

Run from the repository root AFTER evaluate_bdi.py (it adds a separate entry to
the BDI results JSON and changes nothing else):

    .\\.venv-tfm\\Scripts\\python.exe backend/training/evaluate_bdi_macro.py

Inputs, all from local files in data/real/raw/ (git-ignored):
  bdi_daily_2006_2026.csv   Baltic Dry Index (investing.com history), target
  DCOILBRENTEU.csv          Brent spot (FRED, DCOILBRENTEU)
  DEXINUS.csv               USD/INR (FRED, DEXINUS)
FRED marks missing days with an empty value: parsed with
pd.to_numeric(errors="coerce"), forward-filled only (no backfill), then aligned to
the BDI rows with a backward merge_asof and forward-fill.

Features per series: 1-step log-return and log(level / trailing 60-row mean).
Variants: {BDI-only (2 inputs), BDI + macro (6 inputs)} x {MSE, L1} x shrinkage
k in {0, 0.1 .. 1}. The four macro features are winsorised at the 0.5th and
99.5th percentile computed on TRAIN rows only (per fold / per final fit), decided
before any result was seen, because Brent has a genuine extreme move in April 2020.
Both variants train from the same start as the existing BDI LSTM (row 0, full
history) and use the same split rows, so the test windows and origins are the
existing ones (asserted). Selection = mean MAE ratio vs persistence over the same
4 expanding-window walk-forward folds as evaluate_bdi.py. Only the chosen variant
is scored on test, once; compared with persistence and with the existing BDI LSTM
(re-created here; its MAE is checked against the stored value) using the paired
moving-block bootstrap (block 20, 2,000 resamples).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate_bdi as bdi  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

RAW = v2.PROJECT_ROOT / "data" / "real" / "raw"
H = v2.HORIZONS
MACRO_FILES = {"brent": ("DCOILBRENTEU.csv", "DCOILBRENTEU"), "usd_inr": ("DEXINUS.csv", "DEXINUS")}
WINSOR = (0.5, 99.5)
BOOT_SEED = 20260103


def load_macro(bdi_dates: pd.Series) -> pd.DataFrame:
    out = pd.DataFrame({"date": bdi_dates})
    for name, (fname, col) in MACRO_FILES.items():
        path = RAW / fname
        if not path.exists():
            raise SystemExit(f"Missing {path}. Download it from FRED ({col}) and save it there (see data/real/README_DATA.md).")
        m = pd.read_csv(path)
        m.columns = ["date", "value"]
        m["date"] = pd.to_datetime(m["date"])
        m["value"] = pd.to_numeric(m["value"], errors="coerce")
        m = m.sort_values("date")
        m["value"] = m["value"].ffill()  # forward-fill only
        m = m.dropna().rename(columns={"value": name})
        out = pd.merge_asof(out.sort_values("date"), m, on="date", direction="backward")
        out[name] = out[name].ffill()
    assert out[list(MACRO_FILES)].notna().all().all(), "macro series do not cover the BDI start date"
    assert (out[list(MACRO_FILES)] > 0).all().all()
    return out


def build_features(rate: np.ndarray, macro: pd.DataFrame):
    bdi_f = bdi.features(rate)
    mac_f = np.column_stack([bdi.features(macro[c].to_numpy(dtype=np.float64)) for c in MACRO_FILES])
    return bdi_f, np.column_stack([bdi_f, mac_f])


def winsorise(feat: np.ndarray, lo: int, hi: int, n_bdi_cols: int) -> np.ndarray:
    """Clip the macro columns at train-row percentiles (rows lo..hi only define the bounds)."""
    out = feat.copy()
    lo = max(lo, bdi.MA_ROWS)
    for c in range(n_bdi_cols, feat.shape[1]):
        a, b = np.percentile(feat[lo:hi, c], WINSOR)
        out[:, c] = np.clip(out[:, c], a, b)
    return out


def segment(feat, rate, dates, tr, es, ev, macro_cols: bool):
    f = winsorise(feat, tr[0], tr[1], 2) if macro_cols else feat
    mean, scale = bdi.scaler(f, *tr)
    return (bdi.make_windows(f, rate, dates, *tr, mean, scale), bdi.make_windows(f, rate, dates, *es, mean, scale),
            bdi.make_windows(f, rate, dates, *ev, mean, scale))


def main() -> None:
    raw = bdi.load()
    rate = raw["bdi_points"].to_numpy(dtype=np.float64)
    dates = raw["date"].to_numpy()
    n = len(rate)
    macro = load_macro(raw["date"])
    feat_bdi, feat_all = build_features(rate, macro)
    feats = {"bdi_only": feat_bdi, "bdi_macro": feat_all}

    train_end = int(n * v2.TRAIN_FRAC)
    val_end = int(n * (v2.TRAIN_FRAC + v2.VAL_FRAC))
    ranges = {"train": (0, train_end), "val": (train_end + v2.PURGE_ROWS, val_end),
              "test": (val_end + v2.PURGE_ROWS, n)}
    ref = json.loads(bdi.OUT_PATH.read_text(encoding="utf-8"))
    print(f"BDI rows {n}; macro columns: {list(MACRO_FILES)}; splits {ranges}")

    # ---- walk-forward selection (same folds as evaluate_bdi.py) ----
    block = int(0.15 * val_end)
    starts = [int(0.40 * val_end) + j * block for j in range(bdi.N_FOLDS)]
    variants = {(inp, loss, k): [] for inp in feats for loss in bdi.LOSSES for k in bdi.SHRINK_GRID}
    for j, e in enumerate(starts):
        m = int(0.10 * e)
        es = (e - v2.PURGE_ROWS - m, e - v2.PURGE_ROWS)
        tr = (0, es[0] - v2.PURGE_ROWS)
        ev = (e, min(e + block, val_end))
        for inp, feat in feats.items():
            train_w, es_w, ev_w = segment(feat, rate, dates, tr, es, ev, inp == "bdi_macro")
            persist = bdi.mae_vec(ev_w, np.zeros((len(ev_w["X"]), len(H))), 1.0)
            for loss in bdi.LOSSES:
                models = [bdi.fit(train_w, es_w, loss, s) for s in bdi.SEEDS]
                pred = bdi.ensemble_log(models, ev_w["X"])
                for k in bdi.SHRINK_GRID:
                    variants[(inp, loss, k)].append(float(np.mean(bdi.mae_vec(ev_w, pred, k) / persist)))
        print(f"  fold {j + 1}/{bdi.N_FOLDS} done", flush=True)

    print("\n| inputs | loss | k | fold 1 | fold 2 | fold 3 | fold 4 | mean ratio |")
    print("|---|---|---|---|---|---|---|---|")
    table = {}
    for (inp, loss, k), s in variants.items():
        table[f"{inp}|{loss}@{k}"] = {"fold_ratios": s, "mean_ratio": float(np.mean(s))}
        print(f"| {inp} | {loss} | {k:.1f} | " + " | ".join(f"{x:.3f}" for x in s) + f" | {np.mean(s):.3f} |")
    chosen = min(variants, key=lambda key: float(np.mean(variants[key])))
    c_inp, c_loss, c_k = chosen
    best_per_input = {inp: min((v for v in variants if v[0] == inp), key=lambda key: float(np.mean(variants[key])))
                      for inp in feats}
    for inp, key in best_per_input.items():
        print(f"best {inp}: loss={key[1]} k={key[2]} mean ratio {np.mean(variants[key]):.3f}")
    print(f"\nChosen: inputs={c_inp}, loss={c_loss}, k={c_k} (mean ratio {np.mean(variants[chosen]):.3f})")
    if c_inp == "bdi_only":
        print("NOTE: macro inputs were NOT selected; the chosen variant uses BDI-only inputs.")

    # ---- final fit and single test read ----
    train_w, val_w, test = segment(feats[c_inp], rate, dates, ranges["train"], ranges["val"], ranges["test"],
                                   c_inp == "bdi_macro")
    assert len(test["X"]) == ref["n_test_windows"] and str(test["end_dates"][0])[:10] == ref["test_origins"]["first"] \
        and str(test["end_dates"][-1])[:10] == ref["test_origins"]["last"], "test windows differ from the BDI run"
    models = [bdi.fit(train_w, val_w, c_loss, s) for s in bdi.SEEDS]
    pred_new = test["rate_t"][:, None] * np.exp(bdi.ensemble_log(models, test["X"]) * c_k)

    # existing BDI LSTM, re-created exactly as evaluate_bdi.py did it
    ex = ref["lstm_wf"]["chosen"]
    tr0, va0, te0 = segment(feat_bdi, rate, dates, ranges["train"], ranges["val"], ranges["test"], False)
    ex_models = [bdi.fit(tr0, va0, ex["loss"], s) for s in bdi.SEEDS]
    pred_ex = te0["rate_t"][:, None] * np.exp(bdi.ensemble_log(ex_models, te0["X"]) * ex["shrinkage"])
    drift = max(abs(float(np.mean(np.abs(pred_ex[:, i] - te0["future_rate"][:, i]))) - ref["horizons"][f"{h}-Day"]["lstm_wf"]["mae"])
                for i, h in enumerate(H))
    print(f"Existing BDI LSTM re-created: max |MAE difference| vs stored = {drift:.4f} points")

    rng = np.random.default_rng(BOOT_SEED)
    print(f"\n### TEST ({len(test['X'])} windows), chosen: {c_inp}/{c_loss}/k={c_k}")
    print("| h | persistence MAE | existing LSTM MAE | new MAE | vs persistence (95% CI) | vs existing LSTM (95% CI) |")
    print("|---|---|---|---|---|---|")
    out_h = {}
    for i, h in enumerate(H):
        actual = test["future_rate"][:, i]
        e_new = np.abs(pred_new[:, i] - actual)
        e_per = np.abs(test["rate_t"] - actual)
        e_ex = np.abs(pred_ex[:, i] - actual)
        met = v2.compute_metrics(test["rate_t"], actual, pred_new[:, i])
        if c_k == 0.0:
            met["directional_accuracy_pct"] = None
        met.update(bdi.block_bootstrap_ratio(e_new, e_per, rng))
        vs = bdi.block_bootstrap_ratio(e_new, e_ex, rng)
        met["mae_ratio_vs_lstm_wf"] = vs["mae_ratio_vs_persistence"]
        met["mae_ratio_vs_lstm_wf_ci95"] = vs["mae_ratio_ci95"]
        out_h[f"{h}-Day"] = met
        print(f"| {h} | {e_per.mean():.1f} | {e_ex.mean():.1f} | {met['mae']:.1f} | "
              f"{met['mae_ratio_vs_persistence']:.3f} [{met['mae_ratio_ci95'][0]:.3f}, {met['mae_ratio_ci95'][1]:.3f}] | "
              f"{vs['mae_ratio_vs_persistence']:.3f} [{vs['mae_ratio_ci95'][0]:.3f}, {vs['mae_ratio_ci95'][1]:.3f}] |")

    # ---- merge into the BDI results (nothing else changes) ----
    for h in H:
        ref["horizons"][f"{h}-Day"]["lstm_macro"] = out_h[f"{h}-Day"]
    ref["lstm_macro"] = {
        "label": "LSTM + macro inputs (exploratory)",
        "status": "exploratory; not corrected for multiple comparisons",
        "macro_sources": {"brent": "Brent spot (FRED, DCOILBRENTEU)", "usd_inr": "USD/INR (FRED, DEXINUS)"},
        "features": "per series: 1-step log-return and log(level / 60-row mean); macro features winsorised at "
                    "0.5th/99.5th percentile of train rows only",
        "train_start": "same as the existing BDI LSTM (full history)",
        "selected_on": f"mean MAE ratio vs persistence over {bdi.N_FOLDS} walk-forward folds (pre-test rows only)",
        "chosen": {"inputs": c_inp, "loss": c_loss, "shrinkage": c_k, "mean_fold_ratio": float(np.mean(variants[chosen]))},
        "best_per_input": {inp: {"loss": k[1], "shrinkage": k[2], "mean_fold_ratio": float(np.mean(variants[k]))}
                           for inp, k in best_per_input.items()},
        "variant_scores": table, "seeds": list(bdi.SEEDS),
        "existing_lstm_recreation_max_mae_diff": drift,
    }
    text = json.dumps(ref, indent=2)
    bdi.OUT_PATH.write_text(text, encoding="utf-8")
    bdi.PUBLIC_PATH.write_text(text, encoding="utf-8")
    print(f"\nSaved: {bdi.OUT_PATH}\n       {bdi.PUBLIC_PATH}")


if __name__ == "__main__":
    main()
