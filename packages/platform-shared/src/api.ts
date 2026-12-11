const TOKEN_KEY = 'stem86_access_token';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token: null | string) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });
  const body = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: string;
    message?: string;
  };
  if (!response.ok || (body as { code?: number }).code) {
    throw new ApiError(
      body.error ??
        body.message ??
        `请求失败，请稍后重试（HTTP ${response.status}）`,
      response.status,
    );
  }
  return ('data' in body ? body.data : body) as T;
}

export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, {
    body: body === undefined ? undefined : JSON.stringify(body),
    method: 'POST',
  });

export const patch = <T>(path: string, body?: unknown) =>
  api<T>(path, {
    body: body === undefined ? undefined : JSON.stringify(body),
    method: 'PATCH',
  });

export const put = <T>(path: string, body?: unknown) =>
  api<T>(path, {
    body: body === undefined ? undefined : JSON.stringify(body),
    method: 'PUT',
  });

export const del = <T>(path: string) =>
  api<T>(path, {
    method: 'DELETE',
  });
