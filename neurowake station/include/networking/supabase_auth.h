/*
 * Neurowake Station - Supabase Authentication
 *
 * JWT session management with automatic token refresh.
 * Call ensureValidToken() before every HTTPS request to
 * guarantee a fresh access token.
 */

#ifndef SUPABASE_AUTH_H
#define SUPABASE_AUTH_H

#include <Arduino.h>

// --------------------------------------------------------------------------------
// Authentication
// --------------------------------------------------------------------------------

// Validate the current access token against the Supabase /auth/v1/user
// endpoint and cache the authenticated user ID.
void authenticateWithSession();

// Refresh the access token using the stored refresh token.
// Returns true if a new access token was obtained.
bool refreshAccessToken();

// Guarantee a valid access token before an HTTPS call. Attempts a
// token refresh if the current token has expired (HTTP 401).  Returns
// true when a valid token is available.
bool ensureValidToken();

// Quick connectivity check after initial authentication.
void testDatabaseConnection();

#endif // SUPABASE_AUTH_H
