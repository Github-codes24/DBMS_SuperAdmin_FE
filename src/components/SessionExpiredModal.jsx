import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './overlays';
import { PrimaryButton } from './ui/buttons';
import { dismissSessionExpired } from '../store/authSlice';

function SessionExpiredModal() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isSessionExpired, sessionExpiredMessage } = useSelector((state) => state.auth);

  function handleLoginAgain() {
    dispatch(dismissSessionExpired());
    navigate('/login', { replace: true });
  }

  return (
    <Modal
      isOpen={isSessionExpired}
      onClose={handleLoginAgain}
      title="Session Expired"
      kicker="Authentication Required"
      size="sm"
      closeOnBackdropClick={false}
      closeOnEscape={false}
      showCloseButton={false}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
          <PrimaryButton type="button" onClick={handleLoginAgain}>
            Login Again
          </PrimaryButton>
        </div>
      }
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '4px 0' }}>
        <AlertTriangle size={22} color="#f96321" style={{ flexShrink: 0, marginTop: '2px' }} />
        <p style={{ margin: 0, lineHeight: 1.5 }}>
          {sessionExpiredMessage || 'Your session has expired. Please login again.'}
        </p>
      </div>
    </Modal>
  );
}

export default SessionExpiredModal;
