#ifndef FEATURE_EXTRACTION_H
#define FEATURE_EXTRACTION_H

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Extract 32 features from ECG data
 * 
 * Features extracted:
 * 1. Variance           2. Mobility          3. Complexity        4. Skewness
 * 5. Kurtosis           6. Mean              7. Median            8. Standard Deviation
 * 9. Minimum            10. Maximum          11. Range            12. IQR
 * 13. RSSQ              14. Shape_Factor     15. Crest_Factor     16. Impulse_Factor
 * 17. Margin_Factor     18. ZRC              19. SSC              20. WAMP
 * 21. Waveform_Length   22. Katz_FD          23. Log_Energy_Entropy  24. Mean_TEO
 * 25. Log_Detector      26. V_Order_3        27. V_Order_4        28. Autocorr_Lag1
 * 29. MAS               30. CV               31. MAD              32. [Reserved]
 * 
 * @param data Input signal data array
 * @param n Number of data points in the array
 * @param features Output array for extracted features (must have space for 32 features)
 */
void extractFeatures(double *data, int n, double *features);

#ifdef __cplusplus
}
#endif

#endif // FEATURE_EXTRACTION_H
