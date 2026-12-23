const accessTokenKey = 'accessToken';
const refreshTokenKey = 'refreshToken';
export const authSessionChangeEvent = 'platform-admin:auth-session-change';
export function getAccessToken() {
    return localStorage.getItem(accessTokenKey);
}
export function setAccessToken(accessToken) {
    localStorage.setItem(accessTokenKey, accessToken);
    window.dispatchEvent(new Event(authSessionChangeEvent));
}
export function getRefreshToken() {
    return localStorage.getItem(refreshTokenKey);
}
export function setRefreshToken(refreshToken) {
    localStorage.setItem(refreshTokenKey, refreshToken);
}
export function clearAccessToken() {
    localStorage.removeItem(accessTokenKey);
    window.dispatchEvent(new Event(authSessionChangeEvent));
}
export function clearAuth() {
    localStorage.removeItem(accessTokenKey);
    localStorage.removeItem(refreshTokenKey);
    localStorage.removeItem('user');
    window.dispatchEvent(new Event(authSessionChangeEvent));
}
export function getCurrentUser() {
    try {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }
    catch {
        return null;
    }
}
