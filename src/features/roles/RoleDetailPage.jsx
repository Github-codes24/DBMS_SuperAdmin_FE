import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { StatusBadge } from '../../components/data-display';
import { EmptyState, TableSkeletonRows } from '../../components/feedback';
import { AlertMessage } from '../../components/notifications';
import { SecondaryButton, BackButton } from '../../components/ui/buttons';
import { PLATFORM_ACTIONS, SIDEBAR_MODULES } from '../../constants/platformModules';
import { getPlatformRoleById } from './platformRolesService';
import './rolesPermissions.css';

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function RoleDetailPage() {
  const { roleId } = useParams();
  const navigate = useNavigate();
  const [role, setRole] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!roleId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError('');
      getPlatformRoleById(roleId, controller.signal)
        .then((data) => {
          setRole(data);
        })
        .catch((err) => {
          if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
          setError(err?.response?.data?.message || err?.message || 'Could not load role details.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [roleId]);

  const permissionSet = new Set(role?.permissions || []);
  const assignedUsers = role?.assignedUsers || [];

  return (
    <ResponsiveLayout
      title={role ? role.displayName || role.name : 'Role Details'}
      description="View role metadata, module privileges, and users currently assigned to this role."
      icon={<ShieldCheck size={24} />}
    >
      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'flex-start' }}>
        <BackButton label="Back to Roles" onClick={() => navigate('/roles-permissions')} />
      </div>
      {error && <AlertMessage variant="error" message={error} onClose={() => setError('')} />}

      {isLoading ? (
        <section className="prm-table-card">
          <table className="prm-table">
            <tbody>
              <TableSkeletonRows rows={4} columns={4} />
            </tbody>
          </table>
        </section>
      ) : !role ? (
        <section className="prm-table-card">
          <EmptyState
            title="Role not found"
            description="The requested role does not exist or may have been deleted."
            size="sm"
          />
        </section>
      ) : (
        <>
          {/* Role Overview Card */}
          <section className="prm-detail-card">
            <div className="prm-detail-header">
              <div>
                <div className="prm-role-name-cell">
                  <h2 className="prm-detail-title">{role.displayName || role.name}</h2>
                  <span className="prm-role-code-pill">{role.name}</span>
                  {(role.isSystem || role.name === 'super_admin') && (
                    <span className="prm-system-badge">
                      <Lock size={11} /> SYSTEM
                    </span>
                  )}
                  <StatusBadge
                    status={role.isActive ? 'active' : 'inactive'}
                    label={role.isActive ? 'Active' : 'Inactive'}
                  />
                </div>
                {role.description && <p className="prm-detail-desc">{role.description}</p>}
              </div>
            </div>

            <div className="prm-detail-meta-grid">
              <div className="prm-detail-meta-item">
                <span className="prm-detail-meta-label">
                  <Calendar size={13} /> Created Date
                </span>
                <strong className="prm-detail-meta-value">{formatDate(role.createdAt)}</strong>
              </div>

              <div className="prm-detail-meta-item">
                <span className="prm-detail-meta-label">
                  <UserCheck size={13} /> Created By
                </span>
                {role.createdBy?.id ? (
                  <Link
                    to={`/users/${encodeURIComponent(role.createdBy.id)}`}
                    className="prm-user-link"
                  >
                    {role.createdBy.name}
                  </Link>
                ) : (
                  <strong className="prm-detail-meta-value">System</strong>
                )}
              </div>

              <div className="prm-detail-meta-item">
                <span className="prm-detail-meta-label">
                  <Users size={13} /> Assigned Users
                </span>
                <strong className="prm-detail-meta-value">{assignedUsers.length}</strong>
              </div>

              <div className="prm-detail-meta-item">
                <span className="prm-detail-meta-label">
                  <ShieldCheck size={13} /> Enabled Permissions
                </span>
                <strong className="prm-detail-meta-value">
                  {role.permissions?.length || 0} / {SIDEBAR_MODULES.length * PLATFORM_ACTIONS.length}
                </strong>
              </div>
            </div>
          </section>

          {/* Assigned Users Card */}
          <section className="prm-table-card">
            <div className="prm-table-header">
              <div>
                <h2>Assigned Users ({assignedUsers.length})</h2>
                <p>Click any user name to open their profile details.</p>
              </div>
            </div>

            {assignedUsers.length === 0 ? (
              <EmptyState
                title="No users assigned"
                description="No users are currently assigned to this role."
                size="sm"
              />
            ) : (
              <div className="prm-table-scroll">
                <table className="prm-table">
                  <thead>
                    <tr>
                      <th>User Name</th>
                      <th>Email</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignedUsers.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <Link
                            to={`/users/${encodeURIComponent(u.id)}`}
                            className="prm-user-link"
                          >
                            {u.name}
                          </Link>
                        </td>
                        <td>{u.email}</td>
                        <td>
                          <StatusBadge
                            status={u.isActive ? 'active' : 'inactive'}
                            label={u.isActive ? 'Active' : 'Inactive'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Module Privileges Matrix */}
          <section className="prm-table-card">
            <div className="prm-table-header">
              <div>
                <h2>Module Privileges</h2>
                <p>Permissions granted by this role across sidebar modules.</p>
              </div>
            </div>

            <div className="prm-matrix-wrap">
              <table className="prm-matrix-table">
                <thead>
                  <tr>
                    <th>Sidebar Module</th>
                    {PLATFORM_ACTIONS.map((act) => (
                      <th key={act.key} style={{ textAlign: 'center' }}>
                        {act.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SIDEBAR_MODULES.map((mod) => (
                    <tr key={mod.key}>
                      <td>
                        <div className="prm-mod-label">{mod.label}</div>
                        <div className="prm-mod-desc">{mod.description}</div>
                      </td>
                      {PLATFORM_ACTIONS.map((act) => {
                        const allowed = permissionSet.has(`${mod.key}:${act.key}`);
                        return (
                          <td key={act.key} style={{ textAlign: 'center' }}>
                            <span
                              className={`prm-perm-readonly ${allowed ? 'is-allowed' : 'is-denied'}`}
                              title={allowed ? 'Allowed' : 'Not Allowed'}
                            >
                              {allowed ? <Check size={14} strokeWidth={2.6} /> : <X size={13} />}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </ResponsiveLayout>
  );
}

export default RoleDetailPage;
