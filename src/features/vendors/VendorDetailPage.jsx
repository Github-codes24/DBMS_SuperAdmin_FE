import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Store,
  Mail,
  Phone,
  Calendar,
  FolderKanban,
  Clock,
  PhoneCall,
  ChevronRight,
} from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { Avatar, StatusBadge } from '../../components/data-display';
import { AlertMessage } from '../../components/notifications';
import { TableSkeletonRows } from '../../components/feedback';
import { BackButton } from '../../components/ui/buttons';
import { getVendor, getVendorAudit, AuthenticationError } from './services/vendorService';
import { listProjects } from '../projects/projectService';
import { listTelecallers } from '../telecallers/services/telecallerService';
import '../users/users.css';

function formatDateTime(value) {
  if (!value) return 'Not recorded';
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp)
    ? value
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

export default function VendorDetailPage() {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const [vendor, setVendor] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [assignedTelecallers, setAssignedTelecallers] = useState([]);
  const [assignedTelecallersTotal, setAssignedTelecallersTotal] = useState(0);
  const [projectSearch, setProjectSearch] = useState('');
  const [telecallerSearch, setTelecallerSearch] = useState('');
  const [projectNameMap, setProjectNameMap] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [auditError, setAuditError] = useState('');

  useEffect(() => {
    if (!vendorId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError('');
      setAuditError('');

      Promise.all([
        getVendor(vendorId),
        getVendorAudit(vendorId, 1, 50).catch((err) => {
          if (!cancelled) setAuditError(err?.message || 'Could not load audit activity.');
          return [];
        }),
        listProjects().catch(() => []),
        listTelecallers({ vendorId, page: 1, pageSize: 100 }).catch(() => ({ telecallers: [], total: 0 })),
      ])
        .then(([vendorData, logs, projects, telecallerRes]) => {
          if (cancelled) return;
          const pMap = {};
          (projects || []).forEach((p) => {
            const id = p.id || p._id || p.projectId;
            if (id) pMap[id] = p.name;
          });
          setProjectNameMap(pMap);
          setVendor(vendorData);
          const tcList = Array.isArray(telecallerRes?.telecallers) ? telecallerRes.telecallers : [];
          setAssignedTelecallers(tcList);
          setAssignedTelecallersTotal(Number(telecallerRes?.total ?? tcList.length));
          setAuditLogs(
            Array.isArray(logs) && logs.length > 0 ? logs : vendorData.activityHistory ?? []
          );
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof AuthenticationError) {
            navigate('/login', { replace: true });
            return;
          }
          setError(err?.message || 'Could not load vendor details.');
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [vendorId, navigate]);

  return (
    <ResponsiveLayout
      title={vendor ? vendor.fullName : 'Vendor Profile & Audit'}
      description="Complete vendor profile, assigned projects, and historical audit activity."
      icon={<Store size={24} />}
    >
      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'flex-start' }}>
        <BackButton label="Back to Vendors" onClick={() => navigate('/vendors')} />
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
      ) : !vendor ? (
        <section className="users-card" style={{ padding: '28px', textAlign: 'center' }}>
          <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>Vendor not found.</p>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="users-card" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <Avatar name={vendor.fullName} size="lg" />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, textTransform: 'capitalize' }}>{vendor.fullName}</h2>
                    <StatusBadge status={vendor.status === 'active' ? 'Active' : 'Inactive'} size="sm" />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px', flexWrap: 'wrap', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Mail size={14} /> {vendor.email}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Phone size={14} /> {vendor.phoneNumber || 'Not provided'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Store size={16} /> Vendor Details
              </h3>
              <dl className="user-audit-details">
                <div><dt>Vendor ID</dt><dd>{vendor.vendorId || vendor.id}</dd></div>
                <div><dt>Phone</dt><dd>{vendor.phoneNumber || 'Not provided'}</dd></div>
                <div><dt>State</dt><dd>{vendor.state || 'Not provided'}</dd></div>
                <div><dt>City</dt><dd>{vendor.city || 'Not provided'}</dd></div>
                <div><dt>Pincode</dt><dd>{vendor.pincode || 'Not provided'}</dd></div>
                <div><dt>Verification Date</dt><dd>{vendor.verificationDate ? formatDateTime(vendor.verificationDate) : 'Not recorded'}</dd></div>
                <div>
                  <dt>Created</dt>
                  <dd style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={13} /> {formatDateTime(vendor.createdAt)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Clock size={16} /> Last Login
              </h3>
              <dl className="user-audit-details">
                <div><dt>Date and time</dt><dd>{formatDateTime(vendor.lastLoginAt)}</dd></div>
                <div><dt>IP address</dt><dd>{vendor.lastLoginIp ?? 'Not recorded'}</dd></div>
                <div><dt>Device</dt><dd>{vendor.lastLoginDevice ?? 'Not recorded'}</dd></div>
              </dl>
            </section>
          </div>

          <div className="vendor-assigned-grid">
            <section className="users-card" style={{ padding: '18px 20px' }}>
              <div className="vendor-assigned-header">
                <h3>
                  <FolderKanban size={16} /> Assigned Projects
                </h3>
                <span className="vendor-assigned-count">{vendor.assignedProjects?.length || 0}</span>
              </div>
              {vendor.assignedProjects?.length ? (
                <>
                  <input
                    type="search"
                    className="vendor-assigned-search"
                    placeholder="Search assigned projects..."
                    aria-label="Search assigned projects"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                  />
                  <div className="vendor-assigned-scroll">
                    {(() => {
                      const filteredProjects = vendor.assignedProjects.filter((project) => {
                        const q = projectSearch.trim().toLowerCase();
                        if (!q) return true;
                        const name = (projectNameMap[project.id] || project.name || project.id).toLowerCase();
                        return name.includes(q) || String(project.id).toLowerCase().includes(q);
                      });
                      if (!filteredProjects.length) {
                        return <p className="user-audit-empty">No matching projects found.</p>;
                      }
                      return (
                        <ul className="vendor-assigned-list">
                          {filteredProjects.map((project) => {
                            const projectName = projectNameMap[project.id] || project.name || project.id;
                            return (
                              <li key={project.id}>
                                <button
                                  type="button"
                                  className="vendor-assigned-card"
                                  onClick={() => navigate(`/project-management?projectId=${encodeURIComponent(project.id)}`)}
                                  title={`View ${projectName}`}
                                >
                                  <div className="vendor-assigned-card__left">
                                    <span className="vendor-assigned-card__icon" aria-hidden="true">
                                      <FolderKanban size={16} />
                                    </span>
                                    <div className="vendor-assigned-card__info">
                                      <span className="vendor-assigned-card__title">{projectName}</span>
                                      <span className="vendor-assigned-card__meta">
                                        <span className="user-id-chip" style={{ fontSize: '11px', padding: '1px 7px' }}>
                                          {project.id}
                                        </span>
                                      </span>
                                    </div>
                                  </div>
                                  <span className="vendor-assigned-card__right" aria-hidden="true">
                                    <ChevronRight size={16} />
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      );
                    })()}
                  </div>
                </>
              ) : (
                <p className="user-audit-empty">No project assignments are recorded.</p>
              )}
            </section>

            <section className="users-card" style={{ padding: '18px 20px' }}>
              <div className="vendor-assigned-header">
                <h3>
                  <PhoneCall size={16} /> Assigned Telecallers
                </h3>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  {assignedTelecallersTotal > 0 && (
                    <button
                      type="button"
                      className="project-link-inline"
                      style={{ fontSize: '12px', fontWeight: 600 }}
                      onClick={() => navigate(`/telecallers?vendorId=${encodeURIComponent(vendor.id)}`)}
                    >
                      View all
                    </button>
                  )}
                  <span className="vendor-assigned-count">{assignedTelecallersTotal}</span>
                </div>
              </div>
              {assignedTelecallers.length ? (
                <>
                  <input
                    type="search"
                    className="vendor-assigned-search"
                    placeholder="Search assigned telecallers..."
                    aria-label="Search assigned telecallers"
                    value={telecallerSearch}
                    onChange={(e) => setTelecallerSearch(e.target.value)}
                  />
                  <div className="vendor-assigned-scroll">
                    {(() => {
                      const filteredTelecallers = assignedTelecallers.filter((tc) => {
                        const q = telecallerSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          (tc.fullName || '').toLowerCase().includes(q) ||
                          (tc.telecallerId || '').toLowerCase().includes(q) ||
                          (tc.mobileNumber || '').toLowerCase().includes(q) ||
                          (tc.region || '').toLowerCase().includes(q)
                        );
                      });
                      if (!filteredTelecallers.length) {
                        return <p className="user-audit-empty">No matching telecallers found.</p>;
                      }
                      return (
                        <ul className="vendor-assigned-list">
                          {filteredTelecallers.map((tc) => {
                            const isTcActive = tc.status === 'Active';
                            const isTcDisabled = tc.status === 'Disabled';
                            const pillStyle = isTcActive
                              ? { bg: 'rgba(22, 163, 74, 0.12)', color: '#15803d', dot: '#16a34a' }
                              : isTcDisabled
                                ? { bg: 'rgba(220, 38, 38, 0.12)', color: '#b91c1c', dot: '#dc2626' }
                                : { bg: 'rgba(234, 88, 12, 0.12)', color: '#c2410c', dot: '#ea580c' };
                            return (
                              <li key={tc.id}>
                                <button
                                  type="button"
                                  className="vendor-assigned-card"
                                  onClick={() => navigate(`/telecallers/${encodeURIComponent(tc.id)}`)}
                                  title={`View ${tc.fullName}`}
                                >
                                  <div className="vendor-assigned-card__left">
                                    <Avatar name={tc.fullName} size="sm" />
                                    <div className="vendor-assigned-card__info">
                                      <span className="vendor-assigned-card__title">{tc.fullName}</span>
                                      <span className="vendor-assigned-card__meta">
                                        <span className="user-id-chip" style={{ fontSize: '11px', padding: '1px 7px' }}>
                                          {tc.telecallerId}
                                        </span>
                                        {tc.mobileNumber && <span>{tc.mobileNumber}</span>}
                                        {tc.region && <span style={{ textTransform: 'capitalize' }}>· {tc.region}</span>}
                                      </span>
                                    </div>
                                  </div>
                                  <span className="vendor-assigned-card__right">
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        padding: '3px 9px',
                                        borderRadius: '999px',
                                        background: pillStyle.bg,
                                        color: pillStyle.color,
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: pillStyle.dot }} />
                                      {tc.status === 'Disabled' ? 'Inactive' : tc.status}
                                    </span>
                                    <ChevronRight size={16} aria-hidden="true" />
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      );
                    })()}
                  </div>
                </>
              ) : (
                <p className="user-audit-empty">No telecallers are assigned to this vendor.</p>
              )}
            </section>
          </div>

          <section className="users-card" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700 }}>
              Historical Activity ({auditLogs.length})
            </h3>
            {auditError && <p className="user-audit-empty">{auditError}</p>}
            {auditLogs.length ? (
              <ol className="user-audit-activity-list">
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
