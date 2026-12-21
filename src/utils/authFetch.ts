import { auth } from '../firebase';

/**
 * Returns request headers including the current Firebase ID token when signed in.
 */
export const getAuthHeaders = async (
  extra: Record<string, string> = {}
): Promise<Record<string, string>> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Proceed without bearer header if token retrieval fails
  }
  return headers;
};

/**
 * Wrapper around fetch that attaches the active Firebase ID token as a Bearer header.
 */
export const authFetch = async (
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> => {
  const existingHeaders: Record<string, string> = {};
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        existingHeaders[key] = value;
      });
    } else if (Array.isArray(init.headers)) {
      init.headers.forEach(([key, value]) => {
        existingHeaders[key] = value;
      });
    } else {
      Object.assign(existingHeaders, init.headers);
    }
  }

  const headers = await getAuthHeaders(existingHeaders);
  return fetch(input, { ...init, headers });
};
