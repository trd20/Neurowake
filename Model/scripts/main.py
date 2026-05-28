#!/usr/bin/env python3
"""
NEUROWAKE – Sleep Stage Classification Pipeline

Classifies sleep stages from raw BLE sensor data:
    0 = Awake  |  1 = Light Sleep  |  2 = Deep Sleep  |  3 = REM Sleep

Workflow:
    1. Compile feature_extraction.c into a shared library
    2. Load labeled CSVs from the data directory
    3. Extract 31 features per row via the C library (ctypes)
    4. Split into train/test sets (80/20, stratified)
    5. Train classifiers using RandomizedSearchCV (scored by Cohen Kappa)
    6. Evaluate the best model
    7. Save all trained models to disk
"""

import ctypes
import logging
import platform
import subprocess
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import (
    classification_report,
    cohen_kappa_score,
    confusion_matrix,
    make_scorer,
)
from sklearn.model_selection import RandomizedSearchCV, train_test_split

try:
    import xgboost as xgb
    XGBOOST_AVAILABLE = True
except ImportError:
    XGBOOST_AVAILABLE = False

import model_exporter

warnings.filterwarnings("ignore", category=FutureWarning)

# Logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("neurowake")

# Paths

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR.parent / "data"
C_SRC    = BASE_DIR / "feature_extraction.c"

# Feature extraction constants

FEATURE_COUNT = 31
C_BUFFER_SIZE = 32

FEATURE_NAMES = [
    "Variance", "Mobility", "Complexity", "Skewness", "Kurtosis",
    "Mean", "Median", "Std_Dev", "Minimum", "Maximum",
    "Range", "IQR", "RSSQ", "Shape_Factor", "Crest_Factor",
    "Impulse_Factor", "Margin_Factor", "ZRC", "SSC", "WAMP",
    "Waveform_Length", "Katz_FD", "Log_Energy_Entropy", "Mean_TEO",
    "Log_Detector", "V_Order_3", "V_Order_4", "Autocorr_Lag1",
    "MAS", "CV", "MAD",
]

LABEL_MAP = {0: "Awake", 1: "Light", 2: "Deep", 3: "REM"}

# Hyperparameter search grids (decoupled from the training loop)

_RF_PARAMS = {
    "n_estimators":      [100, 200, 300],
    "max_depth":         [None, 10, 20, 30],
    "min_samples_split": [2, 5, 10],
    "min_samples_leaf":  [1, 2, 4],
}

_GB_PARAMS = {
    "n_estimators":      [100, 200, 300],
    "learning_rate":     [0.01, 0.05, 0.1, 0.2],
    "max_depth":         [3, 5, 7],
    "min_samples_split": [2, 5],
    "subsample":         [0.8, 1.0],
}

_XGB_PARAMS = {
    "n_estimators":     [100, 200, 300],
    "max_depth":        [3, 5, 7, 9],
    "learning_rate":    [0.01, 0.05, 0.1, 0.2],
    "subsample":        [0.8, 0.9, 1.0],
    "colsample_bytree": [0.8, 0.9, 1.0],
    "gamma":            [0, 0.1, 0.2],
}

SEARCH_GRIDS: dict = {
    "RandomForest": {
        "model":  RandomForestClassifier(random_state=42, n_jobs=-1),
        "params": _RF_PARAMS,
    },
    "GradientBoosting": {
        "model":  GradientBoostingClassifier(random_state=42),
        "params": _GB_PARAMS,
    },
}

if XGBOOST_AVAILABLE:
    SEARCH_GRIDS["XGBoost"] = {
        "model": xgb.XGBClassifier(
            random_state=42,
            n_jobs=-1,
            objective="multi:softprob",
            eval_metric="mlogloss",
            use_label_encoder=False,
            tree_method="hist",
        ),
        "params": _XGB_PARAMS,
    }
else:
    log.warning("XGBoost not installed. Install with: pip install xgboost")


# Compile C Library


def compile_c_library() -> ctypes.CDLL:
    """Compile feature_extraction.c into a shared library and load it via ctypes."""
    ext = ".dll" if platform.system() == "Windows" else ".so"
    lib_path = BASE_DIR / f"feature_extraction{ext}"

    need_compile = (
        not lib_path.exists()
        or C_SRC.stat().st_mtime > lib_path.stat().st_mtime
    )

    if need_compile:
        log.info("Compiling %s -> %s", C_SRC.name, lib_path.name)
        cmd = ["gcc", "-shared", "-fPIC", "-O2", "-o", str(lib_path), str(C_SRC), "-lm"]
        try:
            subprocess.check_call(cmd, stderr=subprocess.STDOUT)
        except subprocess.CalledProcessError as e:
            log.error("Compilation failed: %s", e)
            sys.exit(1)
        log.info("Compilation successful.")
    else:
        log.info("Shared library up to date: %s", lib_path.name)

    lib = ctypes.CDLL(str(lib_path))
    lib.extractFeatures.argtypes = [
        ctypes.POINTER(ctypes.c_double),
        ctypes.c_int,
        ctypes.POINTER(ctypes.c_double),
    ]
    lib.extractFeatures.restype = None
    return lib


# Data Loading


def load_data() -> pd.DataFrame:
    """Load and concatenate all *_labeled.csv files from the data directory."""
    csv_files = sorted(DATA_DIR.glob("*_labeled.csv"))
    if not csv_files:
        log.error("No labeled CSV files found in %s", DATA_DIR)
        sys.exit(1)

    frames = []
    for path in csv_files:
        log.info("Loading %s", path.name)
        frames.append(pd.read_csv(path))

    data = pd.concat(frames, ignore_index=True)
    log.info("Loaded %d rows from %d file(s).", len(data), len(csv_files))

    data = data.dropna(subset=["label"])
    data["label"] = data["label"].astype(int)
    log.info("After dropping unlabeled rows: %d rows.", len(data))

    for lbl, cnt in data["label"].value_counts().sort_index().items():
        log.info("  Class %d (%s): %d rows", lbl, LABEL_MAP.get(lbl, "?"), cnt)

    return data


# Feature Extraction


def _parse_data_column(raw_str: str) -> np.ndarray | None:
    """Parse a comma-separated Data string into a float64 numpy array."""
    try:
        arr = np.fromstring(str(raw_str), sep=",", dtype=np.float64)
        return arr if len(arr) > 0 else None
    except (ValueError, TypeError):
        return None


def extract_features(df: pd.DataFrame, lib: ctypes.CDLL) -> tuple[np.ndarray, np.ndarray]:
    """
    Extract features for every row using the C shared library.

    Returns
    -------
    X : ndarray of shape (n_valid, FEATURE_COUNT)
    valid_mask : boolean ndarray of shape (n_rows,)
    """
    n_rows = len(df)
    X = np.empty((n_rows, FEATURE_COUNT), dtype=np.float64)
    valid_mask = np.ones(n_rows, dtype=bool)
    c_features = (ctypes.c_double * C_BUFFER_SIZE)()

    log.info("Extracting features for %d rows ...", n_rows)

    # Detect data size from the first valid row
    data_size: int | None = None
    for raw in df["Data"]:
        parsed = _parse_data_column(raw)
        if parsed is not None:
            data_size = len(parsed)
            log.info("Detected data size: %d samples per row", data_size)
            break

    if data_size is None:
        log.error("No valid data found in any row.")
        return X, valid_mask

    checkpoints = {int(n_rows * p) for p in (0.25, 0.5, 0.75)}

    for idx, raw in enumerate(df["Data"]):
        if idx in checkpoints:
            log.info("  Progress: %d / %d rows (%.0f%%)", idx, n_rows, 100.0 * idx / n_rows)

        values = _parse_data_column(raw)
        if values is None or len(values) != data_size:
            if values is not None:
                log.warning(
                    "Row %d: data size mismatch (%d vs %d) – skipping.",
                    idx, len(values), data_size,
                )
            else:
                log.warning("Row %d: invalid data – skipping.", idx)
            valid_mask[idx] = False
            continue

        c_data = values.ctypes.data_as(ctypes.POINTER(ctypes.c_double))
        lib.extractFeatures(c_data, data_size, c_features)
        X[idx] = list(c_features[:FEATURE_COUNT])

    n_invalid = (~valid_mask).sum()
    if n_invalid:
        log.warning("Dropped %d invalid rows.", n_invalid)
    log.info("Feature extraction complete. Valid rows: %d", valid_mask.sum())

    return X[valid_mask], valid_mask


# Model Training


def train_models(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
) -> tuple:
    """
    Train every classifier in SEARCH_GRIDS using RandomizedSearchCV.

    Selection metric: Cohen Kappa Score on the held-out test set.

    Returns
    -------
    best_model, best_name, results_dict
    """
    kappa_scorer = make_scorer(cohen_kappa_score)

    best_score = -1.0
    best_name: str | None = None
    best_model = None
    results: dict = {}

    for name, cfg in SEARCH_GRIDS.items():
        log.info("Training %s ...", name)

        grid_size = int(np.prod([len(v) for v in cfg["params"].values()]))
        n_iter = min(30, grid_size)

        search = RandomizedSearchCV(
            cfg["model"],
            cfg["params"],
            n_iter=n_iter,
            scoring=kappa_scorer,
            cv=5,
            n_jobs=-1,
            random_state=42,
            verbose=0,
        )
        search.fit(X_train, y_train)

        y_pred = search.predict(X_test)
        test_kappa = cohen_kappa_score(y_test, y_pred)

        results[name] = {
            "best_params": search.best_params_,
            "cv_kappa":    search.best_score_,
            "test_kappa":  test_kappa,
            "model":       search.best_estimator_,
        }

        log.info("  Best params : %s", search.best_params_)
        log.info("  CV  Kappa   : %.4f", search.best_score_)
        log.info("  Test Kappa  : %.4f", test_kappa)

        if test_kappa > best_score:
            best_score = test_kappa
            best_name  = name
            best_model = search.best_estimator_

    log.info("Best model: %s  (Test Kappa = %.4f)", best_name, best_score)
    return best_model, best_name, results


# Evaluation


def evaluate_model(model, X_test: np.ndarray, y_test: np.ndarray, model_name: str) -> None:
    """Print a classification report and confusion matrix for the model."""
    y_pred   = model.predict(X_test)
    classes  = sorted(np.unique(np.concatenate([y_test, y_pred])))
    names    = [LABEL_MAP.get(c, str(c)) for c in classes]

    print("\n" + "=" * 60)
    print(f"  Classification Report – {model_name}")
    print("=" * 60)
    print(classification_report(y_test, y_pred, labels=classes, target_names=names))

    print("Confusion Matrix:")
    cm     = confusion_matrix(y_test, y_pred, labels=classes)
    header = "        " + "  ".join(f"{LABEL_MAP.get(c, str(c)):>7s}" for c in classes)
    print(header)
    for i, row in enumerate(cm):
        row_str = "  ".join(f"{v:7d}" for v in row)
        print(f"{LABEL_MAP.get(classes[i], str(classes[i])):>7s}  {row_str}")

    kappa = cohen_kappa_score(y_test, y_pred)
    print(f"\nCohen Kappa Score: {kappa:.4f}")
    print("=" * 60 + "\n")


# Main


def main() -> None:
    log.info("NEUROWAKE – Sleep Stage Classification Pipeline")

    lib = compile_c_library()

    df = load_data()

    X, valid_mask = extract_features(df, lib)
    y = df["label"].values[valid_mask]

    log.info("Feature matrix: %s  |  Label vector: %s", X.shape, y.shape)
    log.info(
        "Class distribution: %s",
        {LABEL_MAP.get(k, k): int(v) for k, v in zip(*np.unique(y, return_counts=True))},
    )

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y,
    )
    log.info("Train: %d rows  |  Test: %d rows", len(X_train), len(X_test))

    best_model, best_name, results = train_models(X_train, y_train, X_test, y_test)

    evaluate_model(best_model, X_test, y_test, best_name)

    model_exporter.save_models(results, output_dir=BASE_DIR / "models")

    log.info("Pipeline complete.")


if __name__ == "__main__":
    main()

