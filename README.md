<div align="center">

# 🌊 SamudraSetu

**A freight-forecasting app that tests LSTM and TimesFM honestly against the lazy guess.**

![Course](https://img.shields.io/badge/AIML-IS353IA-C6F432)
![Status](https://img.shields.io/badge/status-working%20prototype-7DD3FC)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?logo=pytorch&logoColor=white)
![TimesFM](https://img.shields.io/badge/TimesFM-2.5-4285F4)
![ECharts](https://img.shields.io/badge/ECharts-AA344D)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

<img src="docs/demo.gif" alt="SamudraSetu demo" width="900">

<sub>Home, Explorer and Planner at a glance (screenshot tour)</sub>

</div>

SamudraSetu forecasts dry-bulk freight at **7, 14, 30 and 60 steps** ahead (a step is one business-day row) with an **LSTM** and Google's pretrained **TimesFM**, and compares both against **persistence** ("tomorrow equals today") and **Holt**. Every forecast has a P10 to P90 range, and every result is shown with its uncertainty.

*Design principle: a model only counts as better if the whole 95% interval is below persistence. Failures stay visible.*

---

## The Problem

- Buyers of coal, ore and grain must book ships before they know where freight rates will go.
- Many forecasting papers report high accuracy, but freight series change slowly, so even "repeat the last value" scores well.
- A model that looks accurate may be leaking future information into training.
- Most forecasting tools show a single number with no sense of how wrong it could be.
- Tools that recommend "act now" without tested evidence are worse than none.

## What SamudraSetu Does

| Step | What happens |
|---|---|
| **1. Prepare** | Chronological 70/10/20 split with 60-row purge gaps, scalers fitted on training rows only, forward-fill only. |
| **2. Forecast** | Persistence, Holt, a walk-forward-tuned LSTM and zero-shot TimesFM forecast the same windows. |
| **3. Test** | MAE as a ratio to persistence, with a paired moving-block bootstrap 95% interval. |
| **4. Check ranges** | P10 to P90 coverage against an 80% target, before and after conformal calibration. |
| **5. Show** | A six-page app (Story, Explorer, Forecast, Planner) reads the result files, so what is on screen is what was tested. |

> Our own first LSTM looked excellent and was leaking. It is kept in the app on purpose.

## Previews

![Home](docs/screenshots/home.png)

<table>
<tr>
<td width="50%"><img src="docs/screenshots/explorer.png" alt="Explorer"><br><sub><b>Explorer</b>: error against persistence with 95% intervals, per series and horizon</sub></td>
<td width="50%"><img src="docs/screenshots/planner.png" alt="Planner"><br><sub><b>Planner</b>: index forecast and model cards for a chosen vessel class</sub></td>
</tr>
</table>

![Planner cost impact](docs/screenshots/planner-cost.png)

*Planner: voyage estimate, cost impact with a low-to-high range, a per-model reading, and a red card stating what is not forecast.*

## What We Found

| Finding | Detail |
|---|---|
| **First LSTM was leaking** | Rebuilt fairly, it was 3.9 to 11.8 times worse than persistence. |
| **Persistence wins on random and traded series** | Simulated random walk (control) and the BDRY ETF: no model beat it. |
| **Small edge on four real indices, at about a week** | 7 of 48 comparisons had an interval wholly below persistence, all at 7 steps, error ratios 0.72 to 0.97. |
| **Nothing reliable beyond that** | No model significantly better at 14, 30 or 60 steps; Holt significantly worse in 6 cells. |
| **Handysize is not a deep-learning story** | Plain Holt gains about 27% at 7 steps, which points to short-term momentum in the index. |
| **Calibration over-widened ranges** | Coverage went above the 80% target at longer horizons when conditions changed. |
| **Brent and USD/INR did not help** | The index-only model stayed best. |

The 48 comparisons are **not corrected for multiple testing** and the test windows come from one period. We call the result *supported, not proven*.

## How SamudraSetu Is Different

- **Baseline first:** every number is a ratio to persistence, not a bare accuracy score.
- **Leakage-safe by design:** split before scaling, purge gaps, test set read once.
- **Uncertainty everywhere:** intervals on every comparison, ranges on every forecast.
- **No fake advice:** the Planner shows each model's expected move and its significance, and scales your own reference rate. It does not say "charter now".
- **Keeps its failures:** the leaky first model and the calibration overshoot are part of the story, not hidden.

## Architecture

![Architecture](docs/architecture.png)

- **Evaluation:** Python, NumPy, pandas, PyTorch
- **Foundation model:** TimesFM 2.5 (200M), run in its own virtual environment
- **App:** React 19, Vite 8, React Router, Apache ECharts, GSAP + ScrollTrigger, Lenis, react-globe.gl
- **Tests:** Vitest (45 tests check that numbers on screen equal the result files)

## What's Real vs. Simulated

| Item | Status |
|---|---|
| Baltic Dry Index (BDI), 2006 to 2026-12-08 | ✅ Real |
| Baltic Capesize, Panamax, Handysize indices | ✅ Real, but history ends 2025-03-31 (the app shows a stale-data notice) |
| BDRY dry-bulk freight ETF | ✅ Real market price, not a freight rate |
| Brent crude and USD/INR (FRED) | ✅ Real |
| Control series | 🟡 Simulated random walk, on purpose |
| Route-level freight rates | 🟠 Simulated or entered by the user, never forecast |
| Port congestion and vessel availability | 🟠 User assumptions, kept apart from the model forecast |
| Supramax | 🟡 No index data, so the Planner uses BDI as a labelled stand-in |
| Forecast page and Planner forecasts | 🟡 Precomputed snapshots, not a live feed |
| Live data refresh | ⚪ Not built |

Limits: one test period, 48 uncorrected comparisons, a fixed LSTM architecture (only loss, shrinkage and inputs were varied), and TimesFM was not fine-tuned.

## Getting Started

The new pages read the result JSON files in `frontend/public/`, so the app needs only Node.js.

```bash
cd frontend
npm ci
npm run build
npm run preview      # smoothest way to view it

# development
npm run dev

# tests
npm test
```

The optional FastAPI backend (used by the legacy prototype page at `/legacy`) runs with:

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .\.venv\Scripts\Activate.ps1
pip install -r backend/requirements-dev.txt
python -m uvicorn backend.api.main:app --reload --port 8000
```

TimesFM needs its own environment (`.venv-tfm`) and takes about a minute to load, which is why forecasts in the app are precomputed snapshots.

## Project Structure

```text
frontend/            React 19 + Vite app (pages: Home, Story, Explorer, Forecast, Planner, Method)
frontend/public/     Result JSON files the app reads (one per series)
backend/training/    Evaluation scripts: evaluate_course, evaluate_real, evaluate_bdi, evaluate_bci,
                     evaluate_index (BPI/BHSI), evaluate_bdi_macro, calibrate_timesfm,
                     make_live_forecast, make_planner_forecasts
backend/             FastAPI service for the legacy prototype page
data/real/           Real index and market data
data/model/          Prepared datasets and result files
docs/                Screenshots, demo GIF, architecture diagram
```

## Team

| Name | USN |
|---|---|
| Samarth P Rao | 1RV24CS245 |
| Samarth Sainath Naik | 1RV24CS246 |

AIML course project (IS353IA), Department of Computer Science and Engineering, RV College of Engineering, Bengaluru. Guide: Prof. Saraswathi Govind Datar.

Thanks to the Baltic Exchange for the published indices, FRED for Brent and USD/INR, and Google Research for releasing TimesFM openly.

## Demo Video

Coming soon.
