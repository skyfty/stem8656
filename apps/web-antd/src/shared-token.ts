const SHARED_TOKEN_KEY = 'stem86_access_token';

export function readSharedToken() {
  try {
    return localStorage.getItem(SHARED_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function writeSharedToken(token: null | string) {
  try {
    if (token) {
      localStorage.setItem(SHARED_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SHARED_TOKEN_KEY);
    }
  } catch {
    // The admin session still works when browser storage is unavailable.
  }
}
