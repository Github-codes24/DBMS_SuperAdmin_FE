import { store } from './index';
import { setCredentials, logoutSuccess, triggerSessionExpired } from './authSlice';
import { authSessionChangeEvent } from '../features/auth/authService';

const CHANNEL_NAME = 'dbms_superadmin_auth_sync';
let channel = null;

try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  channel = null;
}

export function broadcastAuthLogin(payload) {
  try {
    channel?.postMessage({ type: 'AUTH_LOGIN', payload });
  } catch {
    // ignore channel errors
  }
}

export function broadcastAuthLogout(reason = 'manual') {
  try {
    channel?.postMessage({ type: 'AUTH_LOGOUT', reason });
  } catch {
    // ignore channel errors
  }
}

let initialized = false;

export function initCrossTabAuthSync() {
  if (initialized) return () => {};
  initialized = true;

  const handleMessage = (data) => {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'AUTH_LOGIN' && data.payload?.accessToken) {
      store.dispatch(setCredentials(data.payload));
      window.dispatchEvent(new Event(authSessionChangeEvent));
    } else if (data.type === 'AUTH_LOGOUT') {
      if (data.reason === 'session_expired') {
        store.dispatch(triggerSessionExpired());
      } else {
        store.dispatch(logoutSuccess());
      }
      window.dispatchEvent(new Event(authSessionChangeEvent));
    }
  };

  const onChannelMessage = (event) => handleMessage(event.data);
  channel?.addEventListener('message', onChannelMessage);

  // Fallback for storage events (e.g. if another tab clears/sets accessToken directly)
  const onStorage = (event) => {
    if (event.key === 'accessToken') {
      if (!event.newValue) {
        if (store.getState().auth.isAuthenticated) {
          store.dispatch(logoutSuccess());
          window.dispatchEvent(new Event(authSessionChangeEvent));
        }
      } else if (event.newValue !== store.getState().auth.accessToken) {
        let parsedUser;
        try {
          const rawUser = localStorage.getItem('user');
          parsedUser = rawUser ? JSON.parse(rawUser) : null;
        } catch {
          parsedUser = null;
        }
        store.dispatch(
          setCredentials({
            accessToken: event.newValue,
            refreshToken: localStorage.getItem('refreshToken'),
            user: parsedUser,
          }),
        );
        window.dispatchEvent(new Event(authSessionChangeEvent));
      }
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    channel?.removeEventListener('message', onChannelMessage);
    window.removeEventListener('storage', onStorage);
    initialized = false;
  };
}
