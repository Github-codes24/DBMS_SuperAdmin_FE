import { configureStore } from '@reduxjs/toolkit';
import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
import authReducer from './authSlice';

function getAuthStorage() {
  const mode = window.localStorage.getItem('authStorageMode');
  return mode === 'session' ? window.sessionStorage : window.localStorage;
}

const storage = {
  getItem: (key) => {
    const target = getAuthStorage();
    const val = target.getItem(key) ?? window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
    return Promise.resolve(val);
  },
  setItem: (key, value) => {
    const target = getAuthStorage();
    const other = target === window.localStorage ? window.sessionStorage : window.localStorage;
    target.setItem(key, value);
    other.removeItem(key);
    return Promise.resolve(value);
  },
  removeItem: (key) => {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
    return Promise.resolve();
  },
};

const authPersistConfig = {
  key: 'auth',
  storage,
  blacklist: ['isSessionExpired', 'sessionExpiredMessage'],
};

const persistedAuthReducer = persistReducer(authPersistConfig, authReducer);

export const store = configureStore({
  reducer: {
    auth: persistedAuthReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);
