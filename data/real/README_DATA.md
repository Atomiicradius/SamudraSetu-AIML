# Real-market dataset (data/real)

Real daily market series used as a second dataset next to the simulated route series. Provenance, units and coverage are listed below so the evaluation can be checked.

```text
data/real/
├── README_DATA.md
├── raw/        # unmodified downloads (bdry, inr_x, brent, fred coal)
└── processed/  # real_market_daily.csv (+ metadata): aligned daily modelling table
```

Benchmark numbers that came with the original bundle are not included: they were produced by scripts that are not in this repo. Results are recomputed by `backend/training/evaluate_real.py` and written to `data/model/real_eval_results.json`.

---

## 1. Real market and macro datasets (`raw/` and `processed/`)

### 1.1 `raw/bdry_yfinance.csv` — Real Market Stand-In Target
- **What it is:** Breakwave Dry Bulk Shipping ETF (`BDRY`) daily close prices pulled via `yfinance`.
- **Status:** **Real daily market series (stand-in for dry-bulk freight futures)** — NOT a physical USD/MT route freight quote or direct Baltic index point series.
- **Rows / Columns:** `2,192` rows × `2` columns (`date`, `value`)
- **Date Range:** `2018-03-22` to `2026-12-09` (trading days)
- **Unit:** `USD/share`
- **Why used:** Investing.com BCI and Barchart BDI require user accounts/login, Trading Economics bulk downloads and official Baltic Exchange services are paid, and the open Mendeley Data BDI dataset (`10.17632/t76ckh2ygg.1`) only spans `2012-08-01` to `2019-07-31`.

### 1.2 `raw/inr_x_yfinance.csv` — Real Macro FX Input
- **What it is:** USD/INR spot exchange rate (`INR=X`) pulled via `yfinance`.
- **Status:** **Real daily market data**
- **Rows / Columns:** `2,328` rows × `2` columns (`date`, `usd_inr_exchange_rate`)
- **Date Range:** `2018-01-01` to `2026-12-10`
- **Unit:** `INR per USD`

### 1.3 `raw/brent_bzf_yfinance.csv` — Real Crude / Bunker Proxy Input
- **What it is:** Brent Crude Oil futures (`BZ=F`) pulled via `yfinance`.
- **Status:** **Real daily market data** (used as bunker/marine fuel cost proxy; actual VLSFO/HSFO bunker prices are not included).
- **Rows / Columns:** `2,251` rows × `2` columns (`date`, `brent_crude_usd_per_bbl`)
- **Date Range:** `2018-01-02` to `2026-12-10`
- **Unit:** `USD/bbl`

### 1.4 `raw/fred_pcoalauusdm.csv` — Real Coal Benchmark (Monthly)
- **What it is:** Global price of Australian thermal coal (`PCOALAUUSDM`) from FRED.
  *(Note: `PCOALAUUSDA` on FRED is the annual series; `PCOALAUUSDM` is the monthly series.)*
- **Status:** **Real monthly macroeconomic series**
- **Rows / Columns:** `418` rows × `2` columns (`observation_date`, `PCOALAUUSDM`)
- **Date Range:** `1992-01-01` to `2026-10-01`
- **Unit:** `USD/MT`
- **Frequency:** **Monthly** (must be forward-filled and explicitly labeled as monthly).

### 1.5 `processed/real_market_daily.csv` (+ `real_market_metadata.json`)
- **What it is:** Leakage-safe daily aligned matrix joining `bdry_etf_usd` (target) with `usd_inr_exchange_rate`, `brent_crude_usd_per_bbl`, and `coal_price_usd_per_mt`.
- **Rows / Columns:** `2,192` rows × `5` columns (`date`, `bdry_etf_usd`, `usd_inr_exchange_rate`, `brent_crude_usd_per_bbl`, `coal_price_usd_per_mt`)
- **Date Range:** `2018-03-22` to `2026-12-09`
- **Missing Value & Point-in-Time Alignment Rules:**
  - `INR=X` and `BZ=F`: backward `merge_asof` on `date` + forward-fill (`ffill`) only.
  - `PCOALAUUSDM` (monthly): shifted **`+1 month`** (`available_as_of = observation_date + 1 month`) before backward `merge_asof` + `ffill` so a month's average never leaks before the month ends.
  - **Zero backward-fill (`bfill`)** anywhere; zero NaNs present.

---

### 1.6 `raw/bdi_daily_2006_2026.csv` — Baltic Dry Index (not committed)
- **What it is:** Baltic Dry Index daily history, taken from Investing.com "Baltic Dry Index historical data". Columns `date`, `bdi_points`.
- **Unit:** index points. It is an assessed index, not a traded price, and not USD/MT or USD/share.
- **Coverage:** 5,218 weekday rows, `2006-01-03` to `2026-12-08`. About 243 weekdays in that range have no row (mostly holidays). Rows are used as given, one row is one step, and any gap would be forward-filled only, never backfilled.
- **Not in the repo:** the source terms may not allow redistribution, so this file is listed in `.gitignore`. Anyone cloning the repo must download it again from Investing.com and save it at `data/real/raw/bdi_daily_2006_2026.csv`. `backend/training/evaluate_bdi.py` stops with a message if the file is missing.
- **Use:** target only (univariate); not merged with the BDRY or macro columns.

### 1.7 `raw/bci_daily_2012_2025.csv` — Baltic Capesize Index (not committed)
- **What it is:** Baltic Capesize Index daily history, taken from Investing.com "Baltic Capesize" history. Columns `date`, `bci_points`.
- **Unit:** index points (an assessed index, not a traded price, not USD/MT).
- **Coverage:** 3,172 weekday rows, `2012-07-04` to `2025-03-31`. The file ends in March 2025. About 152 weekdays in that range have no row (mostly holidays); rows are used as given and any gap would be forward-filled only.
- **Negative values:** the index is genuinely negative from `2020-01-31` to `2020-05-14` (44 rows, minimum -372). These rows are kept, so nothing that uses this series may take logs or divide by the level.
- **Not in the repo:** the source terms may not allow redistribution, so the file is listed in `.gitignore`. Anyone cloning the repo must download it again and save it at `data/real/raw/bci_daily_2012_2025.csv`. `backend/training/evaluate_bci.py` stops with a message if it is missing.

### 1.7b `raw/bpi_daily_2012_2025.csv` and `raw/bhsi_daily_2012_2025.csv` — Baltic Panamax and Handysize Indices (not committed)
- **What they are:** daily history of the Baltic Panamax Index (`date`, `bpi_points`) and the Baltic Handysize Index (`date`, `bhsi_points`), supplied by the project author as downloaded files in the same format as the BCI file. The download site is not recorded in the files themselves, so treat the source terms as unconfirmed.
- **Unit:** index points (assessed indices, not traded prices, not USD/MT).
- **Coverage:** BPI 3,168 rows and BHSI 3,173 rows, both `2012-07-04` to `2025-03-31`. Checked: no nulls, no negatives, no duplicate dates, longest gap 14 days. Rows are used as given and any gap would be forward-filled only.
- **Not in the repo:** the source terms may not allow redistribution, so both files are listed in `.gitignore`. Save them at `data/real/raw/bpi_daily_2012_2025.csv` and `data/real/raw/bhsi_daily_2012_2025.csv`. `backend/training/evaluate_index.py bpi|bhsi` stops with a message if the file is missing.
- **Use:** evaluation with the BCI recipe (`evaluate_index.py`), then the planner page (`make_planner_forecasts.py`). The committed outputs are `frontend/public/bpi_eval_results.json`, `bhsi_eval_results.json` and the 60-point display windows in `planner_forecasts.json`.

### 1.8 `raw/DCOILBRENTEU.csv` and `raw/DEXINUS.csv` — FRED macro inputs (not committed)
- **Sources:** Brent spot (FRED, `DCOILBRENTEU`, USD per barrel) and USD/INR (FRED, `DEXINUS`, INR per USD). Both start `2006-01-03` and run to December 2026.
- **Missing days:** FRED marks missing days with an empty value. They are parsed with `pd.to_numeric(errors="coerce")` and forward-filled only (no backfill), then aligned to the Baltic Dry Index rows with a backward `merge_asof` and forward-fill.
- **Use:** extra LSTM inputs in the exploratory run `backend/training/evaluate_bdi_macro.py` only. Brent has a genuine extreme move in April 2020, so the macro features are winsorised at the 0.5th and 99.5th percentiles of the training rows.
- **Not in the repo:** both files are listed in `.gitignore`; re-download them from FRED and save them at `data/real/raw/DCOILBRENTEU.csv` and `data/real/raw/DEXINUS.csv`.

---

## 2. What is present vs. what is still missing

### Present & Verified Real Data
- [x] Daily dry-bulk freight futures ETF stand-in (`BDRY`, 2018–2026)
- [x] Daily USD/INR FX rate (`INR=X`, 2018–2026)
- [x] Daily Brent Crude oil futures (`BZ=F`, 2018–2026)
- [x] Monthly Australian thermal coal price (`PCOALAUUSDM`, 1992–2026, point-in-time shifted and forward-filled)
- [x] Leakage-safe combined daily modeling matrix (`real_market_daily.csv`)

### Still Missing (External / Paid / Login-Gated Data)
- [ ] **Baltic Capesize Index (BCI) or Baltic Dry Index (BDI) CSV (2018–present):** Preferred real index target in `index points` (requires free manual login download from Investing.com or Barchart, or paid Baltic Exchange/Trading Economics feed). A downloaded file would need its own loader; none exists yet.
- [ ] **Real Route-Specific Physical Freight Quotes (`USD/MT`):** Actual broker assessments (e.g., Newcastle–Paradip Capesize, Indonesia–Vizag Panamax, Mozambique–Dhamra Supramax) — currently proprietary (Clarksons, Baltic Exchange, S&P Global Platts, Argus). The route-specific USD/MT series elsewhere in this repo are synthetic.
- [ ] **Real Bunker Fuel Prices (`VLSFO` / `HSFO` in `USD/MT`):** Currently proxied using Brent crude (`BZ=F` in `USD/bbl`); Singapore/Fujairah/Indian port VLSFO bunker assessments are missing.
- [ ] **Real Historical Port Congestion & Vessel Wait-Time Logs:** `master_port_ml_dataset.csv` uses simulated port anchorage/wait-time rows (`sim_wait_hours`, `sim_anchorage_count`) for only Newcastle and Paradip in 2025. Real AIS / Indian Port Association / IPA daily berth queue & waiting-hour logs across all 7 Indian ports (`Paradip`, `Visakhapatnam`, `Gangavaram`, `Gopalpur`, `Dhamra`, `Sagar/Sandheads`, `Haldia`) are missing.
- [ ] **Surveyed Port Physical Particulars & Live Draft/Tide Advisories:** Current port constraints (`draft`, `LOA`, `beam`, `DWT`) are representative static limits with some intentionally missing (`unknown`) fields.
- [ ] **Real Vessel Availability / Fleet Tonnage Supply Indicators:** Currently a user-selected scenario input (`Low` / `Medium` / `High`), not a live AIS/fleet supply feed.
