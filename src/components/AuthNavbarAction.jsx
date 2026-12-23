import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { logoutSuccess } from '../store/authSlice';
import { broadcastAuthLogout } from '../store/crossTabAuth';
import { authSessionChangeEvent } from '../features/auth/authService';
import './authNavbarAction.css';

function AuthNavbarAction() {
    const navigate = useNavigate();
    const dispatch = useDispatch();

    function logout() {
        dispatch(logoutSuccess());
        broadcastAuthLogout('manual');
        window.dispatchEvent(new Event(authSessionChangeEvent));
        navigate('/login', { replace: true });
    }

    return (
        <button className="auth-navbar-action" type="button" onClick={logout} aria-label="Sign out of DBMS Super Admin" title="Logout">
            <LogOut size={14} aria-hidden="true" />
            <span>Logout</span>
        </button>
    );
}

export default AuthNavbarAction;
