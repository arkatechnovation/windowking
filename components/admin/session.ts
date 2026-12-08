export const SESSION_KEY = "windowking.admin.session";

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function getToken() {
  return sessionStorage.getItem(SESSION_KEY);
}

export function sessionHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}
