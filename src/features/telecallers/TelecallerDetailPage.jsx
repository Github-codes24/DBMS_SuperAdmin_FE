import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PhoneCall, Mail, Phone, MapPin, Calendar, Clock } from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { Avatar, StatusBadge } from '../../components/data-display';
import { AlertMessage } from '../../components/notifications';
import { TableSkeletonRows } from '../../components/feedback';
import { BackButton } from '../../components/ui/buttons';
import { getTelecaller, getTelecallerAudit, AuthenticationError } from './services/telecallerService';
import '../users/users.css';

function formatDateTime(value) {
  if (!value) return 'Not recorded';
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp)
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

export default function TelecallerDetailPage() {
  const { telecallerId } = useParams();
  const navigate = useNavigate();
  const [telecaller, setTelecaller] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!telecallerId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError('');
      Promise.all([
        getTelecaller(telecallerId),
        getTelecallerAudit(telecallerId, 1, 50).catch(() => []),
      ])
        .then(([data, logs]) => {
          if (cancelled) return;
          setTelecaller(data);
          setAuditLogs(Array.isArray(logs) ? logs : []);
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof AuthenticationError) {
            navigate('/login', { replace: true });
            return;
          }
          setError(err?.message || 'Could not load telecaller details.');
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [telecallerId, navigate]);

  return (
    <ResponsiveLayout
      title={telecaller ? telecaller.fullName : 'Telecaller Profile & Audit'}
      description="Complete telecaller profile, region assignment, and historical activity."
      icon={<PhoneCall size={24} />}
    >
      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'flex-start' }}>
        <BackButton label="Back to Telecallers" onClick={() => navigate('/telecallers')} />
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
      ) : !telecaller ? (
        <section className="users-card" style={{ padding: '28px', textAlign: 'center' }}>
          <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>Telecaller not found.</p>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="users-card" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <Avatar name={telecaller.fullName} size="lg" />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, textTransform: 'capitalize' }}>
                    {telecaller.fullName}
                  </h2>
                  <StatusBadge status={telecaller.status === 'Active' ? 'Active' : 'Inactive'} label={telecaller.status} size="sm" />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '6px', flexWrap: 'wrap', fontSize: '0.85rem', color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Mail size={14} /> {telecaller.email}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Phone size={14} /> {telecaller.mobileNumber}
                  </span>
                  {telecaller.region && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', textTransform: 'capitalize' }}>
                      <MapPin size={14} /> {telecaller.region}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <PhoneCall size={16} /> Telecaller Details
              </h3>
              <dl className="user-audit-details">
                <div><dt>Telecaller ID</dt><dd>{telecaller.telecallerId}</dd></div>
                <div>
                  <dt>Assigned Vendor</dt>
                  <dd>
                    {telecaller.vendor ? (
                      <button
                        type="button"
                        className="project-link-inline"
                        onClick={() => navigate(`/vendors/${encodeURIComponent(telecaller.vendor.id)}`)}
                        style={{ textTransform: 'capitalize' }}
                      >
                        <strong>{telecaller.vendor.name}</strong>
                      </button>
                    ) : (
                      'Not assigned'
                    )}
                  </dd>
                </div>
                <div><dt>Mobile Number</dt><dd>{telecaller.mobileNumber || 'Not provided'}</dd></div>
                <div><dt>Assigned Region</dt><dd style={{ textTransform: 'capitalize' }}>{telecaller.region || 'Not assigned'}</dd></div>
                <div>
                  <dt>Created</dt>
                  <dd style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={13} /> {formatDateTime(telecaller.createdAt)}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="users-card" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Clock size={16} /> Last Login
              </h3>
              <dl className="user-audit-details">
                <div><dt>Date and time</dt><dd>{formatDateTime(telecaller.lastLoginAt)}</dd></div>
                <div><dt>IP address</dt><dd>{telecaller.lastLoginIp ?? 'Not recorded'}</dd></div>
                <div><dt>Device</dt><dd>{telecaller.lastLoginDevice ?? 'Not recorded'}</dd></div>
              </dl>
            </section>
          </div>

          <section className="users-card" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '1rem', fontWeight: 700 }}>
              Historical Activity ({auditLogs.length})
            </h3>
            {auditLogs.length ? (
              <ol className="user-audit-activity-list">
                {auditLogs.map((activity) => (
                  <li key={activity.id}>
                    <div className="user-audit-activity-heading">
                      <strong>{activity.action}</strong>
                      <time dateTime={activity.createdAt}>{formatDateTime(activity.createdAt)}</time>
                    </div>
                    {activity.description && <p>{activity.description}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="user-audit-empty">No historical activity is recorded.</p>
            )}
          </section>
        </div>
      )}
    </ResponsiveLayout>
  );
}
