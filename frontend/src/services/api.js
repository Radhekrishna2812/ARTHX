const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const TOKEN_KEYS = {
  admin: 'arthx_token_admin',
  broker: 'arthx_token_broker',
  user: 'arthx_token_user',
};
export const LEGACY_TOKEN_KEY = 'arthx_auth_token';

export function getRoleFromPath(pathname = typeof window !== 'undefined' ? window.location.pathname : '/') {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/broker')) return 'broker';
  if (pathname.startsWith('/user')) return 'user';
  return null;
}

export function getStoredToken(role) {
  try {
    const resolvedRole = role || getRoleFromPath();
    if (resolvedRole === 'admin') {
      const tabToken = sessionStorage.getItem(TOKEN_KEYS.admin);
      if (tabToken) return tabToken;
      const sharedToken = localStorage.getItem(TOKEN_KEYS.admin);
      if (sharedToken) {
        sessionStorage.setItem(TOKEN_KEYS.admin, sharedToken);
        return sharedToken;
      }
      return null;
    }
    if (resolvedRole && TOKEN_KEYS[resolvedRole]) {
      return localStorage.getItem(TOKEN_KEYS[resolvedRole]);
    }
    return (
      sessionStorage.getItem(TOKEN_KEYS.admin) ||
      localStorage.getItem(TOKEN_KEYS.user) ||
      localStorage.getItem(TOKEN_KEYS.broker) ||
      localStorage.getItem(TOKEN_KEYS.admin) ||
      localStorage.getItem(LEGACY_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function getLegacyToken() {
  try {
    return localStorage.getItem(LEGACY_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearLegacyToken() {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function setStoredToken(token, role = 'user') {
  try {
    const key = TOKEN_KEYS[role] || TOKEN_KEYS.user;
    if (role === 'admin') {
      if (token) {
        sessionStorage.setItem(key, token);
        localStorage.setItem(key, token);
      } else {
        const currentTabToken = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (!currentTabToken || localStorage.getItem(key) === currentTabToken) {
          localStorage.removeItem(key);
        }
      }
      return;
    }
    if (token) localStorage.setItem(key, token);
    else localStorage.removeItem(key);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export async function apiRequest(path, options = {}) {
  const { authRole, ...fetchOptions } = options;
  const token = getStoredToken(authRole);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers || {}),
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      cache: 'no-store',
      ...fetchOptions,
      headers,
    });
  } catch {
    throw new Error('Unable to reach the ARTHX API server. Ensure the backend is running on port 5000.');
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const err = new Error(payload?.message || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}

export async function apiDownloadFile(path, fallbackFilename = 'arthx-report.csv', authRole) {
  const token = getStoredToken(authRole);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    let message = 'Failed to export report.';
    try {
      const json = await response.json();
      if (json?.message) message = json.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const apiDownloadCsv = apiDownloadFile;
