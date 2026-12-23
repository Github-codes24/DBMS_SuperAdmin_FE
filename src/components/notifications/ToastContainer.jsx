import { ToastMessage } from './ToastMessage';
import './notifications.css';
export function ToastContainer({ toasts, onDismiss, position = 'top-right', }) {
    if (toasts.length === 0)
        return null;
    return (<div className={`app-toast-container app-toast-container--${position}`} aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (<ToastMessage key={toast.id} toast={toast} onDismiss={onDismiss}/>))}
    </div>);
}
export default ToastContainer;
