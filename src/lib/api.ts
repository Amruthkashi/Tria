import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

// ─── BASE API URL RESOLUTION ─────────────────────────────────────────────────
// Default LAN fallback for physical device testing when running locally
const DEFAULT_LAN_API_URL = 'http://10.20.38.75:5013';
const DEFAULT_EMULATOR_API_URL = 'http://10.0.2.2:5013';
const DEFAULT_LOCAL_API_URL = 'http://localhost:5013';

/**
 * Resolves the ASP.NET Core API Base URL strictly according to priority:
 * 1. EXPO_PUBLIC_API_URL from .env (HIGHEST PRIORITY)
 * 2. Android fallback: http://10.20.38.75:5013 (Physical LAN) or http://10.0.2.2:5013 (Emulator)
 * 3. iOS Simulator / Web: http://localhost:5013
 *
 * NOTE: Never derives backend hostname from Expo tunnel (*.exp.direct) or Metro hostUri.
 */
export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

  // 1. Highest Priority: Explicit environment variable from .env
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  // 2. Platform Fallbacks
  if (Platform.OS === 'android') {
    return DEFAULT_LAN_API_URL;
  }

  // 3. Web & iOS Simulator
  return DEFAULT_LOCAL_API_URL;
}

export const API_BASE_URL = getApiBaseUrl();

if (__DEV__) {
  console.log('[ApiClient] Resolved Backend Base URL:', API_BASE_URL);
}

/**
 * Pre-configured Axios instance for communicating with the ASP.NET Core backend.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Bypass-Tunnel-Reminder': 'true',
    'ngrok-skip-browser-warning': 'true',
  },
  timeout: 15000,
});

// ─── AUTHENTICATION REQUEST INTERCEPTOR ───────────────────────────────────────
// Dynamically attaches the active Supabase JWT access token on every request.
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    config.baseURL = getApiBaseUrl();

    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;

      if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }
    } catch (err) {
      if (__DEV__) {
        console.warn('[ApiClient] Failed to acquire Supabase session for request');
      }
    }

    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// ─── RESPONSE INTERCEPTOR & ERROR NORMALIZATION ──────────────────────────────
export interface ApiErrorResponse {
  message: string;
  statusCode?: number;
  details?: unknown;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const currentBase = getApiBaseUrl();
    const status = error.response?.status;
    const responseData = error.response?.data as Record<string, any> | undefined;

    let message = 'An unexpected network or server error occurred.';

    if (responseData && typeof responseData === 'object') {
      message =
        responseData.error ||
        responseData.message ||
        responseData.title ||
        (typeof responseData === 'string' ? responseData : message);
    } else if (error.message) {
      if (error.message.includes('Network Error')) {
        message = `Unable to connect to backend at ${currentBase}. Ensure ASP.NET Core is running and check network configuration.`;
      } else if (error.code === 'ECONNABORTED') {
        message = 'Request timed out. Please check your backend connection.';
      } else {
        message = error.message;
      }
    }

    const normalizedError: ApiErrorResponse = {
      message,
      statusCode: status,
      details: responseData,
    };

    if (__DEV__) {
      console.warn(
        `[ApiClient] ${error.config?.method?.toUpperCase()} ${error.config?.url} failed with status ${status || 'Network Error'}:`,
        message
      );
    }

    return Promise.reject(normalizedError);
  }
);

export default apiClient;
