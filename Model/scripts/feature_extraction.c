// data is an array of 1500 data points 

#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <float.h>
#include <string.h>

#define DATA_SIZE 1500
#define FEATURE_COUNT 32

// feautures list :

// 1. Variance
// 2. Mobility
// 3. Complexity
// 4. Skewness
// 5. Kurtosis
// 6. Mean
// 7. Median
// 8. Standard Deviation
// 9. Minimum
// 10. Maximum
// 11. Range
// 12. IQR
// 13. RSSQ
// 14. Shape_Factor
// 15. Crest_Factor
// 16. Impulse_Factor
// 17. Margin_Factor
// 18. ZRC
// 19. SSC
// 20. WAMP
// 21. Waveform_Length
// 22. Katz_FD
// 23. Log_Energy_Entropy
// 24. Mean_TEO
// 25. Log_Detector
// 26. V_Order_3
// 27. V_Order_4
// 28. Autocorr_Lag1
// 29. MAS
// 30. CV
// 31. MAD

// Helper function for comparison (qsort)
int compare_doubles(const void *a, const void *b) {
    double diff = (*(double*)a - *(double*)b);
    return (diff > 0) - (diff < 0);
}

// Main feature extraction function
void extractFeatures(double *data, int n, double *features) {


// ----------Mean, Variance, Std, Median, MAD, Range RSSQ------------------------------------------------------------------------------------------------------------- 

    int i;
    double sum = 0, sum_sq = 0, sum_abs = 0, sum_sqrt_abs = 0;
    double mean, variance, std_dev, minimum, maximum, median;
    
    // Calculate mean and basic sums
    minimum = data[0];
    maximum = data[0];
    for (i = 0; i < n; i++) { 
        sum += data[i];
        sum_sq += data[i] * data[i];
        sum_abs += fabs(data[i]);
        sum_sqrt_abs += sqrt(fabs(data[i]));
        if (data[i] < minimum) minimum = data[i];
        if (data[i] > maximum) maximum = data[i];
    }
    mean = sum / n;
    
    // Calculate variance and standard deviation
    double var_sum = 0;
    for (i = 0; i < n; i++) {
        double diff = data[i] - mean;
        var_sum += diff * diff;
    }
    variance = var_sum / n;
    std_dev = sqrt(variance);
    
    // Calculate median
    double *sorted_data = (double*)malloc(n * sizeof(double));
    memcpy(sorted_data, data, n * sizeof(double));
    qsort(sorted_data, n, sizeof(double), compare_doubles);
    if (n % 2 == 0) {
        median = (sorted_data[n/2 - 1] + sorted_data[n/2]) / 2.0;
    } else {
        median = sorted_data[n/2];
    }

    // Calculate Mean Absolute Deviation (MAD)
    double mad = 0;
    for (i = 0; i < n; i++) {
        mad += fabs(data[i] - mean);
    }
    mad = mad / n;

    // Calculate Range, RSSQ
    double data_range = maximum - minimum;
    double rssq = sqrt(sum_sq);
    
// ----------IQR-------------------------------------------------------------------------------------------------------------

    // Calculate IQR (Q3 - Q1) using linear interpolation
    double q1_pos = 0.25 * (n - 1);
    double q3_pos = 0.75 * (n - 1);
    int q1_lower = (int)q1_pos;
    int q3_lower = (int)q3_pos;
    double q1_frac = q1_pos - q1_lower;
    double q3_frac = q3_pos - q3_lower;
    
    double q1 = sorted_data[q1_lower] + q1_frac * (sorted_data[q1_lower + 1] - sorted_data[q1_lower]);
    double q3 = sorted_data[q3_lower] + q3_frac * (sorted_data[q3_lower + 1] - sorted_data[q3_lower]);
    double iqr = q3 - q1;
    free(sorted_data);

// ----------Mobility-------------------------------------------------------------------------------------------------------------
    
    // Calculate first derivative (diff)
    double *diff1 = (double*)malloc((n-1) * sizeof(double));
    for (i = 0; i < n - 1; i++) {
        diff1[i] = data[i+1] - data[i];
    }
    
    // Variance of first derivative
    double diff1_sum = 0, diff1_var_sum = 0;
    for (i = 0; i < n - 1; i++) {
        diff1_sum += diff1[i];
    }
    double diff1_mean = diff1_sum / (n - 1);
    for (i = 0; i < n - 1; i++) {
        double d = diff1[i] - diff1_mean;
        diff1_var_sum += d * d;
    }
    double var_diff1 = diff1_var_sum / (n - 1);
    
    // Calculate Mobility
    double mobility = (variance != 0) ? sqrt(var_diff1 / variance) : 0;
    
// ----------Complexity-------------------------------------------------------------------------------------------------------------
    
    // Calculate second derivative
    double *diff2 = (double*)malloc((n-2) * sizeof(double));
    for (i = 0; i < n - 2; i++) {
        diff2[i] = diff1[i+1] - diff1[i];
    }
    
    // Variance of second derivative
    double diff2_sum = 0, diff2_var_sum = 0;
    for (i = 0; i < n - 2; i++) {
        diff2_sum += diff2[i];
    }
    double diff2_mean = diff2_sum / (n - 2);
    for (i = 0; i < n - 2; i++) {
        double d = diff2[i] - diff2_mean;
        diff2_var_sum += d * d;
    }
    double var_diff2 = diff2_var_sum / (n - 2);
    
    // Calculate Complexity
    double complexity = 0;
    if (mobility != 0 && var_diff1 != 0) {
        complexity = sqrt(var_diff2 / var_diff1) / mobility;
    }

// ----------Skewness-------------------------------------------------------------------------------------------------------------    
    
    // Calculate Skewness
    double skew_sum = 0;
    for (i = 0; i < n; i++) {
        double d = (data[i] - mean) / std_dev;
        skew_sum += d * d * d;
    }
    double skewness = skew_sum / n;

// ----------Kurtosis-------------------------------------------------------------------------------------------------------------
    
    // Calculate Kurtosis (excess kurtosis)
    double kurt_sum = 0;
    for (i = 0; i < n; i++) {
        double d = (data[i] - mean) / std_dev;
        kurt_sum += d * d * d * d;
    }
    double kurtosis = (kurt_sum / n) - 3.0;

// ----------Shape factor, Crest factor, Impulse factor, Margin factor----------------------------------------------------
    
    // Calculate RMS and related factors
    double rms = sqrt(sum_sq / n);
    double mean_abs = sum_abs / n;
    double shape_factor = (mean_abs != 0) ? rms / mean_abs : 0;
    
    // Calculate Peak (max absolute value)
    double peak = 0;
    for (i = 0; i < n; i++) {
        double abs_val = fabs(data[i]);
        if (abs_val > peak) peak = abs_val;
    }
    
    double crest_factor = (rms != 0) ? peak / rms : 0;
    double impulse_factor = (mean_abs != 0) ? peak / mean_abs : 0;
    
    double mean_sqrt_abs = sum_sqrt_abs / n;
    double margin_factor = (mean_sqrt_abs != 0) ? peak / (mean_sqrt_abs * mean_sqrt_abs) : 0;

// ----------ZRC-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Zero Crossing Rate (ZRC)
    int zero_crossings = 0;
    for (i = 0; i < n - 1; i++) {
        if (data[i] * data[i+1] < 0) {
            zero_crossings++;
        }
    }
    double zrc = (n > 1) ? (double)zero_crossings / (n - 1) : 0;

// ----------SSC-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Slope Sign Changes (SSC)
    int ssc = 0;
    for (i = 1; i < n - 1; i++) {
        if ((data[i] - data[i-1]) * (data[i] - data[i+1]) > 0) {
            ssc++;
        }
    }

// ----------WAMP-------------------------------------------------------------------------------------------------------------  
    
    // Calculate WAMP (threshold = 0)
    int wamp = 0;
    for (i = 0; i < n - 1; i++) {
        if (fabs(data[i+1] - data[i]) > 0) {
            wamp++;
        }
    }

// ----------Waveform lenght, MAS-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Waveform Length
    double waveform_length = 0;
    for (i = 0; i < n - 1; i++) {
        waveform_length += fabs(data[i+1] - data[i]);
    }

    // Calculate Mean Absolute Slope (MAS)
    double mas = (n > 1) ? waveform_length / (n - 1) : 0;

// ----------Katz fractal dimension-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Katz Fractal Dimension
    double L = 0;
    for (i = 0; i < n - 1; i++) {
        L += fabs(diff1[i]);
    }
    
    double d_max = 0;
    for (i = 1; i < n; i++) {
        double dist = sqrt((double)(i * i) + (data[i] - data[0]) * (data[i] - data[0]));
        if (dist > d_max) d_max = dist;
    }
    
    double katz_fd = 0;
    if (d_max > 0 && L > 0 && n > 1) {
        katz_fd = log10(n - 1) / (log10(d_max / L) + log10(n - 1));
    }

// ----------Log energy entropy-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Log Energy Entropy
    double log_energy_entropy = 0;
    double total_energy = sum_sq;
    if (total_energy > 0) {
        for (i = 0; i < n; i++) {
            double normalized_energy = (data[i] * data[i]) / total_energy;
            if (normalized_energy > 0) {
                log_energy_entropy -= normalized_energy * log(normalized_energy);
            }
        }
    }

// ----------Mean TEO-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Teager Energy Operator (Mean TEO)
    double teo_sum = 0;
    for (i = 1; i < n - 1; i++) {
        teo_sum += data[i] * data[i] - (data[i-1] * data[i+1]);
    }
    double mean_teo = (n > 2) ? teo_sum / (n - 2) : 0;

// ----------Log Detector-------------------------------------------------------------------------------------------------------------
    
    // Calculate Log Detector
    double log_sum = 0;
    int nonzero_count = 0;
    for (i = 0; i < n; i++) {
        double abs_val = fabs(data[i]);
        if (abs_val > 0) {
            log_sum += log(abs_val);
            nonzero_count++;
        }
    }
    double log_detector = (nonzero_count > 0) ? exp(log_sum / nonzero_count) : 0;

// ----------V3, V4-------------------------------------------------------------------------------------------------------------  
    
    // Calculate V-Order (v=3 and v=4)
    double sum_abs_v3 = 0, sum_abs_v4 = 0;
    for (i = 0; i < n; i++) {
        double abs_val = fabs(data[i]);
        sum_abs_v3 += pow(abs_val, 3);
        sum_abs_v4 += pow(abs_val, 4);
    }
    double v_order_3 = (n > 0) ? pow(sum_abs_v3 / n, 1.0/3.0) : 0;
    double v_order_4 = (n > 0) ? pow(sum_abs_v4 / n, 1.0/4.0) : 0;

// ----------Autocorrelation-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Autocorrelation (Lag 1)
    double numerator = 0, denominator = sum_sq;
    for (i = 0; i < n - 1; i++) {
        numerator += data[i] * data[i+1];
    }
    
    double autocorr_lag1 = (denominator != 0) ? numerator / denominator : 0;

// ----------Coefficient of Variation-------------------------------------------------------------------------------------------------------------  
    
    // Calculate Coefficient of Variation (CV)
    double cv = (mean != 0) ? std_dev / mean : 0;

// -------------------END----------------------------------------------------------------------------------------------------   

    // Assign features to output array
    features[0] = variance; // ✅
    features[1] = mobility; // ✅
    features[2] = complexity; // ✅
    features[3] = skewness; // ✅
    features[4] = kurtosis; // ✅
    features[5] = mean; // ✅
    features[6] = median; // ✅
    features[7] = std_dev; // ✅
    features[8] = minimum; // ✅
    features[9] = maximum; // ✅
    features[10] = data_range; // ✅
    features[11] = iqr; // ✅
    features[12] = rssq; // ✅
    features[13] = shape_factor; 
    features[14] = crest_factor;
    features[15] = impulse_factor;
    features[16] = margin_factor;
    features[17] = zrc;
    features[18] = (double)ssc;
    features[19] = (double)wamp;
    features[20] = waveform_length;
    features[21] = katz_fd;
    features[22] = log_energy_entropy;
    features[23] = mean_teo;
    features[24] = log_detector;
    features[25] = v_order_3;
    features[26] = v_order_4;
    features[27] = autocorr_lag1;
    features[28] = mas;
    features[29] = cv;
    features[30] = mad;
    
    free(diff1);
    free(diff2);
}

// Test function to verify implementation
int main() {
    double test_data[DATA_SIZE];
    double features[FEATURE_COUNT];
    
    // Generate test data (same as Python will use)
    printf("Generating test data...\n");
    for (int i = 0; i < DATA_SIZE; i++) {
        test_data[i] = -844.0 + (i % 100) - (i % 50) * 2;
    }
    
    // Extract features
    extractFeatures(test_data, DATA_SIZE, features);
    
    // Print features for comparison with Python
    printf("\nFeature Extraction Results:\n");
    printf("=========================\n");
    printf("Variance: %.4f\n", features[0]);
    printf("Mobility: %.4f\n", features[1]);
    printf("Complexity: %.4f\n", features[2]);
    printf("Skewness: %.4f\n", features[3]);
    printf("Kurtosis: %.4f\n", features[4]);
    printf("Mean: %.4f\n", features[5]);
    printf("Median: %.4f\n", features[6]);
    printf("Standard Deviation: %.4f\n", features[7]);
    printf("Minimum: %.4f\n", features[8]);
    printf("Maximum: %.4f\n", features[9]);
    printf("Range: %.4f\n", features[10]);
    printf("IQR: %.4f\n", features[11]);
    printf("RSSQ: %.4f\n", features[12]);
    printf("Shape_Factor: %.4f\n", features[13]);
    printf("Crest_Factor: %.4f\n", features[14]);
    printf("Impulse_Factor: %.4f\n", features[15]);
    printf("Margin_Factor: %.4f\n", features[16]);
    printf("ZRC: %.4f\n", features[17]);
    printf("SSC: %.4f\n", features[18]);
    printf("WAMP: %.4f\n", features[19]);
    printf("Waveform_Length: %.4f\n", features[20]);
    printf("Katz_FD: %.4f\n", features[21]);
    printf("Log_Energy_Entropy: %.4f\n", features[22]);
    printf("Mean_TEO: %.4f\n", features[23]);
    printf("Log_Detector: %.4f\n", features[24]);
    printf("V_Order_3: %.4f\n", features[25]);
    printf("V_Order_4: %.4f\n", features[26]);
    printf("Autocorr_Lag1: %.4f\n", features[27]);
    printf("MAS: %.4f\n", features[28]);
    printf("CV: %.4f\n", features[29]);
    printf("MAD: %.4f\n", features[30]);
    
    return 0;
}