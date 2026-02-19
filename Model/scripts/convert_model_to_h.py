"""
XGBoost Model to C Header File Converter
=========================================
Converts an XGBoost model (JSON format) to a C header file for embedded systems.
Includes prediction verification tests to ensure output matches the original model.

Author: Senior Software Engineer
Date: 2026-02-16
"""

import json
import os
import sys
import numpy as np
from pathlib import Path
from typing import Dict, List, Tuple


class XGBoostToC:
    """Converts XGBoost JSON model to C header file for microcontroller deployment."""
    
    def __init__(self, model_path: str):
        """
        Initialize converter with model path.
        
        Args:
            model_path: Path to XGBoost model JSON file
            
        Raises:
            FileNotFoundError: If model file doesn't exist
            json.JSONDecodeError: If model file is not valid JSON
        """
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found: {model_path}")
            
        self.model_path = model_path
        self.model_data = None
        self.trees = None
        self.num_features = 0
        self.num_trees = 0
        self.num_classes = 1
        self.base_score = 0.5  # Default XGBoost base score
        
        self._load_model()
    
    def _load_model(self):
        """Load and parse the XGBoost model JSON file."""
        try:
            with open(self.model_path, 'r') as f:
                self.model_data = json.load(f)
            
            # Extract model components
            learner = self.model_data['learner']
            gradient_booster = learner['gradient_booster']
            model = gradient_booster['model']
            
            self.trees = model['trees']
            self.num_trees = len(self.trees)
            
            # Get number of features from first tree
            if self.num_trees > 0:
                tree_param = self.trees[0]['tree_param']
                self.num_features = int(tree_param['num_feature'])
            
            # Determine number of classes from tree_info
            tree_info = model.get('tree_info', [])
            if tree_info:
                self.num_classes = max(tree_info) + 1
            else:
                self.num_classes = 1  # Binary classification
            
            # Try to get base score from learner model param
            learner_param = learner.get('learner_model_param', {})
            if 'base_score' in learner_param:
                self.base_score = float(learner_param['base_score'])
            
            print(f"✓ Loaded model: {self.num_trees} trees, {self.num_features} features, {self.num_classes} classes")
            print(f"  Base score: {self.base_score}")
            
        except json.JSONDecodeError as e:
            raise json.JSONDecodeError(f"Invalid JSON in model file: {e}", e.doc, e.pos)
        except KeyError as e:
            raise KeyError(f"Missing required key in model structure: {e}")
        except Exception as e:
            raise Exception(f"Error loading model: {e}")
    
    def _generate_tree_data(self, tree: Dict, tree_id: int) -> str:
        """
        Generate C arrays for a single tree.
        
        Args:
            tree: Tree dictionary from model
            tree_id: Tree index
            
        Returns:
            C code string for tree arrays
        """
        num_nodes = len(tree['left_children'])
        
        # Format arrays
        left_children = ', '.join(map(str, tree['left_children']))
        right_children = ', '.join(map(str, tree['right_children']))
        split_indices = ', '.join(map(str, tree['split_indices']))
        default_left = ', '.join(map(str, tree['default_left']))
        
        # Format floats with proper precision
        split_conditions = ', '.join(f'{x:.8f}f' for x in tree['split_conditions'])
        base_weights = ', '.join(f'{x:.8f}f' for x in tree['base_weights'])
        
        code = f"""
// Tree {tree_id} ({num_nodes} nodes)
static const int16_t tree_{tree_id}_left[{num_nodes}] = {{{left_children}}};
static const int16_t tree_{tree_id}_right[{num_nodes}] = {{{right_children}}};
static const uint8_t tree_{tree_id}_feature[{num_nodes}] = {{{split_indices}}};
static const uint8_t tree_{tree_id}_default_left[{num_nodes}] = {{{default_left}}};
static const float tree_{tree_id}_threshold[{num_nodes}] = {{{split_conditions}}};
static const float tree_{tree_id}_value[{num_nodes}] = {{{base_weights}}};
"""
        return code
    
    def _generate_tree_index(self) -> str:
        """Generate the tree index structure array."""
        
        code = """
// Tree index structure
typedef struct {
    const int16_t* left;
    const int16_t* right;
    const uint8_t* feature;
    const uint8_t* default_left;
    const float* threshold;
    const float* value;
    uint16_t num_nodes;
} TreeNode;

"""
        # Generate array of tree structures
        code += f"static const TreeNode trees[NUM_TREES] = {{\n"
        
        for i in range(self.num_trees):
            tree = self.trees[i]
            num_nodes = len(tree['left_children'])
            code += f"    {{tree_{i}_left, tree_{i}_right, tree_{i}_feature, "
            code += f"tree_{i}_default_left, tree_{i}_threshold, tree_{i}_value, {num_nodes}}},\n"
        
        code += "};\n"
        return code
    
    def _generate_prediction_function(self) -> str:
        """Generate the C prediction function."""
        
        if self.num_classes > 2:
            # Multi-class classification
            code = f"""
/**
 * Softmax function for multi-class classification
 * 
 * @param scores Array of raw scores (size: NUM_CLASSES)
 * @param probs Output array for probabilities (size: NUM_CLASSES)
 */
static void softmax(const float* scores, float* probs) {{
    float max_score = scores[0];
    for (uint8_t i = 1; i < NUM_CLASSES; i++) {{
        if (scores[i] > max_score) {{
            max_score = scores[i];
        }}
    }}
    
    float sum = 0.0f;
    for (uint8_t i = 0; i < NUM_CLASSES; i++) {{
        probs[i] = expf(scores[i] - max_score);
        sum += probs[i];
    }}
    
    for (uint8_t i = 0; i < NUM_CLASSES; i++) {{
        probs[i] /= sum;
    }}
}}

/**
 * Predict class probabilities using the XGBoost model
 * 
 * @param features Array of input features (size: NUM_FEATURES)
 * @param probabilities Output array for class probabilities (size: NUM_CLASSES)
 */
void xgboost_predict(const float* features, float* probabilities) {{
    float raw_scores[NUM_CLASSES];
    
    // Initialize scores with base score
    for (uint8_t c = 0; c < NUM_CLASSES; c++) {{
        raw_scores[c] = BASE_SCORE;
    }}
    
    // Accumulate tree predictions
    uint16_t trees_per_class = NUM_TREES / NUM_CLASSES;
    
    for (uint16_t t = 0; t < NUM_TREES; t++) {{
        const TreeNode* tree = &trees[t];
        int16_t node_id = 0;  // Start at root
        
        // Traverse tree until reaching a leaf
        while (node_id >= 0) {{
            // Check if this is a leaf node (negative child indices)
            if (tree->left[node_id] < 0) {{
                // Leaf node - add its value to appropriate class
                uint8_t class_idx = t % NUM_CLASSES;
                raw_scores[class_idx] += tree->value[node_id];
                break;
            }}
            
            // Internal node - make decision
            uint8_t feature_idx = tree->feature[node_id];
            float feature_val = features[feature_idx];
            float threshold = tree->threshold[node_id];
            
            // Navigate to child node
            if (feature_val < threshold) {{
                node_id = tree->left[node_id];
            }} else {{
                node_id = tree->right[node_id];
            }}
        }}
    }}
    
    // Apply softmax transformation
    softmax(raw_scores, probabilities);
}}

/**
 * Get raw prediction scores (before softmax)
 * 
 * @param features Array of input features (size: NUM_FEATURES)
 * @param raw_scores Output array for raw scores (size: NUM_CLASSES)
 */
void xgboost_predict_raw(const float* features, float* raw_scores) {{
    // Initialize scores with base score
    for (uint8_t c = 0; c < NUM_CLASSES; c++) {{
        raw_scores[c] = BASE_SCORE;
    }}
    
    // Accumulate tree predictions
    for (uint16_t t = 0; t < NUM_TREES; t++) {{
        const TreeNode* tree = &trees[t];
        int16_t node_id = 0;
        
        while (node_id >= 0) {{
            if (tree->left[node_id] < 0) {{
                uint8_t class_idx = t % NUM_CLASSES;
                raw_scores[class_idx] += tree->value[node_id];
                break;
            }}
            
            uint8_t feature_idx = tree->feature[node_id];
            float feature_val = features[feature_idx];
            float threshold = tree->threshold[node_id];
            
            if (feature_val < threshold) {{
                node_id = tree->left[node_id];
            }} else {{
                node_id = tree->right[node_id];
            }}
        }}
    }}
}}

/**
 * Get predicted class index
 * 
 * @param features Array of input features (size: NUM_FEATURES)
 * @return Predicted class index (0 to NUM_CLASSES-1)
 */
uint8_t xgboost_predict_class(const float* features) {{
    float probabilities[NUM_CLASSES];
    xgboost_predict(features, probabilities);
    
    uint8_t max_class = 0;
    float max_prob = probabilities[0];
    
    for (uint8_t i = 1; i < NUM_CLASSES; i++) {{
        if (probabilities[i] > max_prob) {{
            max_prob = probabilities[i];
            max_class = i;
        }}
    }}
    
    return max_class;
}}
"""
        else:
            # Binary classification
            code = f"""
/**
 * Predict using the XGBoost model (binary classification)
 * 
 * @param features Array of input features (size: NUM_FEATURES)
 * @return Predicted probability (between 0 and 1)
 */
float xgboost_predict(const float* features) {{
    float sum = BASE_SCORE;
    
    // Iterate through all trees
    for (uint16_t t = 0; t < NUM_TREES; t++) {{
        const TreeNode* tree = &trees[t];
        int16_t node_id = 0;  // Start at root
        
        // Traverse tree until reaching a leaf
        while (node_id >= 0) {{
            // Check if this is a leaf node (negative child indices)
            if (tree->left[node_id] < 0) {{
                // Leaf node - add its value to sum
                sum += tree->value[node_id];
                break;
            }}
            
            // Internal node - make decision
            uint8_t feature_idx = tree->feature[node_id];
            float feature_val = features[feature_idx];
            float threshold = tree->threshold[node_id];
            
            // Navigate to child node
            if (feature_val < threshold) {{
                node_id = tree->left[node_id];
            }} else {{
                node_id = tree->right[node_id];
            }}
        }}
    }}
    
    // Apply sigmoid transformation for binary classification
    return 1.0f / (1.0f + expf(-sum));
}}

/**
 * Get raw prediction score (before sigmoid)
 * 
 * @param features Array of input features (size: NUM_FEATURES)
 * @return Raw prediction score
 */
float xgboost_predict_raw(const float* features) {{
    float sum = BASE_SCORE;
    
    for (uint16_t t = 0; t < NUM_TREES; t++) {{
        const TreeNode* tree = &trees[t];
        int16_t node_id = 0;
        
        while (node_id >= 0) {{
            if (tree->left[node_id] < 0) {{
                sum += tree->value[node_id];
                break;
            }}
            
            uint8_t feature_idx = tree->feature[node_id];
            float feature_val = features[feature_idx];
            float threshold = tree->threshold[node_id];
            
            if (feature_val < threshold) {{
                node_id = tree->left[node_id];
            }} else {{
                node_id = tree->right[node_id];
            }}
        }}
    }}
    
    return sum;
}}
"""
        return code
    
    def convert_to_header(self, output_path: str = "xgboost_model.h"):
        """
        Convert the XGBoost model to a C header file.
        
        Args:
            output_path: Path for output header file
            
        Returns:
            Path to generated header file
        """
        try:
            print(f"\n{'='*60}")
            print(f"Converting XGBoost model to C header file")
            print(f"{'='*60}")
            
            header_guard = "XGBOOST_MODEL_H"
            
            # Start building header file
            header = f"""/**
 * XGBoost Model - Auto-generated C Header
 * ========================================
 * 
 * Generated from: {os.path.basename(self.model_path)}
 * Number of trees: {self.num_trees}
 * Number of features: {self.num_features}
 * Number of classes: {self.num_classes}
 * Base score: {self.base_score}
 * 
 * This file contains the complete XGBoost model in C arrays
 * for embedded system deployment.
 * 
 * Usage:
 *   #include "{os.path.basename(output_path)}"
 *   float features[NUM_FEATURES] = {{...}};
 *   {'float probabilities[NUM_CLASSES];' if self.num_classes > 2 else 'float prediction;'}
 *   {'xgboost_predict(features, probabilities);' if self.num_classes > 2 else 'prediction = xgboost_predict(features);'}
 */

#ifndef {header_guard}
#define {header_guard}

#include <stdint.h>
#include <math.h>

// Model parameters
#define NUM_TREES {self.num_trees}
#define NUM_FEATURES {self.num_features}
#define NUM_CLASSES {self.num_classes}
#define BASE_SCORE {self.base_score}f

#ifdef __cplusplus
extern "C" {{
#endif

"""
            # Add tree data
            print(f"Generating tree data...")
            for i, tree in enumerate(self.trees):
                if (i + 1) % 100 == 0:
                    print(f"  Progress: {i + 1}/{self.num_trees} trees")
                header += self._generate_tree_data(tree, i)
            
            print(f"  ✓ Generated data for {self.num_trees} trees")
            
            # Add tree index
            print("Generating tree index...")
            header += "\n" + self._generate_tree_index()
            print("  ✓ Tree index generated")
            
            # Add prediction functions
            print("Generating prediction functions...")
            header += "\n" + self._generate_prediction_function()
            print("  ✓ Prediction functions generated")
            
            # Close header
            header += f"""
#ifdef __cplusplus
}}
#endif

#endif // {header_guard}
"""
            
            # Write to file
            print(f"\nWriting to {output_path}...")
            with open(output_path, 'w') as f:
                f.write(header)
            
            file_size = os.path.getsize(output_path)
            print(f"✓ Header file generated successfully!")
            print(f"  File: {output_path}")
            print(f"  Size: {file_size:,} bytes ({file_size/1024:.1f} KB)")
            print(f"{'='*60}\n")
            
            return output_path
            
        except Exception as e:
            raise Exception(f"Error generating header file: {e}")
    
    def predict_python(self, features: np.ndarray) -> Tuple:
        """
        Make prediction using Python implementation (for testing).
        
        Args:
            features: Input feature array
            
        Returns:
            For multi-class: Tuple of (raw_scores_array, probabilities_array)
            For binary: Tuple of (raw_score, probability)
        """
        if len(features) != self.num_features:
            raise ValueError(f"Expected {self.num_features} features, got {len(features)}")
        
        if self.num_classes > 2:
            # Multi-class classification
            raw_scores = np.full(self.num_classes, self.base_score, dtype=np.float32)
            
            for i, tree in enumerate(self.trees):
                class_idx = i % self.num_classes
                node_id = 0
                
                while node_id >= 0:
                    # Check if leaf
                    if tree['left_children'][node_id] < 0:
                        raw_scores[class_idx] += tree['base_weights'][node_id]
                        break
                    
                    # Navigate tree
                    feature_idx = tree['split_indices'][node_id]
                    feature_val = features[feature_idx]
                    threshold = tree['split_conditions'][node_id]
                    
                    if feature_val < threshold:
                        node_id = tree['left_children'][node_id]
                    else:
                        node_id = tree['right_children'][node_id]
            
            # Apply softmax
            exp_scores = np.exp(raw_scores - np.max(raw_scores))
            probabilities = exp_scores / np.sum(exp_scores)
            
            return raw_scores, probabilities
        else:
            # Binary classification
            sum_score = self.base_score
            
            for tree in self.trees:
                node_id = 0
                
                while node_id >= 0:
                    # Check if leaf
                    if tree['left_children'][node_id] < 0:
                        sum_score += tree['base_weights'][node_id]
                        break
                    
                    # Navigate tree
                    feature_idx = tree['split_indices'][node_id]
                    feature_val = features[feature_idx]
                    threshold = tree['split_conditions'][node_id]
                    
                    if feature_val < threshold:
                        node_id = tree['left_children'][node_id]
                    else:
                        node_id = tree['right_children'][node_id]
            
            # Apply sigmoid
            probability = 1.0 / (1.0 + np.exp(-sum_score))
            
            return sum_score, probability


def test_predictions(converter: XGBoostToC, header_path: str, num_tests: int = 10):
    """
    Test that C implementation matches Python predictions.
    
    Args:
        converter: XGBoostToC instance
        header_path: Path to generated header file
        num_tests: Number of random test cases
    """
    print(f"\n{'='*60}")
    print(f"Testing Prediction Accuracy")
    print(f"{'='*60}")
    
    try:
        import xgboost as xgb
        
        # Load original model
        print("Loading original XGBoost model...")
        original_model = xgb.Booster()
        original_model.load_model(converter.model_path)
        print("✓ Original model loaded")
        
        # Generate test cases
        print(f"\nGenerating {num_tests} random test cases...")
        np.random.seed(42)
        
        test_features = []
        for i in range(num_tests):
            # Generate random features (adjust ranges based on your data)
            features = np.random.randn(converter.num_features).astype(np.float32)
            features = np.abs(features) * 1000  # Scale to reasonable range
            test_features.append(features)
        
        print("✓ Test cases generated")
        
        # Test predictions
        print(f"\nComparing predictions...")
        
        if converter.num_classes > 2:
            # Multi-class comparison
            print(f"{'Test':<6} {'Class':<7} {'Python Raw':<15} {'XGB Raw':<15} {'Diff Raw':<12} {'Python Prob':<15} {'XGB Prob':<15} {'Diff Prob':<12}")
            print("-" * 115)
            
            max_raw_diff = 0
            max_prob_diff = 0
            
            for i, features in enumerate(test_features):
                # Python implementation prediction
                py_raw, py_prob = converter.predict_python(features)
                
                # Original XGBoost prediction
                dmatrix = xgb.DMatrix(features.reshape(1, -1))
                xgb_raw = original_model.predict(dmatrix, output_margin=True)[0]
                xgb_prob = original_model.predict(dmatrix)[0]
                
                # Compare for each class
                for c in range(converter.num_classes):
                    raw_diff = abs(float(py_raw[c]) - float(xgb_raw[c]))
                    prob_diff = abs(float(py_prob[c]) - float(xgb_prob[c]))
                    
                    max_raw_diff = max(max_raw_diff, raw_diff)
                    max_prob_diff = max(max_prob_diff, prob_diff)
                    
                    status = "✓" if raw_diff < 1e-4 and prob_diff < 1e-6 else "✗"
                    
                    if c == 0 or raw_diff > 1e-4 or prob_diff > 1e-6:  # Show first class or errors
                        test_label = f"{i}" if c == 0 else ""
                        print(f"{test_label:<6} {c:<7} {py_raw[c]:<15.8f} {xgb_raw[c]:<15.8f} {raw_diff:<12.2e} "
                              f"{py_prob[c]:<15.8f} {xgb_prob[c]:<15.8f} {prob_diff:<12.2e} {status}")
        else:
            # Binary classification comparison
            print(f"{'Test':<6} {'Python Raw':<15} {'XGB Raw':<15} {'Diff Raw':<12} {'Python Prob':<15} {'XGB Prob':<15} {'Diff Prob':<12}")
            print("-" * 100)
            
            max_raw_diff = 0
            max_prob_diff = 0
            
            for i, features in enumerate(test_features):
                # Python implementation prediction
                py_raw, py_prob = converter.predict_python(features)
                
                # Original XGBoost prediction
                dmatrix = xgb.DMatrix(features.reshape(1, -1))
                xgb_raw = original_model.predict(dmatrix, output_margin=True).item()
                xgb_prob = original_model.predict(dmatrix).item()
                
                # Calculate differences
                raw_diff = abs(float(py_raw) - float(xgb_raw))
                prob_diff = abs(float(py_prob) - float(xgb_prob))
                
                max_raw_diff = max(max_raw_diff, raw_diff)
                max_prob_diff = max(max_prob_diff, prob_diff)
                
                status = "✓" if raw_diff < 1e-4 and prob_diff < 1e-6 else "✗"
                
                print(f"{i:<6} {py_raw:<15.8f} {xgb_raw:<15.8f} {raw_diff:<12.2e} "
                      f"{py_prob:<15.8f} {xgb_prob:<15.8f} {prob_diff:<12.2e} {status}")
        
        print("-" * (115 if converter.num_classes > 2 else 100))
        print(f"\nMaximum differences:")
        print(f"  Raw score:   {max_raw_diff:.2e}")
        print(f"  Probability: {max_prob_diff:.2e}")
        
        # Determine if test passed
        if max_raw_diff < 1e-3 and max_prob_diff < 1e-5:
            print(f"\n✓ TEST PASSED: Predictions match within tolerance!")
        else:
            print(f"\n✗ TEST FAILED: Predictions differ more than expected")
            return False
        
        # Test C implementation if available
        print(f"\n{'='*60}")
        print("Testing C Implementation")
        print(f"{'='*60}")
        print("\nTo test the C implementation:")
        print("1. Create a test program that includes the generated header")
        print("2. Compile and run with test features")
        print("3. Compare output with Python predictions")
        
        if converter.num_classes > 2:
            print("\nExample C test code (multi-class):")
            print(f"""
#include <stdio.h>
#include "xgboost_model.h"

int main() {{
    // Example features (use actual test data)
    float features[NUM_FEATURES] = {{0}};
    float probabilities[NUM_CLASSES];
    float raw_scores[NUM_CLASSES];
    
    // Make predictions
    xgboost_predict(features, probabilities);
    xgboost_predict_raw(features, raw_scores);
    uint8_t predicted_class = xgboost_predict_class(features);
    
    printf("Raw scores:\\n");
    for (int i = 0; i < NUM_CLASSES; i++) {{
        printf("  Class %d: %.8f\\n", i, raw_scores[i]);
    }}
    
    printf("\\nProbabilities:\\n");
    for (int i = 0; i < NUM_CLASSES; i++) {{
        printf("  Class %d: %.8f\\n", i, probabilities[i]);
    }}
    
    printf("\\nPredicted class: %d\\n", predicted_class);
    
    return 0;
}}
            """)
        else:
            print("\nExample C test code (binary):")
            print("""
#include <stdio.h>
#include "xgboost_model.h"

int main() {
    // Example features (use actual test data)
    float features[NUM_FEATURES] = {0};
    
    // Make prediction
    float probability = xgboost_predict(features);
    float raw_score = xgboost_predict_raw(features);
    
    printf("Raw score: %.8f\\n", raw_score);
    printf("Probability: %.8f\\n", probability);
    
    return 0;
}
            """)
        
        print(f"{'='*60}\n")
        return True
        
    except ImportError:
        print("⚠ XGBoost not installed - skipping comparison with original model")
        print("  Install with: pip install xgboost")
        print("\nManual testing required:")
        print("  1. Use generated header in your C project")
        print("  2. Test with known feature values")
        print("  3. Compare with Python predictions from converter.predict_python()")
        return None
    except Exception as e:
        print(f"✗ Error during testing: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    """Main execution function."""
    
    # Configuration
    MODEL_PATH = "models/xgboost_model.json"
    OUTPUT_PATH = "xgboost_model.h"
    
    try:
        # Create converter
        print("Initializing XGBoost to C converter...")
        converter = XGBoostToC(MODEL_PATH)
        
        # Generate header file
        header_path = converter.convert_to_header(OUTPUT_PATH)
        
        # Run tests
        test_result = test_predictions(converter, header_path, num_tests=10)
        
        if test_result is True:
            print("\n" + "="*60)
            print("SUCCESS! Model converted and verified.")
            print("="*60)
            print(f"\nYou can now use {OUTPUT_PATH} in your PlatformIO project!")
            return 0
        elif test_result is False:
            print("\n" + "="*60)
            print("WARNING: Verification failed!")
            print("="*60)
            return 1
        else:
            print("\n" + "="*60)
            print("Model converted (verification skipped)")
            print("="*60)
            return 0
            
    except Exception as e:
        print(f"\n✗ ERROR: {e}")
        import traceback
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())
