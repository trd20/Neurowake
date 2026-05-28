"""
model_exporter.py
-----------------
Persists trained models to disk.

Supported formats:
  - Scikit-learn compatible models  →  pickle (.pkl)
  - XGBoost XGBClassifier           →  native JSON (.json)  +  pickle (.pkl)
"""

import logging
import pickle
from pathlib import Path

log = logging.getLogger("neurowake.exporter")

try:
    import xgboost as xgb
    _XGBOOST_AVAILABLE = True
except ImportError:
    _XGBOOST_AVAILABLE = False


def save_models(results: dict, output_dir: Path) -> None:
    """
    Write every trained model in *results* to *output_dir*.

    Parameters
    ----------
    results : dict
        Mapping of ``model_name -> {"model": estimator, ...}`` as returned
        by :func:`train_models`.
    output_dir : Path
        Destination directory; created automatically if it does not exist.
    """
    output_dir.mkdir(parents=True, exist_ok=True)

    for name, result in results.items():
        model = result["model"]

        # XGBoost: also save the native JSON format for C API / deployment
        if _XGBOOST_AVAILABLE and isinstance(model, xgb.XGBClassifier):
            json_path = output_dir / "xgboost_model.json"
            model.save_model(json_path)
            log.info("Saved %s JSON -> %s", name, json_path.name)

        pkl_path = output_dir / f"{name.lower()}_model.pkl"
        with open(pkl_path, "wb") as fh:
            pickle.dump(model, fh)
        log.info("Saved %s pickle -> %s", name, pkl_path.name)
