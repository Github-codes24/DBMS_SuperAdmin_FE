import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { useDispatch, useSelector } from 'react-redux';
import { apiBaseUrl } from '../api';
import api from '../api/axiosClient';
import { updateUserPermissions, logoutSuccess } from './authSlice';
import { authSessionChangeEvent } from '../features/auth/authService';
import { useToast } from '../context';

function getSocketOrigin() {
  const base = (apiBaseUrl || '').trim();
  if (!base || base.startsWith('/')) {
    return window.location.origin;
  }
  return base.replace(/\/api\/?$/, '');
}

export function SocketSyncProvider() {
  const dispatch = useDispatch();
  const { toast } = useToast();
  const { isAuthenticated, accessToken } = useSelector((state) => state.auth);

  // Sync fresh permissions on mount/login
  useEffect(() => {
    if (!isAuthenticated || !accessToken) return;
    let cancelled = false;
    api
      .get('/auth/me/permissions')
      .then((res) => {
        if (cancelled) return;
        const user = res.data?.data?.user;
        if (user) {
          dispatch(
            updateUserPermissions({
              role: user.role,
              platformRoleId: user.platformRoleId,
              permissions: user.permissions,
            })
          );
          window.dispatchEvent(new Event(authSessionChangeEvent));
        }
      })
      .catch(() => {
        // Handled by axios interceptor if 401
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, accessToken, dispatch]);

  // Real-time WebSocket connection for immediate role & permission updates
  useEffect(() => {
    if (!isAuthenticated || !accessToken) return undefined;

    const socket = io(getSocketOrigin(), {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    const handleDeactivated = (reason) => {
      dispatch(logoutSuccess());
      window.dispatchEvent(new Event(authSessionChangeEvent));
      toast.error(reason || 'Your account has been deactivated by an administrator.');
    };

    socket.on('user:deactivated', (payload) => {
      handleDeactivated(payload?.reason);
    });

    socket.on('user:force-logout', (payload) => {
      dispatch(logoutSuccess());
      window.dispatchEvent(new Event(authSessionChangeEvent));
      toast.error(payload?.reason || 'You have been logged out from all devices.');
    });

    socket.on('user:role-updated', (payload) => {
      if (!payload) return;
      if (payload.isActive === false) {
        handleDeactivated('Your account has been deactivated by an administrator.');
        return;
      }
      dispatch(
        updateUserPermissions({
          role: payload.role,
          platformRoleId: payload.platformRoleId,
          permissions: payload.permissions,
        })
      );
      window.dispatchEvent(new Event(authSessionChangeEvent));
      toast.info(`Your role was updated to "${payload.role}". Permissions refreshed.`);
    });

    socket.on('role:permissions-updated', (payload) => {
      if (!payload) return;
      dispatch(
        updateUserPermissions({
          role: payload.role,
          permissions: payload.permissions,
        })
      );
      window.dispatchEvent(new Event(authSessionChangeEvent));
      toast.info('Your role permissions were updated in real time.');
    });

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, accessToken, dispatch, toast]);

  return null;
}
