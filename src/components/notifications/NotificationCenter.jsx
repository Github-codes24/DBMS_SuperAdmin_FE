import { useState } from 'react';
import { Bell } from 'lucide-react';
import { NotificationPopup } from './NotificationPopup';
import './notifications.css';
export function NotificationCenter({ notifications = [], onMarkAsRead = () => { }, onMarkAllAsRead = () => { }, onClearAll = () => { }, }) {
    const [isOpen, setIsOpen] = useState(false);
    const unreadCount = notifications.filter((n) => !n.read).length;
    return (<div className="app-notif-center">
      <button type="button" className="app-notif-bell-btn" onClick={() => setIsOpen((prev) => !prev)} aria-label={`Notifications (${unreadCount} unread)`} aria-expanded={isOpen} aria-haspopup="menu">
        <Bell size={18}/>
        {unreadCount > 0 && (<span className="app-notif-badge">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>)}
      </button>

      <NotificationPopup isOpen={isOpen} onClose={() => setIsOpen(false)} notifications={notifications} onMarkAsRead={onMarkAsRead} onMarkAllAsRead={onMarkAllAsRead} onClearAll={onClearAll}/>
    </div>);
}
export default NotificationCenter;
