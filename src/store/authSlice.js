import { createSlice } from '@reduxjs/toolkit';

const DEFAULT_EXPIRED_MESSAGE = 'Your session has expired. Please login again.';

function getActiveStorage() {
  return localStorage.getItem('authStorageMode') === 'session' ? sessionStorage : localStorage;
}

function readStoredItem(key) {
  return sessionStorage.getItem(key) ?? localStorage.getItem(key);
}

function readInitialUser() {
  try {
    const raw = readStoredItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const initialAccessToken = readStoredItem('accessToken') || null;
const initialRefreshToken = readStoredItem('refreshToken') || null;

const initialState = {
  accessToken: initialAccessToken,
  refreshToken: initialRefreshToken,
  user: readInitialUser(),
  isAuthenticated: Boolean(initialAccessToken),
  isSessionExpired: false,
  sessionExpiredMessage: DEFAULT_EXPIRED_MESSAGE,
};

function clearLegacyStorage() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  sessionStorage.removeItem('accessToken');
  sessionStorage.removeItem('refreshToken');
  sessionStorage.removeItem('user');
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      const { accessToken, refreshToken, user, rememberMe } = action.payload || {};
      if (typeof rememberMe === 'boolean') {
        localStorage.setItem('authStorageMode', rememberMe ? 'local' : 'session');
      }
      const targetStorage = getActiveStorage();
      const otherStorage = targetStorage === localStorage ? sessionStorage : localStorage;

      state.accessToken = accessToken || null;
      if (refreshToken !== undefined) {
        state.refreshToken = refreshToken || null;
      }
      if (user !== undefined) {
        state.user = user || null;
      }
      state.isAuthenticated = Boolean(state.accessToken);
      state.isSessionExpired = false;
      state.sessionExpiredMessage = DEFAULT_EXPIRED_MESSAGE;

      otherStorage.removeItem('accessToken');
      otherStorage.removeItem('refreshToken');
      otherStorage.removeItem('user');

      if (state.accessToken) {
        targetStorage.setItem('accessToken', state.accessToken);
      } else {
        targetStorage.removeItem('accessToken');
      }
      if (state.refreshToken) {
        targetStorage.setItem('refreshToken', state.refreshToken);
      }
      if (state.user) {
        targetStorage.setItem('user', JSON.stringify(state.user));
      }
    },
    updateTokens(state, action) {
      const { accessToken, refreshToken } = action.payload || {};
      const targetStorage = getActiveStorage();
      state.accessToken = accessToken || null;
      if (refreshToken) {
        state.refreshToken = refreshToken;
      }
      state.isAuthenticated = Boolean(state.accessToken);
      state.isSessionExpired = false;

      if (state.accessToken) {
        targetStorage.setItem('accessToken', state.accessToken);
      }
      if (state.refreshToken) {
        targetStorage.setItem('refreshToken', state.refreshToken);
      }
    },
    logoutSuccess(state) {
      state.accessToken = null;
      state.refreshToken = null;
      state.user = null;
      state.isAuthenticated = false;
      state.isSessionExpired = false;
      state.sessionExpiredMessage = DEFAULT_EXPIRED_MESSAGE;
      clearLegacyStorage();
    },
    triggerSessionExpired(state, action) {
      state.accessToken = null;
      state.refreshToken = null;
      state.user = null;
      state.isAuthenticated = false;
      state.isSessionExpired = true;
      state.sessionExpiredMessage = action.payload || DEFAULT_EXPIRED_MESSAGE;
      clearLegacyStorage();
    },
    dismissSessionExpired(state) {
      state.isSessionExpired = false;
      state.sessionExpiredMessage = DEFAULT_EXPIRED_MESSAGE;
    },
    updateUserPermissions(state, action) {
      const { role, platformRoleId, permissions } = action.payload || {};
      if (!state.user) return;
      state.user = {
        ...state.user,
        ...(role !== undefined ? { role } : {}),
        ...(platformRoleId !== undefined ? { platformRoleId } : {}),
        ...(Array.isArray(permissions) ? { permissions } : {}),
      };
      localStorage.setItem('user', JSON.stringify(state.user));
    },
  },
});

export const {
  setCredentials,
  updateTokens,
  logoutSuccess,
  triggerSessionExpired,
  dismissSessionExpired,
  updateUserPermissions,
} = authSlice.actions;

export default authSlice.reducer;
