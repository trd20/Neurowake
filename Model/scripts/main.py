#!/usr/bin/env python3
"""
NEUROWAKE – Sleep Stage Classification Pipeline
================================================
Classifies sleep stages from raw signal data:
    0 = Awake, 1 = Light Sleep, 2 = Deep Sleep, 3 = REM Sleep

Steps:
  1. Compile feature_extraction.c → shared library
  2. Load all labeled CSVs from data/
  3. Extract 31 features per row via C library (ctypes)
  4. Train/test split (80/20)
  5. Train RF, Gradient Boosting with RandomizedSearchCV (Cohen Kappa)
  6. Evaluate best model (report + confusion matrix)
  7. Export best model to .c / .h for microcontroller deployment
"""

# Standard Library Imports

import os
import sys
import glob
import logging
import platform
import ctypes
import subprocess
import warnings
import pickle

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, RandomizedSearchCV
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    cohen_kappa_score,
    make_scorer,
)

# Try to import XGBoost
try:
    import xgboost as xgb
    XGBOOST_AVAILABLE = True
except ImportError:
    XGBOOST_AVAILABLE = False

warnings.filterwarnings("ignore", category=FutureWarning)

# ── Logging ──────────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("neurowake")

# ── Constants ────────────────────────────────────────────────────────────────

# Note: DATA_SIZE is detected from the actual CSV data
# The C function is designed for 1500 points but will work with any length
FEATURE_COUNT = 31  # features[0..30] written by the C function
C_BUFFER_SIZE = 32  # FEATURE_COUNT macro in the C source

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
C_SRC = os.path.join(BASE_DIR, "feature_extraction.c")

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

# ── Compile C Library ────────────────────────────────────────────────────────


def compile_c_library() -> ctypes.CDLL:
    """Compile feature_extraction.c into a shared library and load it via ctypes."""
    system = platform.system()
    ext = ".dll" if system == "Windows" else ".so"
    lib_path = os.path.join(BASE_DIR, f"feature_extraction{ext}")

    need_compile = (
        not os.path.exists(lib_path)
        or os.path.getmtime(C_SRC) > os.path.getmtime(lib_path)
    )

    if need_compile:
        log.info("Compiling %s → %s", os.path.basename(C_SRC), os.path.basename(lib_path))
        cmd = ["gcc", "-shared", "-fPIC", "-O2", "-o", lib_path, C_SRC, "-lm"]
        try:
            subprocess.check_call(cmd, stderr=subprocess.STDOUT)
        except subprocess.CalledProcessError as e:
            log.error("Compilation failed: %s", e)
            sys.exit(1)
        log.info("Compilation successful.")
    else:
        log.info("Shared library up to date: %s", os.path.basename(lib_path))

    lib = ctypes.CDLL(lib_path)

    # void extractFeatures(double *data, int n, double *features)
    lib.extractFeatures.argtypes = [
        ctypes.POINTER(ctypes.c_double),  # data
        ctypes.c_int,                     # n
        ctypes.POINTER(ctypes.c_double),  # features
    ]
    lib.extractFeatures.restype = None
    return lib


# ── Data Loading ─────────────────────────────────────────────────────────────


def load_data() -> pd.DataFrame:
    """Load and concatenate all *_labeled.csv files from the data/ folder."""
    csv_files = sorted(glob.glob(os.path.join(DATA_DIR, "*_labeled.csv")))
    if not csv_files:
        log.error("No labeled CSV files found in %s", DATA_DIR)
        sys.exit(1)

    frames = []
    for path in csv_files:
        log.info("Loading %s", os.path.basename(path))
        df = pd.read_csv(path)
        frames.append(df)

    data = pd.concat(frames, ignore_index=True)
    log.info("Loaded %d rows from %d file(s).", len(data), len(csv_files))

    # Drop rows with missing labels
    data = data.dropna(subset=["label"])
    data["label"] = data["label"].astype(int)
    log.info("After dropping unlabeled rows: %d rows.", len(data))

    # Log class distribution
    dist = data["label"].value_counts().sort_index()
    for lbl, cnt in dist.items():
        log.info("  Class %d (%s): %d rows", lbl, LABEL_MAP.get(lbl, "?"), cnt)

    return data


# ── Feature Extraction ───────────────────────────────────────────────────────


def _parse_data_column(raw_str: str) -> np.ndarray | None:
    """Parse the comma-separated Data string into a float64 numpy array."""
    try:
        arr = np.fromstring(str(raw_str), sep=",", dtype=np.float64)
        # Accept any non-empty array (flexible data size)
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

    # Pre-allocate reusable C buffer for features
    CDoubleArray_Feat = ctypes.c_double * C_BUFFER_SIZE
    c_features = CDoubleArray_Feat()

    log.info("Extracting features for %d rows ...", n_rows)
    
    # Auto-detect data size from first valid row
    data_size = None
    for idx in range(n_rows):
        values = _parse_data_column(df.iloc[idx]["Data"])
        if values is not None:
            data_size = len(values)
            log.info("Detected data size: %d samples per row", data_size)
            break
    
    if data_size is None:
        log.error("No valid data found in any row!")
        return X, valid_mask
    
    for idx in range(n_rows):
        if idx % 500 == 0 and idx > 0:
            log.info("  ... processed %d / %d rows (%.0f%%)", idx, n_rows, 100.0 * idx / n_rows)

        values = _parse_data_column(df.iloc[idx]["Data"])
        if values is None or len(values) != data_size:
            if values is not None:
                log.warning("Row %d: data size mismatch (%d vs %d) – marking for removal.", 
                           idx, len(values), data_size)
            else:
                log.warning("Row %d: invalid data – marking for removal.", idx)
            valid_mask[idx] = False
            continue

        # Zero-copy pointer cast from numpy → ctypes
        c_data = values.ctypes.data_as(ctypes.POINTER(ctypes.c_double))

        # Call C function with actual data size
        lib.extractFeatures(c_data, data_size, c_features)

        # Copy C output into numpy row
        for j in range(FEATURE_COUNT):
            X[idx, j] = c_features[j]

    n_invalid = (~valid_mask).sum()
    if n_invalid:
        log.warning("Dropping %d invalid rows.", n_invalid)

    log.info("Feature extraction complete. Valid rows: %d", valid_mask.sum())
    return X[valid_mask], valid_mask


# ── Model Training ───────────────────────────────────────────────────────────


def train_models(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
) -> tuple:
    """
    Train multiple classifiers with hyperparameter search.
    Selection metric: Cohen Kappa Score.

    Returns
    -------
    best_model, best_name, results_dict
    """
    kappa_scorer = make_scorer(cohen_kappa_score)

    classifiers = {
        "RandomForest": {
            "model": RandomForestClassifier(random_state=42, n_jobs=-1),
            "params": {
                "n_estimators": [100, 200, 300],
                "max_depth": [None, 10, 20, 30],
                "min_samples_split": [2, 5, 10],
                "min_samples_leaf": [1, 2, 4],
            },
        },
        "GradientBoosting": {
            "model": GradientBoostingClassifier(random_state=42),
            "params": {
                "n_estimators": [100, 200, 300],
                "learning_rate": [0.01, 0.05, 0.1, 0.2],
                "max_depth": [3, 5, 7],
                "min_samples_split": [2, 5],
                "subsample": [0.8, 1.0],
            },
        },
    }
    
    # Add XGBoost if available
    if XGBOOST_AVAILABLE:
        classifiers["XGBoost"] = {
            "model": xgb.XGBClassifier(
                random_state=42,
                n_jobs=-1,
                objective='multi:softprob',
                eval_metric='mlogloss',
                use_label_encoder=False,
                tree_method='hist',
            ),
            "params": {
                "n_estimators": [100, 200, 300],
                "max_depth": [3, 5, 7, 9],
                "learning_rate": [0.01, 0.05, 0.1, 0.2],
                "subsample": [0.8, 0.9, 1.0],
                "colsample_bytree": [0.8, 0.9, 1.0],
                "gamma": [0, 0.1, 0.2],
            },
        }
    else:
        log.warning("XGBoost not installed. Install with: pip install xgboost")

    best_score = -1.0
    best_name = None
    best_model = None
    results = {}

    for name, cfg in classifiers.items():
        log.info("━" * 50)
        log.info("Training %s ...", name)

        # Cap n_iter to the total parameter grid size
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

        # Evaluate on held-out test set
        y_pred = search.predict(X_test)
        test_kappa = cohen_kappa_score(y_test, y_pred)

        results[name] = {
            "best_params": search.best_params_,
            "cv_kappa": search.best_score_,
            "test_kappa": test_kappa,
            "model": search.best_estimator_,
        }

        log.info("  Best params : %s", search.best_params_)
        log.info("  CV  Kappa   : %.4f", search.best_score_)
        log.info("  Test Kappa  : %.4f", test_kappa)

        if test_kappa > best_score:
            best_score = test_kappa
            best_name = name
            best_model = search.best_estimator_

    log.info("━" * 50)
    log.info("★ Best model: %s  (Test Kappa = %.4f)", best_name, best_score)
    log.info("━" * 50)

    return best_model, best_name, results


# ── Evaluation ───────────────────────────────────────────────────────────────


def evaluate_model(model, X_test: np.ndarray, y_test: np.ndarray, model_name: str):
    """Print the classification report and confusion matrix for the model."""
    y_pred = model.predict(X_test)
    classes = sorted(np.unique(np.concatenate([y_test, y_pred])))
    target_names = [LABEL_MAP.get(c, str(c)) for c in classes]

    print("\n" + "=" * 60)
    print(f"  Classification Report – {model_name}")
    print("=" * 60)
    print(classification_report(y_test, y_pred, labels=classes, target_names=target_names))

    print("Confusion Matrix:")
    cm = confusion_matrix(y_test, y_pred, labels=classes)
    # Pretty-print with label headers
    header = "        " + "  ".join(f"{LABEL_MAP.get(c, str(c)):>7s}" for c in classes)
    print(header)
    for i, row in enumerate(cm):
        row_str = "  ".join(f"{v:7d}" for v in row)
        print(f"{LABEL_MAP.get(classes[i], str(classes[i])):>7s}  {row_str}")

    kappa = cohen_kappa_score(y_test, y_pred)
    print(f"\nCohen Kappa Score: {kappa:.4f}")
    print("=" * 60 + "\n")


# ── Export to C Code ─────────────────────────────────────────────────────────


def export_to_c(model, model_name: str, all_results: dict):
    """
    Convert the trained model to C source files (.c / .h)
    for microcontroller deployment using m2cgen.
    
    Also saves pickle backups of all models.
    """
    models_dir = os.path.join(BASE_DIR, "models")
    os.makedirs(models_dir, exist_ok=True)
    
    # Save all trained models as pickle
    for name, result in all_results.items():
        pkl_path = os.path.join(models_dir, f"{name.lower()}_model.pkl")
        with open(pkl_path, "wb") as f:
            pickle.dump(result["model"], f)
        log.info("Saved %s → %s", name, os.path.basename(pkl_path))
        
        # Save XGBoost as JSON for C API deployment
        if name == "XGBoost" and XGBOOST_AVAILABLE:
            json_path = os.path.join(models_dir, "xgboost_model.json")
            result["model"].save_model(json_path)
            log.info("Saved %s JSON → %s", name, os.path.basename(json_path))
    
    # Try m2cgen export for supported models
    try:
        import m2cgen as m2c
    except ImportError:
        log.info("Installing m2cgen ...")
        subprocess.check_call(
            [sys.executable, "-m", "pip", "install", "m2cgen"],
            stdout=subprocess.DEVNULL,
        )
        import m2cgen as m2c

    log.info("Attempting C export for %s via m2cgen ...", model_name)
    
    try:
        c_code = m2c.export_to_c(model)
        
        c_path = os.path.join(BASE_DIR, "sleep_model.c")
        with open(c_path, "w") as f:
            f.write(
                "// ──────────────────────────────────────────────────────────\n"
                "// Auto-generated sleep stage classification model\n"
                f"// Model : {model_name}\n"
                f"// Input : array of {FEATURE_COUNT} extracted features\n"
                "// Output: class scores (argmax → predicted sleep stage)\n"
                "//   0 = Awake, 1 = Light, 2 = Deep, 3 = REM\n"
                "// ──────────────────────────────────────────────────────────\n\n"
                '#include "sleep_model.h"\n\n'
            )
            f.write(c_code)
            f.write("\n")

        h_path = os.path.join(BASE_DIR, "sleep_model.h")
        with open(h_path, "w") as f:
            f.write(
                "#ifndef SLEEP_MODEL_H\n"
                "#define SLEEP_MODEL_H\n\n"
                f"#define NUM_FEATURES {FEATURE_COUNT}\n"
                f"#define NUM_CLASSES  {len(LABEL_MAP)}\n\n"
                "// Predict sleep stage from extracted features.\n"
                "// For multi-class models the function writes NUM_CLASSES scores\n"
                "// into *output; use argmax to obtain the predicted label.\n"
                "void score(double *input, double *output);\n\n"
                "#endif // SLEEP_MODEL_H\n"
            )

        log.info("✓ C export successful → %s, %s", os.path.basename(c_path), os.path.basename(h_path))
        
    except NotImplementedError:
        log.warning("⚠ m2cgen doesn't support %s - use pickle or JSON models", model_name)
    except Exception as e:
        log.error("C export failed: %s", e)


# ── Main ─────────────────────────────────────────────────────────────────────


def main():
    log.info("=" * 60)
    log.info("  NEUROWAKE – Sleep Stage Classification Pipeline")
    log.info("=" * 60)

    # 1. Compile C library
    lib = compile_c_library()

    # 2. Load data
    df = load_data()

    # 3. Extract features
    X, valid_mask = extract_features(df, lib)
    y = df["label"].values[valid_mask]

    log.info("Feature matrix : %s", X.shape)
    log.info("Label vector   : %s", y.shape)
    log.info("Class distribution: %s",
             {LABEL_MAP.get(k, k): int(v) for k, v in zip(*np.unique(y, return_counts=True))})

    # 4. Train / Test split (80/20, stratified)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y,
    )
    log.info("Train size: %d | Test size: %d", len(X_train), len(X_test))

    # 5. Train models & select best by Cohen Kappa
    best_model, best_name, results = train_models(X_train, y_train, X_test, y_test)

    # 6. Evaluate best model
    evaluate_model(best_model, X_test, y_test, best_name)

    # 7. Export best model to C for microcontroller
    export_to_c(best_model, best_name, results)

    log.info("Pipeline complete. ✓")


if __name__ == "__main__":
    main()

