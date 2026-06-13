/**
 * API configuration constants
 */

/** Base URL for all API requests; reads from environment variable */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000/api/v1';

/** Request timeout in milliseconds */
export const API_TIMEOUT = 30000;
