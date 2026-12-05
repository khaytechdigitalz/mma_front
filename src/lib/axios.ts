import axios, {
  type AxiosError,
  type InternalAxiosRequestConfig,
} from 'axios';

import {
  getAuthToken,
  clearAuthToken,
  isAuthenticated,
} from '@/lib/auth';

// Vite environment variable
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

if (!API_BASE_URL) {
  throw new Error('VITE_API_BASE_URL is not configured');
}

// Get or create a persistent guest token
const getGuestToken = (): string => {
  let guestToken = localStorage.getItem('guest_token');

  if (!guestToken) {
    guestToken = crypto.randomUUID();
    localStorage.setItem('guest_token', guestToken);
  }

  return guestToken;
};

// Create Axios instance
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: 'application/json',
  },
  timeout: 2000000,
  withCredentials: false,
});

// Request Interceptor: Attach Auth and Guest Tokens
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const requestURL = new URL(
      apiClient.getUri(config),
      window.location.origin,
    );

    const allowedURL = new URL(
      API_BASE_URL,
      window.location.origin,
    );

    // Prevent sending tokens to unauthorized domains
    if (requestURL.origin !== allowedURL.origin) {
      throw new Error('Unauthorized API origin');
    }

    const token = getAuthToken();
    const guestToken = getGuestToken();

    config.headers.set('X-Guest-Token', guestToken);

    if (token) {
      config.headers.set(
        'Authorization',
        `Bearer ${token}`,
      );
    } else {
      config.headers.delete('Authorization');
    }

    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

// Response Interceptor: Global Error & Auth Handling
apiClient.interceptors.response.use(
  (response) => response,

  (error: AxiosError) => {
    // Handle network or possible CORS errors
    if (!error.response) {
      console.error('API Network or CORS Error:', {
        message: error.message,
        code: error.code,
        baseURL: error.config?.baseURL,
        endpoint: error.config?.url,
      });

      return Promise.reject(error);
    }

    const status = error.response.status;

    if (status === 401) {
      const hadToken = isAuthenticated();

      clearAuthToken();

      if (
        hadToken &&
        typeof window !== 'undefined' &&
        window.location.pathname !== '/login'
      ) {
        window.location.href =
          `/login?expired=1&from=${encodeURIComponent(
            window.location.pathname,
          )}`;
      }
    }

    if (status === 403) {
      console.warn(
        'Access denied: You do not have the required permissions.',
      );
    }

    return Promise.reject(error);
  },
);