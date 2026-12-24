import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './notifications.css';

export function NotificationCenter({ notifications = [] }) {
    const navigate = useNavigate();
    const unreadCount = notifications.filter((n) => !n.read).length;
    return (<div className="app-notif-center">
      <button type="button" className="app-notif-bell-btn" onClick={() => navigate('/notifications')} aria-label={`Notifications (${unreadCount} unread)`} title="View Notifications">
        <Bell size={18}/>
        {unreadCount > 0 && (<span className="app-notif-badge">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>)}
      </button>
    </div>);
}
export default NotificationCenter;
