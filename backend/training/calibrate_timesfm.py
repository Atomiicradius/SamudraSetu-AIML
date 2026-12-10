"""Split-conformal calibration of TimesFM's P10-P90 band (real BDRY + simulated).

Run from the repository root (TimesFM needs its own environment):

    .\\.venv-tfm\\Scripts\\python.exe backend/training/calibrate_timesfm.py

TimesFM is zero-shot, so calibration windows can come from every row before the
test period. A calibration window (origin p, horizon h) is used only if its
target row p+h lies at least PURGE_ROWS rows before the first test origin.

For each horizon, with p10/p50/p90 from TimesFM, the normalised score of an
actual y is
    s = (y - p50) / (p90 - p50)   if y >= p50
    s = (p50 - y) / (p50 - p10)   otherwise
and the interval [p50 - k (p50 - p10), p50 + k (p90 - p50)] covers y iff s <= k.
k is the ceil((n + 1) * 0.8)-th smallest calibration score (finite-sample
corrected split conformal quantile for 80% coverage). k is fitted on the
calibration windows only and applied once to the test windows.

Adds calibration fields to data/model/real_eval_results.json (+ frontend copy)
and data/model/course_eval_results.json (+ frontend copy). Point-forecast
metrics are not modified; TimesFM is re-run on the test windows and the
uncalibrated coverage is checked against the stored value.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate_course as ec  # noqa: E402
import evaluate_real as er  # noqa: E402
import train_lstm_v2 as v2  # noqa: E402

TARGET_COVERAGE = 0.80
MIN_CONTEXT = 120  # earliest calibration origin (rows of history)
H = v2.HORIZONS
EPS = 1e-9


def conformal_k(score: np.ndarray, level: float = TARGET_COVERAGE) -> float:
    n = len(score)
    rank = min(math.ceil((n + 1) * level), n)  # finite-sample corrected rank
    return float(np.sort(score)[rank - 1])


def scores(actual: np.ndarray, p10: np.ndarray, p50: np.ndarray, p90: np.ndarray) -> np.ndarray:
    up = (actual - p50) / np.maximum(p90 - p50, EPS)
    down = (p50 - actual) / np.maximum(p50 - p10, EPS)
    return np.where(actual >= p50, up, down)


def calibrate(rate: np.ndarray, test_origins: np.ndarray, label: str) -> dict:
    first_test = int(test_origins[0])
    # Calibration origins: target row p+h at least PURGE_ROWS before the first test origin.
    cal_last = first_test - v2.PURGE_ROWS - v2.MAX_H - 1
    cal_origins = np.arange(MIN_CONTEXT, cal_last + 1)
    print(f"\n[{label}] calibration origins rows {cal_origins[0]}..{cal_origins[-1]} "
          f"({len(cal_origins)} windows), test origins {len(test_origins)}")
    all_origins = np.concatenate([cal_origins, test_origins])
    point, q10, q90 = ec.timesfm_predictions(rate, all_origins)
    n_cal = len(cal_origins)

    out = {"n_calibration_windows": int(n_cal), "target_coverage_pct": TARGET_COVERAGE * 100,
           "calibration_rows": [int(cal_origins[0]), int(cal_origins[-1]) + v2.MAX_H],
           "purge_rows": v2.PURGE_ROWS, "horizons": {}}
    for k_idx, h in enumerate(H):
        cal_actual = rate[cal_origins + h]
        test_actual = rate[test_origins + h]
        p50c, p10c, p90c = point[:n_cal, k_idx], q10[:n_cal, k_idx], q90[:n_cal, k_idx]
        p50t, p10t, p90t = point[n_cal:, k_idx], q10[n_cal:, k_idx], q90[n_cal:, k_idx]
        k = conformal_k(scores(cal_actual, p10c, p50c, p90c))

        def cover(a, lo, hi):
            return float(np.mean((a >= lo) & (a <= hi)) * 100.0)

        lo_t, hi_t = p50t - k * (p50t - p10t), p50t + k * (p90t - p50t)
        lo_c, hi_c = p50c - k * (p50c - p10c), p50c + k * (p90c - p50c)
        out["horizons"][f"{h}-Day"] = {
            "k": k,
            "calibration_coverage_before_pct": cover(cal_actual, p10c, p90c),
            "calibration_coverage_after_pct": cover(cal_actual, lo_c, hi_c),
            "test_coverage_before_pct": cover(test_actual, p10t, p90t),
            "test_coverage_after_pct": cover(test_actual, lo_t, hi_t),
            "test_band_width_before": float(np.mean(p90t - p10t)),
            "test_band_width_after": float(np.mean(hi_t - lo_t)),
            "test_point_mae_check": float(np.mean(np.abs(p50t - test_actual))),
        }
    return out


def print_table(label: str, cal: dict) -> None:
    print(f"\n### {label}: TimesFM P10-P90 calibration ({cal['n_calibration_windows']} calibration windows)")
    print("| h | k | cal cov before | cal cov after | test cov before | test cov after | width before | width after |")
    print("|---|---|---|---|---|---|---|---|")
    for h in H:
        r = cal["horizons"][f"{h}-Day"]
        print(f"| {h} | {r['k']:.2f} | {r['calibration_coverage_before_pct']:.1f} | "
              f"{r['calibration_coverage_after_pct']:.1f} | {r['test_coverage_before_pct']:.1f} | "
              f"{r['test_coverage_after_pct']:.1f} | {r['test_band_width_before']:.3f} | "
              f"{r['test_band_width_after']:.3f} |")


def merge(path: Path, public: Path, cal: dict, label: str) -> None:
    results = json.loads(path.read_text(encoding="utf-8"))
    for h in H:
        r = cal["horizons"][f"{h}-Day"]
        stored = results["horizons"][f"{h}-Day"]["timesfm"]
        # Sanity: re-run must reproduce the stored point forecasts and uncalibrated coverage.
        assert abs(stored["mae"] - r["test_point_mae_check"]) < 1e-2 * max(stored["mae"], 1e-9) + 1e-3, \
            f"{label} {h}d: TimesFM point MAE changed ({stored['mae']} vs {r['test_point_mae_check']})"
        assert abs(stored["p10_p90_coverage_pct"] - r["test_coverage_before_pct"]) < 0.5, \
            f"{label} {h}d: uncalibrated coverage changed"
        stored["p10_p90_band_width"] = r["test_band_width_before"]
        stored["p10_p90_coverage_calibrated_pct"] = r["test_coverage_after_pct"]
        stored["p10_p90_band_width_calibrated"] = r["test_band_width_after"]
        stored["calibration_k"] = r["k"]
    results["timesfm_calibration"] = {
        "method": "split conformal on pre-test windows only (asymmetric scale around the median)",
        "target_coverage_pct": cal["target_coverage_pct"],
        "n_calibration_windows": cal["n_calibration_windows"],
        "calibration_rows": cal["calibration_rows"], "purge_rows": cal["purge_rows"],
        "horizons": {k: {kk: vv for kk, vv in v.items() if kk.startswith("calibration_")}
                     for k, v in cal["horizons"].items()},
    }
    text = json.dumps(results, indent=2)
    path.write_text(text, encoding="utf-8")
    public.write_text(text, encoding="utf-8")


def main() -> None:
    root = v2.PROJECT_ROOT
    # ---- real BDRY ----
    data = er.prepare()
    frame = data["frame"]
    origins = pd.Index(frame["date"]).get_indexer(pd.to_datetime(data["splits"]["test"]["end_dates"]))
    real_cal = calibrate(data["rate"], origins, "real BDRY")
    print_table("Real market (BDRY, USD/share)", real_cal)
    merge(er.OUT_PATH, er.PUBLIC_PATH, real_cal, "real")

    # ---- simulated ----
    sim = v2.prepare_data(drop_sparse_columns=True)
    sframe = sim["frame"]
    srate = sframe[sim["target"]].to_numpy(dtype=np.float64)
    sorigins = pd.Index(sframe["date"]).get_indexer(pd.to_datetime(sim["splits"]["test"]["end_dates"]))
    sim_cal = calibrate(srate, sorigins, "simulated")
    print_table("Simulated route series (USD/MT)", sim_cal)
    merge(root / "data" / "model" / "course_eval_results.json",
          root / "frontend" / "public" / "course_eval_results.json", sim_cal, "simulated")
    print("\nSaved calibration fields into the real and simulated results JSON (+ frontend copies).")


if __name__ == "__main__":
    main()
