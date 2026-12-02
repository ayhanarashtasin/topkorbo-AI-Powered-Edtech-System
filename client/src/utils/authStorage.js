const AUTH_KEYS = [
  'topkorbo_token',
  'topkorbo_name',
  'topkorbo_avatar',
  'topkorbo_email',
  'topkorbo_role',
  'topkorbo_forum_role',
  'topkorbo_guest'
];

export const MENTOR_DIRECTORY_PATH = '/student/find-mentor';
const AUTH_RETURN_KEY = 'topkorbo_auth_return';
export const SESSION_EXPIRED_EVENT = 'topkorbo:session-expired';

function authReturnPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const allowed = /^(?:\/student\/(?:find-mentor|live-class)|\/study-routine|\/practice-history|\/my-class|\/reading-books(?:\/upload|\/[^/]+\/[^/]+)?|\/forum(?:\/(?:search|compose|bookmarks|post\/[^/]+|u\/[^/]+))?)\/?$/;
    if (!allowed.test(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function signInUrl(returnTo) {
  return `/login?${new URLSearchParams({ returnTo })}`;
}

function requestedAuthReturn() {
  return authReturnPath(new URLSearchParams(window.location.search).get('returnTo'));
}

export function rememberAuthReturn() {
  const path = requestedAuthReturn();
  if (path) sessionStorage.setItem(AUTH_RETURN_KEY, path);
}

export function clearAuthReturn() {
  sessionStorage.removeItem(AUTH_RETURN_KEY);
}

export function takeAuthReturn(role, forumRole) {
  const path = requestedAuthReturn() || authReturnPath(sessionStorage.getItem(AUTH_RETURN_KEY));
  clearAuthReturn();
  if (!path || forumRole === 'admin') return null;
  const pathname = new URL(path, window.location.origin).pathname.replace(/\/$/, '');
  if (pathname === '/reading-books/upload') return role === 'teacher' ? path : null;
  if (pathname === '/reading-books' || pathname.startsWith('/reading-books/') || pathname === '/forum' || pathname.startsWith('/forum/')) return path;
  return role === 'student' ? path : null;
}

export function getAuthToken() {
  return localStorage.getItem('topkorbo_token');
}

export function notifySessionExpired(requestToken) {
  if (requestToken && requestToken === getAuthToken()) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

export function getCachedForumRole() {
  return localStorage.getItem('topkorbo_forum_role') || 'user';
}

export function syncUserStorage(user) {
  if (!user) return;

  if (user.name) localStorage.setItem('topkorbo_name', user.name);
  if (typeof user.avatar === 'string') localStorage.setItem('topkorbo_avatar', user.avatar);
  if (user.email) localStorage.setItem('topkorbo_email', user.email);
  if (user.role) localStorage.setItem('topkorbo_role', user.role);
  if (user.forumRole) localStorage.setItem('topkorbo_forum_role', user.forumRole);
}

export function clearAuthStorage() {
  AUTH_KEYS.forEach((key) => localStorage.removeItem(key));
}
