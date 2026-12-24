import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  PhoneCall,
  Plus,
  Eye,
  EyeOff,
  Pencil,
  KeyRound,
  UserCheck,
  Trash2,
  MoreHorizontal,
  RotateCcw,
} from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { hasModulePermission } from '../../constants/platformModules';
import { useToast, useConfirm } from '../../context';
import { AlertMessage } from '../../components/notifications';
import { Modal } from '../../components/overlays';
import { Avatar } from '../../components/data-display';
import { TableSkeletonRows, EmptyState, NoSearchResults } from '../../components/feedback';
import { PrimaryButton, SecondaryButton } from '../../components/ui/buttons';
import { SearchableSelect } from '../../components/ui/forms/SearchableSelect';
import { listVendors } from '../vendors/services/vendorService';
import '../users/users.css';
import {
  createTelecaller,
  deleteTelecaller,
  listTelecallers,
  resetTelecallerPassword,
  updateTelecaller,
  updateTelecallerStatus,
  AuthenticationError,
} from './services/telecallerService';

const PAGE_SIZE = 10;
const emptyForm = {
  telecallerId: '',
  name: '',
  mobileNumber: '',
  email: '',
  vendorId: '',
  region: '',
  status: 'Pending',
  password: '',
};

function toProperName(val) {
  return String(val || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function formatDate(value) {
  if (!value) return '—';
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(ts));
}

function statusPillStyle(status) {
  if (status === 'Active') {
    return {
      background: 'rgba(22, 163, 74, 0.12)',
      color: '#15803d',
      dot: '#16a34a',
    };
  }
  if (status === 'Disabled') {
    return {
      background: 'rgba(220, 38, 38, 0.12)',
      color: '#b91c1c',
      dot: '#dc2626',
    };
  }
  return {
    background: 'rgba(234, 88, 12, 0.12)',
    color: '#c2410c',
    dot: '#ea580c',
  };
}

export default function TelecallersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const authUser = useSelector((state) => state.auth.user);
  const canCreate = hasModulePermission(authUser, 'telecallers', 'create');
  const canModify = hasModulePermission(authUser, 'telecallers', 'modify');
  const canDelete = hasModulePermission(authUser, 'telecallers', 'delete');

  const [telecallers, setTelecallers] = useState([]);
  const [total, setTotal] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [actionMenuState, setActionMenuState] = useState(null);
  const [passwordResetTarget, setPasswordResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState('');
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [vendorFilter, setVendorFilter] = useState(() => searchParams.get('vendorId') || 'All');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'All');
  const [vendorOptions, setVendorOptions] = useState([]);
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p > 0 ? p : 1;
  });

  // Form Modal (Add / Edit)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    listVendors({ page: 1, pageSize: 100 })
      .then((res) => {
        setVendorOptions(Array.isArray(res?.vendors) ? res.vendors : []);
      })
      .catch(() => {
        setVendorOptions([]);
      });
  }, []);

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('search', search.trim());
    if (vendorFilter && vendorFilter !== 'All') next.set('vendorId', vendorFilter);
    if (statusFilter && statusFilter !== 'All') next.set('status', statusFilter);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [search, vendorFilter, statusFilter, page, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    const delay = search.trim() ? 250 : 0;
    const timer = window.setTimeout(() => {
      listTelecallers(
        {
          page,
          pageSize: PAGE_SIZE,
          search: search.trim() || undefined,
          vendorId: vendorFilter !== 'All' ? vendorFilter : undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
        },
        controller.signal
      )
        .then((res) => {
          setTelecallers(res.telecallers);
          setTotal(res.total);
          setActiveCount(res.activeCount);
          setLoadError('');
          setIsLoading(false);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
          if (err instanceof AuthenticationError) {
            navigate('/login', { replace: true });
            return;
          }
          setLoadError(getErrorMessage(err));
          setIsLoading(false);
        });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, search, vendorFilter, statusFilter, reloadKey, navigate]);

  function updateFilter(setter, value) {
    setIsLoading(true);
    setter(value);
    setPage(1);
  }

  function resetFilters() {
    if (!search && vendorFilter === 'All' && statusFilter === 'All') return;
    setIsLoading(true);
    setSearch('');
    setVendorFilter('All');
    setStatusFilter('All');
    setPage(1);
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const allSelected = telecallers.length > 0 && telecallers.every((t) => selectedIds.has(t.id));

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setShowPassword(false);
    setFormError('');
    setIsFormOpen(true);
  }

  function openEdit(t) {
    setEditingId(t.id);
    setForm({
      telecallerId: t.telecallerId || '',
      name: t.fullName,
      mobileNumber: t.mobileNumber,
      email: t.email,
      vendorId: t.vendorId || t.vendor?.id || '',
      region: t.region || '',
      status: t.status || 'Pending',
      password: '',
    });
    setShowPassword(false);
    setFormError('');
    setIsFormOpen(true);
  }

  async function saveTelecaller(event) {
    event.preventDefault();
    const trimmedName = toProperName(form.name);
    const trimmedMobile = form.mobileNumber.trim();
    const trimmedEmail = form.email.trim();
    const trimmedRegion = toProperName(form.region);

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFormError('Full name must be between 2 and 100 characters.');
      return;
    }
    if (!/^[a-zA-Z\u00C0-\u024F\s.'-]+$/.test(trimmedName) || !/[a-zA-Z\u00C0-\u024F]/.test(trimmedName)) {
      setFormError('Full name can only contain letters, spaces, dots, apostrophes, and hyphens.');
      return;
    }
    const mobileDigits = trimmedMobile.replace(/\D/g, '');
    if (!trimmedMobile || !/^\+?[\d\s()-]+$/.test(trimmedMobile) || mobileDigits.length < 10 || mobileDigits.length > 15) {
      setFormError('Enter a valid mobile number with 10 to 15 digits.');
      return;
    }
    if (trimmedEmail.length > 254 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail)) {
      setFormError('Enter a valid email address (maximum 254 characters).');
      return;
    }
    if (!form.vendorId) {
      setFormError('Please select a vendor for this telecaller.');
      return;
    }
    if (!editingId && form.password) {
      if (form.password.length < 8 || form.password.length > 128) {
        setFormError('Password must be between 8 and 128 characters.');
        return;
      }
      if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/\d/.test(form.password)) {
        setFormError('Password must include at least one uppercase letter, one lowercase letter, and one number.');
        return;
      }
    }

    setIsSaving(true);
    setFormError('');
    try {
      const payload = {
        fullName: trimmedName,
        mobileNumber: trimmedMobile,
        email: trimmedEmail,
        vendorId: form.vendorId,
        region: trimmedRegion,
        status: form.status || 'Pending',
      };
      if (editingId) {
        await updateTelecaller(editingId, payload);
        toast.success('Telecaller updated successfully.');
      } else {
        await createTelecaller({
          ...payload,
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success('Telecaller account created successfully.');
      }
      setIsFormOpen(false);
      setEditingId(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      if (err instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setFormError(getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleStatus(t) {
    const nextStatus = t.status === 'Active' ? 'Disabled' : 'Active';
    setActionError('');
    try {
      await updateTelecallerStatus(t.id, nextStatus);
      const msg = `${t.fullName} has been ${nextStatus === 'Active' ? 'activated' : 'disabled'}.`;
      if (nextStatus === 'Active') toast.success(msg);
      else toast.error(msg);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function submitPasswordReset(event) {
    event.preventDefault();
    if (!passwordResetTarget || !newPassword.trim()) {
      setPasswordResetError('A new password is required.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordResetError('Password must be between 8 and 128 characters.');
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordResetError('Password must include at least one uppercase letter, one lowercase letter, and one number.');
      return;
    }
    setIsResettingPassword(true);
    setPasswordResetError('');
    try {
      await resetTelecallerPassword(passwordResetTarget.id, newPassword);
      toast.success(`Password reset for ${passwordResetTarget.fullName}.`);
      setPasswordResetTarget(null);
      setNewPassword('');
    } catch (err) {
      if (err instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setPasswordResetError(getErrorMessage(err));
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function removeTelecaller(t) {
    const confirmed = await confirm({
      title: 'Delete Telecaller',
      message: `Are you sure you want to delete ${t.fullName}? This action cannot be undone.`,
      confirmText: 'Delete Telecaller',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    setActionError('');
    try {
      await deleteTelecaller(t.id);
      toast.success('Telecaller deleted successfully.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  return (
    <ResponsiveLayout
      title="Telecaller Management"
      description="Manage telecaller profiles, mobile numbers, email addresses, assigned regions & status"
      icon={<PhoneCall size={24} />}
      headerActions={
        canCreate ? (
          <PrimaryButton icon={<Plus size={16} />} onClick={openAdd}>
            Add Telecaller
          </PrimaryButton>
        ) : undefined
      }
    >
      <div className="user-management-page">
        {actionError && <AlertMessage type="error" description={actionError} dismissible onClose={() => setActionError('')} />}
        {loadError && <AlertMessage type="error" description={loadError} dismissible onClose={() => setLoadError('')} />}

        <section className="users-card user-filter-card" aria-label="Telecaller search and filters">
          <label className="search-box user-search">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <span className="visually-hidden">Search by ID, name, mobile number, email, region, or vendor</span>
            <input
              type="search"
              placeholder="Search by ID, name, mobile, email, region, vendor..."
              maxLength={100}
              value={search}
              onChange={(e) => updateFilter(setSearch, e.target.value)}
            />
            {search && (
              <button
                className="clear-search"
                type="button"
                onClick={() => updateFilter(setSearch, '')}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </label>
          <div className="user-filters">
            <div className="filter-caption"><span className="filter-glyph" aria-hidden="true">☷</span> Filters</div>
            <div className="filter-select" style={{ minWidth: '190px' }}>
              <SearchableSelect
                options={[
                  { value: 'All', label: 'All vendors' },
                  ...vendorOptions.map((v) => ({
                    value: v.id,
                    label: v.fullName,
                  })),
                ]}
                value={vendorFilter}
                onChange={(val) => updateFilter(setVendorFilter, val || 'All')}
                placeholder="All vendors"
                searchPlaceholder="Search vendor..."
                ariaLabel="Filter by vendor"
              />
            </div>
            <div className="filter-select" style={{ minWidth: '165px' }}>
              <SearchableSelect
                options={[
                  { value: 'All', label: 'All statuses' },
                  { value: 'Active', label: 'Active' },
                  { value: 'Pending', label: 'Pending' },
                  { value: 'Disabled', label: 'Disabled' },
                ]}
                value={statusFilter}
                onChange={(val) => updateFilter(setStatusFilter, val || 'All')}
                placeholder="All statuses"
                searchPlaceholder="Search status..."
                ariaLabel="Filter by status"
              />
            </div>
            <SecondaryButton
              type="button"
              size="sm"
              icon={<RotateCcw size={14} />}
              disabled={!search && vendorFilter === 'All' && statusFilter === 'All'}
              onClick={resetFilters}
            >
              Reset Filters
            </SecondaryButton>
          </div>
        </section>

        <section className="users-card user-table-card" aria-label="Telecaller directory">
          <div className="user-table-heading">
            <div>
              <h2>Platform telecallers</h2>
              <span className="count-pill">{total} telecallers</span>
            </div>
            <span className="table-heading-caption">{activeCount} ACTIVE · TELECALLER DIRECTORY</span>
          </div>
          <div className="table-scroll">
            <table className="users-table user-management-table">
              <thead>
                <tr>
                  <th scope="col" className="user-selection-cell">
                    <input
                      type="checkbox"
                      aria-label="Select all telecallers"
                      checked={allSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(telecallers.map((t) => t.id)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                    />
                  </th>
                  <th scope="col">TELECALLER ID</th>
                  <th scope="col">TELECALLER</th>
                  <th scope="col">VENDOR</th>
                  <th scope="col">EMAIL ADDRESS</th>
                  <th scope="col">PHONE</th>
                  <th scope="col">REGION</th>
                  <th scope="col">STATUS</th>
                  <th scope="col">CREATED DATE</th>
                  <th scope="col" className="actions-col-header">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <TableSkeletonRows rows={PAGE_SIZE} columns={8} hasSelection hasActions />
                ) : telecallers.length === 0 ? (
                  <tr>
                    <td colSpan={10}>
                      {search || statusFilter !== 'All' || vendorFilter !== 'All' ? (
                        <NoSearchResults
                          query={search}
                          onClearSearch={() => {
                            setIsLoading(true);
                            setSearch('');
                            setVendorFilter('All');
                            setStatusFilter('All');
                            setPage(1);
                          }}
                        />
                      ) : (
                        <EmptyState
                          title="No telecallers found"
                          description="Get started by creating the first telecaller account."
                          action={
                            canCreate ? (
                              <button type="button" className="button button--primary" onClick={openAdd}>
                                + Add Telecaller
                              </button>
                            ) : undefined
                          }
                          size="sm"
                        />
                      )}
                    </td>
                  </tr>
                ) : (
                  telecallers.map((t) => {
                    const pill = statusPillStyle(t.status);
                    return (
                      <tr key={t.id}>
                        <td className="user-selection-cell">
                          <input
                            type="checkbox"
                            aria-label={`Select ${t.fullName}`}
                            checked={selectedIds.has(t.id)}
                            onChange={(e) => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(t.id);
                                else next.delete(t.id);
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td><span className="user-id-chip">{t.telecallerId}</span></td>
                        <td>
                          <button
                            type="button"
                            className="user-cell user-cell-link"
                            onClick={() => navigate(`/telecallers/${encodeURIComponent(t.id)}`)}
                            title={`View ${t.fullName}`}
                          >
                            <Avatar name={t.fullName} size="sm" />
                            <span className="user-identity">
                              <strong>{t.fullName}</strong>
                              <span>Telecaller account</span>
                            </span>
                          </button>
                        </td>
                        <td>
                          {t.vendor ? (
                            <button
                              type="button"
                              className="project-link-inline"
                              onClick={() => navigate(`/vendors/${encodeURIComponent(t.vendor.id)}`)}
                              title={`View ${t.vendor.name}`}
                              style={{ textTransform: 'capitalize', fontWeight: 600 }}
                            >
                              {t.vendor.name}
                            </button>
                          ) : (
                            <span className="secondary-cell">—</span>
                          )}
                        </td>
                        <td>
                          <span className="user-email">
                            <span className="email-glyph" aria-hidden="true">✉</span>
                            {t.email}
                          </span>
                        </td>
                        <td className="secondary-cell">{t.mobileNumber || '—'}</td>
                        <td className="secondary-cell" style={{ textTransform: 'capitalize' }}>
                          {t.region || '—'}
                        </td>
                        <td>
                          {t.status === 'Pending' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '999px',
                                background: pill.background,
                                color: pill.color,
                                fontSize: '12px',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: pill.dot }} />
                              Pending
                            </span>
                          ) : (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={t.status === 'Active'}
                              aria-label={`Toggle ${t.fullName} status (currently ${t.status === 'Active' ? 'Active' : 'Inactive'})`}
                              title={
                                !canModify
                                  ? 'No permission to modify status'
                                  : t.status === 'Active'
                                    ? 'Click to deactivate telecaller'
                                    : 'Click to activate telecaller'
                              }
                              disabled={!canModify}
                              className={`user-status-toggle ${
                                t.status === 'Active'
                                  ? 'user-status-toggle--active'
                                  : 'user-status-toggle--inactive'
                              }`}
                              onClick={() => canModify && void toggleStatus(t)}
                            >
                              <span className="user-status-toggle__track" aria-hidden="true">
                                <span className="user-status-toggle__thumb" />
                              </span>
                              <span className="user-status-toggle__label">
                                {t.status === 'Active' ? 'Active' : 'Inactive'}
                              </span>
                            </button>
                          )}
                        </td>
                        <td className="secondary-cell date-cell">
                          <div className="created-date-stack">
                            <span>{formatDate(t.createdAt)}</span>
                            {t.createdBy ? (
                              <span className="created-by-meta">
                                Created by{' '}
                                <button
                                  type="button"
                                  className="created-by-link"
                                  title={`View ${t.createdBy.name}`}
                                  onClick={() => navigate(`/users/${encodeURIComponent(t.createdBy.id)}`)}
                                >
                                  {t.createdBy.name}
                                </button>
                              </span>
                            ) : (
                              <span className="created-by-meta">Created by System</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="user-actions-menu-wrap">
                            <button
                              type="button"
                              className="user-actions-trigger"
                              aria-haspopup="menu"
                              aria-expanded={actionMenuState?.telecaller?.id === t.id}
                              aria-label={`Actions for ${t.fullName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (actionMenuState?.telecaller?.id === t.id) {
                                  setActionMenuState(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const openUpwards = rect.bottom + 200 > window.innerHeight;
                                setActionMenuState({
                                  telecaller: t,
                                  top: openUpwards ? undefined : rect.bottom + 6,
                                  bottom: openUpwards ? window.innerHeight - rect.top + 6 : undefined,
                                  right: Math.max(12, window.innerWidth - rect.right),
                                });
                              }}
                            >
                              <MoreHorizontal size={15} aria-hidden="true" />
                              <span>Actions</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>
              Showing <strong>{total ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, total)}</strong> of{' '}
              <strong>{total}</strong> telecallers
            </span>
            <div className="pagination">
              <button
                className="page-button"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ‹
              </button>
              <span>
                Page <strong>{page}</strong> of <strong>{pageCount}</strong>
              </span>
              <button
                className="page-button"
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                ›
              </button>
            </div>
          </div>
        </section>

        <footer className="user-page-footer">DBMS SUPER ADMIN <span>•</span> TELECALLER DIRECTORY</footer>

        <Modal
          isOpen={Boolean(passwordResetTarget)}
          onClose={() => !isResettingPassword && setPasswordResetTarget(null)}
          kicker="TELECALLER CREDENTIALS"
          title="Reset telecaller password"
          description={passwordResetTarget ? `Set a new password for ${passwordResetTarget.fullName}` : undefined}
          size="sm"
        >
          <form className="user-form" onSubmit={submitPasswordReset} noValidate>
            {passwordResetError && <div className="inline-alert inline-alert--error" role="alert">{passwordResetError}</div>}
            <label className="field">
              <span>New password <span className="required-mark">*</span></span>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    setPasswordResetError('');
                  }}
                  style={{ width: '100%', paddingRight: '38px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword((prev) => !prev)}
                  aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    background: 'none',
                    border: 0,
                    padding: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: '#64748b',
                    cursor: 'pointer',
                  }}
                >
                  {showResetPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <SecondaryButton onClick={() => !isResettingPassword && setPasswordResetTarget(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={isResettingPassword} isLoading={isResettingPassword} loadingText="Resetting...">
                Reset password
              </PrimaryButton>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={isFormOpen}
          onClose={() => !isSaving && setIsFormOpen(false)}
          kicker="TELECALLER ACCOUNT"
          title={editingId ? 'Edit telecaller account' : 'Add new telecaller account'}
          size="lg"
        >
          <form className="user-form" onSubmit={saveTelecaller} noValidate>
            <p className="form-demo-hint">Telecallers operate under an assigned vendor in the platform directory.</p>
            {formError && <div className="inline-alert inline-alert--error" role="alert">{formError}</div>}
            {editingId ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <label className="field">
                  <span>Telecaller ID</span>
                  <input
                    type="text"
                    value={form.telecallerId}
                    readOnly
                    disabled
                    style={{ background: '#f8fafc', color: '#64748b', cursor: 'not-allowed' }}
                  />
                </label>
                <label className="field">
                  <span>Full Name <span className="required-mark">*</span></span>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Anand Kumar"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    required
                  />
                </label>
              </div>
            ) : (
              <label className="field">
                <span>Full Name <span className="required-mark">*</span></span>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Anand Kumar"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </label>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label className="field">
                <span>Mobile Number <span className="required-mark">*</span></span>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={20}
                  placeholder="e.g. 9876543210"
                  value={form.mobileNumber}
                  onChange={(e) => setForm((f) => ({ ...f, mobileNumber: e.target.value }))}
                  required
                />
              </label>
              <label className="field">
                <span>Email Address <span className="required-mark">*</span></span>
                <input
                  type="email"
                  maxLength={254}
                  placeholder="e.g. anand.kumar@lts.com"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </label>
            </div>
            <div className="field">
              <span>Assigned Vendor <span className="required-mark">*</span></span>
              <SearchableSelect
                options={vendorOptions.map((v) => ({
                  value: v.id,
                  label: `${v.fullName}${v.vendorId ? ` (${v.vendorId})` : ''}`,
                }))}
                value={form.vendorId}
                onChange={(val) => setForm((f) => ({ ...f, vendorId: val || '' }))}
                placeholder="-- Select Vendor --"
                searchPlaceholder="Search vendor..."
                ariaLabel="Assigned Vendor"
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label className="field">
                <span>Assigned Region / Area</span>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="e.g. North Region"
                  value={form.region}
                  onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                />
              </label>
              <div className="field">
                <span>Account Status</span>
                <SearchableSelect
                  options={[
                    { value: 'Pending', label: 'Pending' },
                    { value: 'Active', label: 'Active' },
                    { value: 'Disabled', label: 'Disabled' },
                  ]}
                  value={form.status}
                  onChange={(val) => setForm((f) => ({ ...f, status: val || 'Pending' }))}
                  placeholder="Pending"
                  searchPlaceholder="Search status..."
                  ariaLabel="Account Status"
                />
              </div>
            </div>
            {!editingId && (
              <label className="field">
                <span>Password</span>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={128}
                    placeholder="Enter telecaller login password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    style={{ width: '100%', paddingRight: '38px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      background: 'none',
                      border: 0,
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      color: '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            )}
            <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <SecondaryButton onClick={() => !isSaving && setIsFormOpen(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={isSaving} isLoading={isSaving} loadingText="Saving...">
                {editingId ? 'Save changes' : 'Create telecaller'}
              </PrimaryButton>
            </div>
          </form>
        </Modal>
      </div>

      {actionMenuState &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="user-actions-backdrop" onClick={() => setActionMenuState(null)} />
            <div
              className="user-actions-dropdown user-actions-dropdown--portal"
              role="menu"
              style={{
                position: 'fixed',
                top: actionMenuState.top,
                bottom: actionMenuState.bottom,
                right: actionMenuState.right,
              }}
            >
              <button
                type="button"
                role="menuitem"
                className="user-actions-item user-actions-item--view"
                onClick={() => {
                  const target = actionMenuState.telecaller;
                  setActionMenuState(null);
                  navigate(`/telecallers/${encodeURIComponent(target.id)}`);
                }}
              >
                <Eye size={14} aria-hidden="true" />
                <span>View Details</span>
              </button>
              {canModify && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--edit"
                  onClick={() => {
                    const target = actionMenuState.telecaller;
                    setActionMenuState(null);
                    openEdit(target);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Telecaller</span>
                </button>
              )}
              {canModify && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--reset"
                  onClick={() => {
                    const target = actionMenuState.telecaller;
                    setActionMenuState(null);
                    setPasswordResetTarget(target);
                    setNewPassword('');
                    setShowResetPassword(false);
                    setPasswordResetError('');
                  }}
                >
                  <KeyRound size={14} aria-hidden="true" />
                  <span>Reset Password</span>
                </button>
              )}
              {canModify && actionMenuState.telecaller.status === 'Pending' && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item"
                  style={{ color: '#15803d' }}
                  onClick={() => {
                    const target = actionMenuState.telecaller;
                    setActionMenuState(null);
                    void toggleStatus(target);
                  }}
                >
                  <UserCheck size={14} aria-hidden="true" />
                  <span>Activate Account</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--delete"
                  onClick={() => {
                    const target = actionMenuState.telecaller;
                    setActionMenuState(null);
                    void removeTelecaller(target);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete Telecaller</span>
                </button>
              )}
            </div>
          </>,
          document.body
        )}
    </ResponsiveLayout>
  );
}
