/*
 * Neurowake Station - Supabase Authentication
 * 
 * Handles Supabase session validation, token refresh, and database operations
 */

#ifndef SUPABASE_AUTH_H
#define SUPABASE_AUTH_H

#include <Arduino.h>

// Authenticate using session from mobile app — returns true on success
bool authenticateWithSession();

// Refresh the access token
bool refreshAccessToken();

// Test database connection
void testDatabaseConnection();

#endif // SUPABASE_AUTH_H
