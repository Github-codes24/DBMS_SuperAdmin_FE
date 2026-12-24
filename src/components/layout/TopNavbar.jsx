import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Menu, ShieldCheck } from 'lucide-react';
import AuthNavbarAction from '../AuthNavbarAction';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { useToast } from '../../context/useToast';
const SECTION_MAP = {
    '/dashboard': 'Dashboard',
    '/users': 'User Management',
    '/vendors': 'Vendor Management',
    '/telecallers': 'Telecaller Management',
    '/project-management': 'Project Management',
    '/projects': 'Project Management',
    '/roles-permissions': 'Roles & Permissions',
    '/reports-analytics': 'Reports',
    '/reports': 'Reports',
    '/settings': 'Settings',
    '/settings/appearance': 'Settings',
    '/notifications': 'Notifications',
};
export function TopNavbar({ onMenuClick, sectionTitle, actions }) {
    const location = useLocation();
    const navigate = useNavigate();
    const user = useSelector((state) => state.auth.user);
    const derivedTitle = sectionTitle || SECTION_MAP[location.pathname] || 'Workspace';
    let notifProps = {
        notifications: [],
        onMarkAsRead: () => { },
        onMarkAllAsRead: () => { },
        onClearAll: () => { },
    };
    try {
        const toastContext = useToast();
        if (toastContext) {
            notifProps = {
                notifications: toastContext.notifications,
                onMarkAsRead: toastContext.markAsRead,
                onMarkAllAsRead: toastContext.markAllAsRead,
                onClearAll: toastContext.clearNotifications,
            };
        }
    }
    catch {
        // rendered outside ToastProvider
    }
    // User initials
    const initials = user?.name
        ? user.name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join('')
            .toUpperCase()
        : 'SA';
    return (<header className="app-navbar" role="banner">
      <div className="app-navbar-left">
        <button className="app-navbar-toggle" type="button" aria-label="Toggle navigation menu" onClick={onMenuClick}>
          <Menu size={20}/>
        </button>

        <Link to="/users" className="app-navbar-brand" aria-label="DBMS Super Admin">
          <span className="app-navbar-brand-mark">
            <ShieldCheck size={18} strokeWidth={2.2}/>
          </span>
          <span>
            DBMS <strong>SUPER ADMIN</strong>
          </span>
        </Link>

        {derivedTitle && (<span className="app-navbar-section-tag" aria-label="Current Section">
            {derivedTitle}
          </span>)}
      </div>

      <div className="app-navbar-right">
        {actions}

        <NotificationCenter notifications={notifProps.notifications} onMarkAsRead={notifProps.onMarkAsRead} onMarkAllAsRead={notifProps.onMarkAllAsRead} onClearAll={notifProps.onClearAll}/>

        <button
          type="button"
          className="app-navbar-profile"
          title={user?.email || 'Profile'}
          onClick={() => navigate('/settings')}
          style={{ cursor: 'pointer' }}
        >
          <span className="app-navbar-avatar">{initials}</span>
          <span className="app-navbar-profile-name">
            {user?.name || 'Super Admin'}
          </span>
        </button>

        <AuthNavbarAction />
      </div>
    </header>);
}
export default TopNavbar;
