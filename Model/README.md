# Model Directory

## Purpose

This directory houses the machine learning pipeline responsible for **4-class sleep stage classification**:
- **Awake (0)**
- **Light (1)**
- **Deep (2)**
- **REM (3)**

## Feature Extraction

A high-performance C library (`feature_extraction.c`) extracts **31 time-domain and complexity features** from raw signals, enabling real-time inference on resource-constrained hardware. Key features include:
### Extracted Features

The following **31 time-domain and complexity features** are extracted from raw signals:

| **Category**                | **Feature**                          |
|-----------------------------|---------------------------------------|
| **Statistical Features**    | Mean                                 |
|                             | Median                               |
|                             | Variance                             |
|                             | Standard Deviation                   |
|                             | Minimum                              |
|                             | Maximum                              |
|                             | Range                                |
|                             | Interquartile Range (IQR)            |
|                             | Coefficient of Variation (CV)        |
|                             | Mean Absolute Deviation (MAD)        |
| **Shape and Distribution Features** | Skewness                     |
|                             | Kurtosis                             |
|                             | Root Sum of Squares (RSSQ)           |
|                             | Shape Factor                         |
|                             | Crest Factor                         |
|                             | Impulse Factor                       |
|                             | Margin Factor                        |
| **Signal Dynamics Features**| Zero Crossing Rate (ZRC)             |
|                             | Slope Sign Changes (SSC)             |
|                             | Willison Amplitude (WAMP)            |
|                             | Waveform Length                      |
| **Complexity and Fractal Features** | Katz Fractal Dimension (FD)  |
|                             | Log Energy Entropy                   |
|                             | Mean Teager Energy Operator (TEO)    |
| **Specialized Features**    | Log Detector                         |
|                             | V-Order (v=3)                        |
|                             | V-Order (v=4)                        |
|                             | Autocorrelation (Lag 1)              |
|                             | Mean Absolute Slope (MAS)            |
|                             | Mobility                             |
|                             | Complexity                           |

## Training Pipeline

The `main.py` script implements a complete **Scikit-learn/XGBoost workflow**, including:
- **Automated C-library compilation**.
- **Hyperparameter optimization** using `RandomizedSearchCV`, scored by Cohen’s Kappa.
- Support for **Random Forest**, **Gradient Boosting**, and **XGBoost** classifiers.

## Data Sources

Training utilizes **Neurowake beacon data**, validated against **Sleep2** (formerly NUKKUA) ground-truth labels.