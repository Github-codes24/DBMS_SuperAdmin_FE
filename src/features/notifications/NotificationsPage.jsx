import { useMemo, useState } from 'react';
import { Bell, CheckCheck, Trash2, CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { useToast } from '../../context/useToast';
import { EmptyState } from '../../components/feedback';
import { SecondaryButton, DangerButton } from '../../components/ui/buttons';

function formatNotifTime(value) {
  if (!value) return 'Just now';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function getTypeStyle(type) {
  switch (type) {
    case 'success':
      return { icon: <CheckCircle2 size={18} color="#16a34a" />, bg: 'rgba(22, 163, 74, 0.1)', border: 'rgba(22, 163, 74, 0.25)' };
    case 'error':
      return { icon: <AlertCircle size={18} color="#dc2626" />, bg: 'rgba(220, 38, 38, 0.1)', border: 'rgba(220, 38, 38, 0.25)' };
    case 'warning':
      return { icon: <AlertTriangle size={18} color="#d97706" />, bg: 'rgba(217, 119, 6, 0.1)', border: 'rgba(217, 119, 6, 0.25)' };
    default:
      return { icon: <Info size={18} color="#2563eb" />, bg: 'rgba(37, 99, 235, 0.1)', border: 'rgba(37, 99, 235, 0.25)' };
  }
}

export default function NotificationsPage() {
  const { notifications = [], markAsRead, markAllAsRead, clearNotifications } = useToast();
  const [filter, setFilter] = useState('all');

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const filtered = useMemo(() => {
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    if (filter === 'read') return notifications.filter((n) => n.read);
    return notifications;
  }, [notifications, filter]);

  return (
    <ResponsiveLayout
      title="Notifications"
      description="View platform alerts, status updates, and system notifications."
      icon={<Bell size={24} />}
      headerActions={
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <SecondaryButton size="sm" icon={<CheckCheck size={14} />} onClick={markAllAsRead}>
              Mark All Read
            </SecondaryButton>
          )}
          {notifications.length > 0 && (
            <DangerButton size="sm" icon={<Trash2 size={14} />} onClick={clearNotifications}>
              Clear All
            </DangerButton>
          )}
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            background: 'var(--color-bg-surface, #fff)',
            border: '1px solid var(--border-color-default, #e2e8f0)',
            borderRadius: '14px',
            padding: '10px 14px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            {[
              { key: 'all', label: `All (${notifications.length})` },
              { key: 'unread', label: `Unread (${unreadCount})` },
              { key: 'read', label: `Read (${notifications.length - unreadCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  border: '1px solid',
                  borderColor: filter === tab.key ? '#f96321' : 'var(--border-color-default, #e2e8f0)',
                  background: filter === tab.key ? 'rgba(249, 99, 33, 0.1)' : 'transparent',
                  color: filter === tab.key ? '#ea580c' : 'var(--color-text-secondary, #64748b)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <section
          style={{
            background: 'var(--color-bg-surface, #fff)',
            border: '1px solid var(--border-color-default, #e2e8f0)',
            borderRadius: '16px',
            padding: '16px',
          }}
        >
          {filtered.length === 0 ? (
            <EmptyState
              title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              description="System alerts, role updates, and activity notifications will appear here."
              size="sm"
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filtered.map((n) => {
                const styleInfo = getTypeStyle(n.type || n.variant);
                const isUnread = !n.read;
                return (
                  <div
                    key={n.id}
                    onClick={() => {
                      if (isUnread) markAsRead(n.id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                      padding: '14px 16px',
                      borderRadius: '12px',
                      border: `1px solid ${isUnread ? styleInfo.border : 'var(--border-color-default, #e2e8f0)'}`,
                      background: isUnread ? styleInfo.bg : 'transparent',
                      cursor: isUnread ? 'pointer' : 'default',
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <div style={{ marginTop: '2px', flexShrink: 0 }}>{styleInfo.icon}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--color-text-primary, #0f172a)' }}>
                          {n.title || 'Notification'}
                        </strong>
                        <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted, #64748b)' }}>
                          {formatNotifTime(n.createdAt || n.timestamp)}
                        </span>
                      </div>
                      {(n.message || n.description) && (
                        <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary, #475569)' }}>
                          {n.message || n.description}
                        </p>
                      )}
                    </div>
                    {isUnread && (
                      <span
                        title="Unread"
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: '#f96321',
                          marginTop: '6px',
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </ResponsiveLayout>
  );
}
