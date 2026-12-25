import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { logoutSuccess } from '../store/authSlice';
import { broadcastAuthLogout } from '../store/crossTabAuth';
import { authSessionChangeEvent } from '../features/auth/authService';
import { ConfirmationDialog } from './notifications/ConfirmationDialog';
import './authNavbarAction.css';

function AuthNavbarAction() {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);

    function handleConfirmLogout() {
        setIsConfirmOpen(false);
        dispatch(logoutSuccess());
        broadcastAuthLogout('manual');
        window.dispatchEvent(new Event(authSessionChangeEvent));
        navigate('/login', { replace: true });
    }

    return (
        <>
            <button
                className="auth-navbar-action"
                type="button"
                onClick={() => setIsConfirmOpen(true)}
                aria-label="Sign out"
                title="Logout"
            >
                <LogOut size={14} aria-hidden="true" />
                <span>Logout</span>
            </button>

            <ConfirmationDialog
                isOpen={isConfirmOpen}
                title="Confirm Logout"
                message="Are you sure you want to log out of your account?"
                confirmText="Logout"
                cancelText="Cancel"
                confirmVariant="danger"
                icon={
                    <div className="app-dialog-icon-badge app-dialog-icon-badge--danger">
                        <LogOut size={24} aria-hidden="true" />
                    </div>
                }
                onConfirm={handleConfirmLogout}
                onCancel={() => setIsConfirmOpen(false)}
            />
        </>
    );
}

export default AuthNavbarAction;
