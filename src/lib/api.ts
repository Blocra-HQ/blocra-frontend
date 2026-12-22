import { API_CONFIG } from '@/config/api';

/** An API error with its HTTP status, so callers can tell 401 from 500. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * JSON client for the same-origin API. The session travels in the HttpOnly
 * cookie and the CSRF header is added by `installCsrfFetch` (lib/csrf.ts),
 * so there is no token to manage here.
 */
class ApiClient {
  constructor(private baseURL: string) {}

  async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };
    const response = await fetch(`${this.baseURL}${endpoint}`, { ...options, headers, credentials: 'same-origin' });
    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: `HTTP ${response.status}` }));
      throw new ApiError(error.message || `HTTP ${response.status}`, response.status);
    }
    return response.json();
  }

  get<T = unknown>(endpoint: string) {
    return this.request<T>(endpoint);
  }

  post<T = unknown>(endpoint: string, data?: unknown) {
    return this.request<T>(endpoint, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
  }
}

export const apiClient = new ApiClient(API_CONFIG.apiUrl);

export const api = {
  get: (endpoint: string) => apiClient.get(endpoint),
  post: (endpoint: string, data?: unknown) => apiClient.post(endpoint, data),
  put: (endpoint: string, data?: unknown) =>
    apiClient.request(endpoint, { method: 'PUT', body: data ? JSON.stringify(data) : undefined }),
  delete: (endpoint: string) => apiClient.request(endpoint, { method: 'DELETE' }),
};
