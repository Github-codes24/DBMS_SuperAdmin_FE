import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  FolderKanban,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { Avatar, StatusBadge } from '../../components/data-display';
import { EmptyState, TableSkeletonRows } from '../../components/feedback';
import { AlertMessage } from '../../components/notifications';
import { BackButton } from '../../components/ui/buttons';
import { getUser, getUserAudit } from './services/userService';
import { listProjects } from '../projects/projectService';
import './users.css';

function formatDateTime(value) {
  if (!value) return 'Not recorded';
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp)
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

function formatAuditValue(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function UserDetailPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [projectNameMap, setProjectNameMap] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [auditError, setAuditError] = useState('');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError('');
      setAuditError('');

      Promise.allSettled([
        getUser(userId),
        getUserAudit(userId, 1, 25),
        listProjects(),
      ])
        .then(([userRes, auditRes, projectsRes]) => {
          if (cancelled) return;

          if (projectsRes.status === 'fulfilled' && Array.isArray(projectsRes.value)) {
            const map = {};
            for (const p of projectsRes.value) {
              map[p.id] = p.name;
            }
            setProjectNameMap(map);
          }

          if (userRes.status === 'fulfilled') {
            setUser(userRes.value);
            if (Array.isArray(userRes.value?.activityHistory)) {
              setAuditLogs(userRes.value.activityHistory);
            }
          } else {
            setError(userRes.reason?.message || 'Could not load user profile.');
          }

          if (auditRes.status === 'fulfilled') {
            setAuditLogs(auditRes.value || []);
          } else if (userRes.status === 'fulfilled' && !userRes.value?.activityHistory) {
            setAuditError(auditRes.reason?.message || 'Could not load activity history.');
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userId]);

  return (
    <ResponsiveLayout
      title={user ? user.fullName : 'User Profile & Audit'}
      description="Complete user profile, assigned projects, and historical audit activity."
      icon={<UserIcon size={24} />}
    >
      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'flex-start' }}>
        <BackButton label="Back to Users" onClick={() => navigate('/users')} />
      </div>
      {error && <AlertMessage variant="error" message={error} onClose={() => setError('')} />}

      {isLoading ? (
        <section className="users-card" style={{ padding: '20px' }}>
          <table className="users-table">
            <tbody>
              <TableSkeletonRows rows={4} columns={4} />
            </tbody>
          </table>
        </section>
      ) : !user ? (
        <section className="users-card" style={{ padding: '24px' }}>
          <EmptyState
            title="User not found"
            description="The requested user profile could not be loaded."
            size="sm"
          />
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Top Profile Banner */}
          <section className="users-card" style={{ padding: '20px 22px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <Avatar name={user.fullName} size="lg" />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, textTransform: 'capitalize' }}>{user.fullName}</h2>
                    <StatusBadge
                      status={user.status === 'active' ? 'Active' : 'Inactive'}
                      size="sm"
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px', flexWrap: 'wrap', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Mail size={14} /> {user.email}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Phone size={14} /> {user.phoneNumber || 'Not provided'}
                    </span>
                    {user.platformRoleId ? (
                      <button
                        type="button"
                        className="role-badge role-badge--clickable"
                        title={`View ${user.roleDisplayName || user.role} role details`}
                        onClick={() => navigate(`/roles-permissions/${encodeURIComponent(user.platformRoleId)}`)}
                      >
                        <ShieldCheck size={13} /> {user.roleDisplayName || user.role.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </button>
                    ) : (
                      <span className="role-badge">
                        <ShieldCheck size={13} /> {user.roleDisplayName || user.role.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Account Details & Last Login Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <UserIcon size={16} /> Account Details
              </h3>
              <dl className="user-audit-details">
                <div><dt>User ID</dt><dd>{user.userId || user.id}</dd></div>
                <div>
                  <dt>Role</dt>
                  <dd>
                    {user.platformRoleId ? (
                      <button
                        type="button"
                        className="project-link-inline"
                        title={`View ${user.roleDisplayName || user.role} role details`}
                        onClick={() => navigate(`/roles-permissions/${encodeURIComponent(user.platformRoleId)}`)}
                      >
                        {user.roleDisplayName || user.role.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </button>
                    ) : (user.roleDisplayName || user.role.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))}
                  </dd>
                </div>
                <div><dt>Phone</dt><dd>{user.phoneNumber || 'Not provided'}</dd></div>
                <div>
                  <dt>Created</dt>
                  <dd style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={13} /> {formatDateTime(user.createdAt)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Clock size={16} /> Last Login
              </h3>
              <dl className="user-audit-details">
                <div><dt>Date and time</dt><dd>{formatDateTime(user.lastLoginAt)}</dd></div>
                <div><dt>IP address</dt><dd>{user.lastLoginIp ?? 'Not recorded'}</dd></div>
                <div><dt>Device</dt><dd>{user.lastLoginDevice ?? 'Not recorded'}</dd></div>
              </dl>
            </section>
          </div>

          {/* Assigned Projects */}
          <section className="users-card" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
              <FolderKanban size={16} /> Assigned Projects ({user.assignedProjects?.length || 0})
            </h3>
            {user.assignedProjects?.length ? (
              <ul className="user-audit-project-list">
                {user.assignedProjects.map((project) => (
                  <li key={project.id}>
                    <button
                      type="button"
                      className="project-link-inline"
                      onClick={() => navigate(`/project-management?projectId=${encodeURIComponent(project.id)}`)}
                      title={`View ${projectNameMap[project.id] || project.name || project.id}`}
                    >
                      <strong>{projectNameMap[project.id] || project.name || project.id}</strong>
                    </button>
                    <span>Project ID: {project.id}</span>
                    {project.description && <span>{project.description}</span>}
                    {project.status && <span>Status: {project.status}</span>}
                    {project.assignedAt && <span>Assigned: {formatDateTime(project.assignedAt)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="user-audit-empty">No project assignments are recorded.</p>
            )}
          </section>

          {/* Historical Activity */}
          <section className="users-card" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700 }}>
              Historical Activity ({auditLogs.length})
            </h3>
            {auditError && (
              <p className="user-audit-empty" role="alert">
                Could not load audit activity: {auditError}
              </p>
            )}
            {auditLogs.length ? (
              <ol className="user-audit-timeline">
                {auditLogs.map((activity) => (
                  <li key={activity.id}>
                    <div className="user-audit-activity-heading">
                      <strong>{activity.action}</strong>
                      <time dateTime={activity.createdAt}>{formatDateTime(activity.createdAt)}</time>
                    </div>
                    {activity.description && <p>{activity.description}</p>}
                    {(activity.before != null || activity.after != null) && (
                      <div className="user-audit-change">
                        {activity.before != null && (
                          <div>
                            <span>Before</span>
                            <pre>{formatAuditValue(activity.before)}</pre>
                          </div>
                        )}
                        {activity.after != null && (
                          <div>
                            <span>After</span>
                            <pre>{formatAuditValue(activity.after)}</pre>
                          </div>
                        )}
                      </div>
                    )}
                    {(activity.ipAddress || activity.device) && (
                      <span className="user-audit-activity-meta">
                        {[activity.ipAddress, activity.device].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              !auditError && <p className="user-audit-empty">No historical activity is recorded.</p>
            )}
          </section>
        </div>
      )}
    </ResponsiveLayout>
  );
}

export default UserDetailPage;
