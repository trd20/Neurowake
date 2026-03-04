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
7. [Model Export](#7-model-export)
8. [Common Commands](#8-common-commands)
9. [Related Documentation](#9-related-documentation)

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
    A["Labeled CSV files\n(Beacon EOG epochs + Sleep2 ground truth)"] --> B
    B["Load and validate data\nload_data()"] --> C
    C["Feature extraction via C library\nextractFeatures() — 31 features per epoch"] --> D
    D["Train/test split\n80 / 20, stratified"] --> E
    E["RandomizedSearchCV\nRandom Forest · Gradient Boosting · XGBoost"] --> F
    F["Select best model\nby Cohen Kappa on held-out test set"] --> G
    G["Evaluate\nclassification report + confusion matrix"] --> H
    H["Export\nxgboost_model.json + xgboost_model.h for firmware"]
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

The Python pipeline detects the data size from the first valid row at runtime, so the same code path handles any epoch length without modification. Rows whose `Data` column cannot be parsed, or whose sample count does not match the detected size, are logged as warnings and excluded from training.

---

## 5. Training Pipeline

The full pipeline is driven by `main.py` and executes in seven sequential steps:

**Step 1 — Compile C library.** `compile_c_library()` invokes GCC to build `feature_extraction.c` into a platform-appropriate shared library (`.so` on Linux/macOS, `.dll` on Windows). Compilation is skipped if the library is already newer than the source file, so repeated runs are fast. The loaded library handle is passed into the feature extraction step.

**Step 2 — Load data.** `load_data()` scans `data/` for all `*_labeled.csv` files, concatenates them into a single DataFrame, drops rows with missing labels, and logs the per-class sample count. Using multiple nights spreads the distribution across different physiological states and recording conditions.

**Step 3 — Extract features.** `extract_features()` iterates over every row and calls `extractFeatures` via `ctypes`, writing each result into a pre-allocated NumPy matrix. Progress is logged at 25%, 50%, and 75% completion. Invalid rows are masked out and the final valid row count is reported.

**Step 4 — Split.** The feature matrix and label vector are split 80/20 into training and test sets using `train_test_split` with stratification on the label, preserving the class distribution in both halves regardless of overall imbalance.

**Step 5 — Hyperparameter search.** `train_models()` runs `RandomizedSearchCV` with 5-fold cross-validation over each classifier defined in `SEARCH_GRIDS`. The search spaces are:

| Classifier | Key hyperparameters |
|---|---|
| Random Forest | `n_estimators`, `max_depth`, `min_samples_split`, `min_samples_leaf` |
| Gradient Boosting | `n_estimators`, `learning_rate`, `max_depth`, `subsample` |
| XGBoost | `n_estimators`, `max_depth`, `learning_rate`, `subsample`, `colsample_bytree`, `gamma` |

Scoring uses Cohen's Kappa rather than accuracy. Accuracy is misleading on imbalanced sleep staging data because a model that predicts only the dominant class would achieve a high accuracy score while providing no useful classification. Cohen's Kappa accounts for class imbalance by measuring agreement above chance, making it the appropriate metric for this task.

**Step 6 — Evaluate.** `evaluate_model()` prints a full classification report and confusion matrix for the best model on the held-out test set, alongside the final Cohen's Kappa score.

**Step 7 — Save.** `model_exporter.save_models()` writes every trained model to `scripts/models/` as a pickle file. The XGBoost model is additionally saved in its native JSON format (`xgboost_model.json`), which serves as the source for the firmware header.

---

## 6. Model Selection and Evaluation

After `RandomizedSearchCV` completes for all classifiers, the model with the highest Cohen's Kappa on the held-out test set is selected as the deployment candidate. Both cross-validation Kappa (computed on training folds) and test Kappa are logged to allow detection of overfitting.

The best-performing architecture across training sessions has consistently been XGBoost. The model deployed in the Station firmware (`xgboost_model.h`) was trained with 800 trees, producing a 4-class classifier over the 31-feature input vector.

---

## 7. Model Export

Two export steps convert the trained model into a form suitable for embedded deployment.

**JSON export (`model_exporter.py`).** XGBoost's native `save_model()` method writes the full tree ensemble to `scripts/models/xgboost_model.json`. This format is platform-independent and human-readable, and it is the authoritative source for the firmware model.

**C header export (`convert_model_to_h.py`).** This script reads `xgboost_model.json` and transpiles the tree ensemble into a C header file (`xgboost_model.h`). The header is copied to both `neurowake station/src/processing/` and `neurowake station/include/processing/`, where it is included directly by `sleep_stage_classifier.cpp`. This approach avoids any file I/O on the microcontroller — the model is compiled into the firmware binary at build time.

---

## 8. Common Commands

Run these commands from the `model/scripts/` directory.

```bash
# Install Python dependencies
pip install xgboost scikit-learn numpy pandas

# Compile the C feature extraction shared library manually (Linux / macOS)
gcc -shared -fPIC -O2 -o feature_extraction.so feature_extraction.c -lm

# Compile on Windows
gcc -shared -o feature_extraction.dll feature_extraction.c -lm

# Run the full training pipeline
# (auto-compiles the C library, loads data, trains, evaluates, and exports all models)
python main.py

# Convert the exported XGBoost JSON model to a C header for firmware deployment
python convert_model_to_h.py
```

The training script calls `compile_c_library()` automatically on every run. Manual compilation above is only needed for isolated testing of the C library outside the pipeline.

---

## 9. Related Documentation

| Document | Description |
|---|---|
| [Station Firmware Reference](../neurowake%20station/README.md) | How the exported model is loaded and executed at inference time on the ESP32-S3 |
| [Beacon Firmware Reference](../neurowake%20beacon/README.md) | EOG acquisition pipeline that produces the raw epochs used as training data |
| [Database Reference](../database/README.md) | Schema and sleep stage encoding shared between the model label map and the cloud database |
| [Smart Alarm Research Justification](../neurowake%20station/src/processing/README.md) | Peer-reviewed literature backing for sleep stage thresholds used in the alarm engine |
