# Neurowake — ML Training Pipeline Reference

> **Language:** Python 3, C (GCC)
> **Frameworks:** Scikit-learn, XGBoost, NumPy, pandas, ctypes
> **Role:** Offline training pipeline — feature extraction, model selection, and embedded model export

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Directory Structure](#2-directory-structure)
3. [Data Sources](#3-data-sources)
4. [Feature Extraction](#4-feature-extraction)
5. [Training Pipeline](#5-training-pipeline)
6. [Model Selection and Evaluation](#6-model-selection-and-evaluation)
7. [Related Documentation](#7-related-documentation)

---

## 1. System Overview

The Neurowake ML pipeline is the offline component responsible for producing the sleep stage classifier that runs on the Station. It takes raw EOG epochs collected by the Beacon, extracts 31 time-domain and complexity features via a shared C library, trains and evaluates multiple classifiers, and exports the winning model in both a portable JSON format and a C header that is compiled directly into the Station firmware.

The pipeline produces a 4-class classifier with the same stage encoding used throughout the rest of the system:

| Value | Stage | Description |
|---|---|---|
| `0` | Awake | User is awake or experiencing a night-time arousal |
| `1` | Light Sleep | NREM N1/N2 — optimal target stage for the smart alarm |
| `2` | Deep Sleep | NREM N3 (slow-wave sleep) |
| `3` | REM | Rapid Eye Movement sleep |

The C feature extraction library (`feature_extraction.c`) is shared between the training pipeline and the Station firmware. The identical implementation on both sides guarantees that the features seen by the model during training exactly match the features computed at inference time on the ESP32-S3.

```mermaid
flowchart TD
    A["Labeled CSV files<br/>(Beacon EOG epochs + Sleep2 ground truth)"] --> B
    B["Load and validate data<br/>load_data()"] --> C
    C["Feature extraction via C library<br/>extractFeatures() — 31 features per epoch"] --> D
    D["Train/test split<br/>80 / 20, stratified"] --> E
    E["RandomizedSearchCV<br/>Random Forest · Gradient Boosting · XGBoost"] --> F
    F["Select best model<br/>by Cohen Kappa on held-out test set"] --> G
    G["Evaluate<br/>classification report + confusion matrix"] --> H
    H["Export<br/>xgboost_model.json + xgboost_model.h for firmware"]
```

---

## 2. Directory Structure

```
model/
├── README.md                       # This document
├── collection/
│   ├── ble_data_logger.py          # BLE data collection script used to record raw epochs
│   └── Night-*.csv                 # Raw (unlabeled) overnight recordings
├── data/
│   ├── add_labels_to_data.py       # Label alignment script (syncs Sleep2 ground truth)
│   └── Night-*_labeled.csv         # Labeled CSVs ready for training
└── scripts/
    ├── main.py                     # Full training pipeline entry point
    ├── feature_extraction.c        # C feature extraction library (shared with Station firmware)
    ├── model_exporter.py           # Persists trained models to disk (pickle + JSON)
    ├── convert_model_to_h.py       # Converts xgboost_model.json to a C header for firmware
    ├── test.py                     # Isolated feature extraction and inference tests
    └── models/
        └── xgboost_model.json      # Exported XGBoost model (source for the firmware header)
```

---

## 3. Data Sources

Training data consists of overnight recordings collected by the Neurowake Beacon. The Beacon transmits raw 1,500-sample EOG epochs over BLE; `collection/ble_data_logger.py` receives these notifications and writes them to timestamped CSV files.

Ground-truth sleep stage labels are sourced from **Sleep2** (formerly NUKKUA), a companion consumer sleep tracker worn simultaneously during each recording session. The `data/add_labels_to_data.py` script aligns the Sleep2 stage annotations to the Beacon's 30-second epoch boundaries and writes the merged output to the `data/` directory as `Night-*_labeled.csv` files.

Each labeled CSV row contains:
- A `Data` column holding 1,500 comma-separated ADC samples (the raw EOG epoch).
- A `label` column holding the integer sleep stage (0–3) assigned by Sleep2.

Only rows with a valid label are used during training. Class distribution across nights is logged at pipeline startup to aid in diagnosing imbalance.

---

## 4. Feature Extraction

Feature extraction is implemented in `feature_extraction.c` as a single function, `extractFeatures`, that accepts a `double` array of 1,500 samples and writes 31 features into an output buffer. The Python pipeline loads this file as a compiled shared library via `ctypes`; the Station firmware includes the same source file directly.

The 31 features span five categories chosen to capture the distinct signal characteristics of each sleep stage in a single-channel EOG recording:

| Category | Features |
|---|---|
| **Statistical** | Mean, Median, Variance, Standard Deviation, Minimum, Maximum, Range, IQR, CV, MAD |
| **Shape and Distribution** | Skewness, Kurtosis, RSSQ, Shape Factor, Crest Factor, Impulse Factor, Margin Factor |
| **Signal Dynamics** | Zero Crossing Rate (ZRC), Slope Sign Changes (SSC), Willison Amplitude (WAMP), Waveform Length |
| **Complexity and Fractal** | Katz Fractal Dimension, Log Energy Entropy, Mean Teager Energy Operator (TEO) |
| **Specialised** | Log Detector, V-Order (v=3), V-Order (v=4), Autocorrelation (Lag 1), Mean Absolute Slope (MAS), Mobility, Complexity |

The feature order written by `extractFeatures` corresponds exactly to the `FEATURE_NAMES` list in `main.py`. These two lists are the single source of truth for feature ordering — neither may be reordered without updating both, as the trained model encodes this order implicitly.

---

## 5. Training Pipeline

The full pipeline is driven by `main.py`. Running it once automatically handles every step — from preparing the data through to saving a model ready for deployment on the Station.

```mermaid
flowchart TD
    A["Prepare the C library<br/>Compile the feature extraction code so it can be used by Python"] --> B
    B["Load overnight recordings<br/>Read all labeled sleep data from disk"] --> C
    C["Compute signal features<br/>Summarise each 30-second epoch into 31 numerical characteristics"] --> D
    D["Divide into training and test sets<br/>80% used to learn, 20% held back to measure real-world accuracy"] --> E
    E["Train multiple classifiers<br/>Random Forest · Gradient Boosting · XGBoost<br/>Each tested across many settings to find the best configuration"] --> F
    F["Pick the best model<br/>The classifier that scores highest on the unseen test data is selected"] --> G
    G["Review performance<br/>Per-stage accuracy and an agreement score are printed for inspection"] --> H
    H["Save for deployment<br/>The winning model is exported ready to be built into the Station firmware"]
```

---

## 6. Model Selection and Evaluation

Once every classifier has been trained and tested, the one that performs best on the data it has never seen before is chosen for deployment on the Station. Performance is not measured by how often the model is simply correct — that figure can be misleading when some sleep stages appear far more frequently than others in a night's recording. Instead, a score is used that accounts for the natural imbalance between stages and only rewards predictions that are genuinely better than random guessing. Both the score achieved during training and the score on the final unseen test data are recorded, so it is easy to spot whether a model has been over-tuned to the training data rather than learning patterns that generalise to new nights.

The best-performing architecture across training sessions has consistently been XGBoost. The model deployed in the Station firmware was trained with 800 decision trees, classifying each 30-second epoch into one of the four sleep stages.

---

## 7. Related Documentation

| Document | Description |
|---|---|
| [Station Firmware Reference](../neurowake%20station/README.md) | How the exported model is loaded and executed at inference time on the ESP32-S3 |
| [Beacon Firmware Reference](../neurowake%20beacon/README.md) | EOG acquisition pipeline that produces the raw epochs used as training data |
| [Database Reference](../database/README.md) | Schema and sleep stage encoding shared between the model label map and the cloud database |
| [Smart Alarm Research Justification](../neurowake%20station/src/processing/README.md) | Peer-reviewed literature backing for sleep stage thresholds used in the alarm engine |
