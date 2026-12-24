import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Check,
  Eye,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { useConfirm, useToast } from '../../context';
import { StatusBadge } from '../../components/data-display';
import { EmptyState, TableSkeletonRows } from '../../components/feedback';
import { AlertMessage } from '../../components/notifications';
import { Modal } from '../../components/overlays';
import { PrimaryButton, SecondaryButton } from '../../components/ui/buttons';
import { SearchableSelect } from '../../components/ui/forms/SearchableSelect';
import {
  PLATFORM_ACTIONS,
  SIDEBAR_MODULES,
  normalizeRoleName,
  hasModulePermission,
} from '../../constants/platformModules';
import {
  createPlatformRole,
  deletePlatformRole,
  listPlatformRoles,
  togglePlatformRoleStatus,
  updatePlatformRole,
} from './platformRolesService';
import './rolesPermissions.css';

const PAGE_SIZE = 8;

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses', sublabel: 'Show active and inactive roles' },
  { value: 'active', label: 'Active Only', sublabel: 'Assignable to new users' },
  { value: 'inactive', label: 'Inactive Only', sublabel: 'Hidden from user creation dropdown' },
];

function getErrorMessage(err, fallback = 'Something went wrong.') {
  return (
    err?.response?.data?.message ||
    err?.response?.data?.error?.message ||
    err?.message ||
    fallback
  );
}

function formatCreatedDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function RolesPermissionsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const authUser = useSelector((state) => state.auth.user);
  const canCreateRole = hasModulePermission(authUser, 'roles', 'create');
  const canModifyRole = hasModulePermission(authUser, 'roles', 'modify');
  const canDeleteRole = hasModulePermission(authUser, 'roles', 'delete');
  const [actionMenuState, setActionMenuState] = useState(null);
  const { confirm } = useConfirm();

  // URL-synced filters & pagination
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'all');
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p > 0 ? p : 1;
  });

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('search', search.trim());
    if (statusFilter && statusFilter !== 'all') next.set('status', statusFilter);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [search, statusFilter, page, setSearchParams]);

  // List state
  const [roles, setRoles] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: PAGE_SIZE,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Modal state (add | edit | view)
  const [modalMode, setModalMode] = useState(null);
  const [activeRole, setActiveRole] = useState(null);
  const [roleNameInput, setRoleNameInput] = useState('');
  const [roleDescriptionInput, setRoleDescriptionInput] = useState('');
  const [roleIsActiveInput, setRoleIsActiveInput] = useState(true);
  const [selectedPermissions, setSelectedPermissions] = useState(() => new Set());
  const [modalError, setModalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const normalizedPreview = useMemo(() => normalizeRoleName(roleNameInput), [roleNameInput]);

  const loadRoles = useCallback(
    async (signal) => {
      setIsLoading(true);
      setApiError('');
      try {
        const data = await listPlatformRoles(
          {
            search: search.trim() || undefined,
            status: statusFilter,
            page,
            limit: PAGE_SIZE,
          },
          signal
        );
        setRoles(data.roles || []);
        setPagination(
          data.pagination || {
            total: 0,
            page: 1,
            limit: PAGE_SIZE,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          }
        );
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setApiError(getErrorMessage(err, 'Could not load roles.'));
      } finally {
        setIsLoading(false);
      }
    },
    [search, statusFilter, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadRoles(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadRoles]);

  function openAddModal() {
    setModalMode('add');
    setActiveRole(null);
    setRoleNameInput('');
    setRoleDescriptionInput('');
    setRoleIsActiveInput(true);
    setSelectedPermissions(new Set());
    setModalError('');
  }

  function openEditModal(role) {
    if (role.isSystem || role.name === 'super_admin') return;
    setModalMode('edit');
    setActiveRole(role);
    setRoleNameInput(role.displayName || role.name);
    setRoleDescriptionInput(role.description || '');
    setRoleIsActiveInput(role.isActive !== false);
    setSelectedPermissions(new Set(role.permissions || []));
    setModalError('');
  }

  function closeModal() {
    if (isSubmitting) return;
    setModalMode(null);
    setActiveRole(null);
    setModalError('');
  }

  function togglePermission(permKey) {
    if (modalMode === 'view') return;
    const [moduleKey, actionKey] = permKey.split(':');
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(permKey)) {
        next.delete(permKey);
        if (actionKey === 'view') {
          PLATFORM_ACTIONS.forEach((a) => next.delete(`${moduleKey}:${a.key}`));
        }
      } else {
        next.add(permKey);
        if (actionKey && actionKey !== 'view') {
          next.add(`${moduleKey}:view`);
        }
      }
      return next;
    });
  }

  function toggleModuleRow(moduleKey) {
    if (modalMode === 'view') return;
    const keys = PLATFORM_ACTIONS.map((a) => `${moduleKey}:${a.key}`);
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      const allChecked = keys.every((k) => next.has(k));
      keys.forEach((k) => {
        if (allChecked) next.delete(k);
        else next.add(k);
      });
      return next;
    });
  }

  function toggleAllPermissions() {
    if (modalMode === 'view') return;
    const allKeys = SIDEBAR_MODULES.flatMap((m) =>
      PLATFORM_ACTIONS.map((a) => `${m.key}:${a.key}`)
    );
    setSelectedPermissions((prev) => {
      const allChecked = allKeys.every((k) => prev.has(k));
      return allChecked ? new Set() : new Set(allKeys);
    });
  }

  async function handleSaveRole(e) {
    e.preventDefault();
    if (modalMode === 'view') return;

    const norm = normalizeRoleName(roleNameInput);
    if (!norm || norm.length < 2) {
      setModalError('Please enter a valid role name (at least 2 letters or numbers).');
      return;
    }

    setIsSubmitting(true);
    setModalError('');
    const payload = {
      name: roleNameInput.trim(),
      description: roleDescriptionInput.trim(),
      permissions: Array.from(selectedPermissions),
      isActive: roleIsActiveInput,
    };

    try {
      if (modalMode === 'add') {
        const created = await createPlatformRole(payload);
        toast.success(`Role "${created.displayName || created.name}" created successfully.`);
      } else if (modalMode === 'edit' && activeRole) {
        const updated = await updatePlatformRole(activeRole.id, payload);
        toast.success(`Role "${updated.displayName || updated.name}" updated. Active users synced.`);
      }
      setModalMode(null);
      setActiveRole(null);
      await loadRoles();
    } catch (err) {
      setModalError(getErrorMessage(err, 'Failed to save role.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(role) {
    if (role.isSystem || role.name === 'super_admin') return;
    const nextActive = !role.isActive;
    const label = role.displayName || role.name;
    setTogglingId(role.id);
    setApiError('');
    try {
      await togglePlatformRoleStatus(role.id, nextActive);
      if (nextActive) {
        toast.success(<strong>Role "{label}" is now Active.</strong>);
      } else {
        toast.error(<strong>Role "{label}" is now Inactive.</strong>);
      }
      await loadRoles();
    } catch (err) {
      const msg = getErrorMessage(err, 'Could not update role status.');
      setApiError(msg);
      toast.error(msg);
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteRole(role) {
    if (role.isSystem || role.name === 'super_admin') return;
    const ok = await confirm({
      title: `Delete Role "${role.name}"?`,
      message:
        role.assignedUserCount > 0
          ? `This role is currently assigned to ${role.assignedUserCount} user(s) and cannot be deleted until reassigned.`
          : `This will permanently delete "${role.name}". This action cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      variant: 'danger',
    });
    if (!ok) return;

    setDeletingId(role.id);
    setApiError('');
    try {
      await deletePlatformRole(role.id);
      toast.success(`Role "${role.name}" permanently deleted.`);
      await loadRoles();
    } catch (err) {
      const msg = getErrorMessage(err, 'Could not delete role.');
      setApiError(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  }

  function resetFilters() {
    setSearch('');
    setStatusFilter('all');
    setPage(1);
  }

  const allSelectedCount = selectedPermissions.size;
  const totalAvailableCount = SIDEBAR_MODULES.length * PLATFORM_ACTIONS.length;

  return (
    <ResponsiveLayout
      title="Roles & Permissions"
      description="Create roles with sidebar module privileges. Changes reflect in real time via WebSocket."
      icon={<ShieldCheck size={24} />}
      headerActions={
        canCreateRole ? (
          <PrimaryButton type="button" icon={<Plus size={15} />} onClick={openAddModal}>
            Add Role
          </PrimaryButton>
        ) : undefined
      }
    >
      {apiError && (
        <AlertMessage variant="error" message={apiError} onClose={() => setApiError('')} />
      )}

      {/* Filter & Search Bar */}
      <section className="prm-toolbar-card">
        <div className="prm-toolbar-row">
          <div className="prm-search-box">
            <Search size={15} className="prm-search-icon" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search role by name or description..."
              aria-label="Search roles"
            />
          </div>

          <div className="prm-filter-select">
            <SearchableSelect
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              placeholder="Filter by status"
              searchPlaceholder="Filter status..."
              ariaLabel="Filter roles by status"
            />
          </div>

          {(search || statusFilter !== 'all') && (
            <SecondaryButton type="button" icon={<RotateCcw size={14} />} onClick={resetFilters}>
              Reset
            </SecondaryButton>
          )}
        </div>
      </section>

      {/* Roles Table */}
      <section className="prm-table-card">
        <div className="prm-table-header">
          <div>
            <h2>Platform Roles ({pagination.total})</h2>
            <p>
              Predefined <code>super_admin</code> has full platform privileges and is locked from edits or deletion.
            </p>
          </div>
        </div>

        <div className="prm-table-scroll">
          <table className="prm-table">
            <thead>
              <tr>
                <th>Role Name</th>
                <th>Module Privileges</th>
                <th>Users</th>
                <th>Created By & Date</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <TableSkeletonRows rows={5} columns={6} />
              ) : roles.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', border: 'none' }}>
                    <EmptyState
                      title="No roles found"
                      description={
                        search || statusFilter !== 'all'
                          ? 'Try adjusting your search or status filter.'
                          : 'Click "Add Role" to create your first platform role.'
                      }
                      size="sm"
                    />
                  </td>
                </tr>
              ) : (
                roles.map((role) => {
                  const isSystem = Boolean(role.isSystem || role.name === 'super_admin');
                  const moduleSummary = SIDEBAR_MODULES.filter((m) =>
                    PLATFORM_ACTIONS.some((a) => role.permissions?.includes(`${m.key}:${a.key}`))
                  );

                  return (
                    <tr key={role.id}>
                      <td>
                        <div className="prm-role-name-stack">
                          <div className="prm-role-name-cell">
                            <button
                              type="button"
                              className="prm-role-name-link"
                              title={`View ${role.displayName || role.name} details`}
                              onClick={() => navigate(`/roles-permissions/${encodeURIComponent(role.id)}`)}
                            >
                              <span className="prm-role-display">{role.displayName || role.name}</span>
                            </button>
                            {isSystem && (
                              <span className="prm-system-badge" title="Predefined system role">
                                <Lock size={11} /> SYSTEM
                              </span>
                            )}
                          </div>
                          <span className="prm-role-code-sub">{role.name}</span>
                        </div>
                        {role.description && (
                          <p className="prm-role-desc">{role.description}</p>
                        )}
                      </td>

                      <td>
                        <div className="prm-module-chips">
                          {moduleSummary.length === 0 ? (
                            <span className="prm-muted-text">No privileges assigned</span>
                          ) : (
                            moduleSummary.map((m) => (
                              <span key={m.key} className="prm-module-chip">
                                {m.label}
                              </span>
                            ))
                          )}
                        </div>
                        <span className="prm-perm-count">
                          {role.permissions?.length || 0} / {totalAvailableCount} permissions
                        </span>
                      </td>

                      <td>
                        <span className="prm-users-pill">
                          <Users size={13} /> {role.assignedUserCount ?? 0}
                        </span>
                      </td>

                      <td>
                        <div className="prm-created-cell">
                          {role.createdBy?.id ? (
                            <Link
                              to={`/users/${encodeURIComponent(role.createdBy.id)}`}
                              className="prm-user-link"
                              title="View creator profile"
                            >
                              {role.createdBy.name}
                            </Link>
                          ) : (
                            <span className="prm-created-system">System</span>
                          )}
                          <span className="prm-created-date">{formatCreatedDate(role.createdAt)}</span>
                        </div>
                      </td>

                      <td>
                        {isSystem ? (
                          <StatusBadge status="active" label="Active" />
                        ) : (
                          <button
                            type="button"
                            className={`prm-status-toggle ${role.isActive ? 'is-active' : 'is-inactive'}`}
                            disabled={!canModifyRole || togglingId === role.id}
                            onClick={() => canModifyRole && void handleToggleStatus(role)}
                            title={
                              role.isActive
                                ? 'Click to deactivate (hides from new user dropdown)'
                                : 'Click to activate'
                            }
                          >
                            <span className="prm-status-dot" />
                            {togglingId === role.id
                              ? 'Updating...'
                              : role.isActive
                                ? 'Active'
                                : 'Inactive'}
                          </button>
                        )}
                      </td>

                      <td>
                        <div className="user-actions-menu-wrap" style={{ justifyContent: 'flex-end', width: '100%' }}>
                          <button
                            type="button"
                            className="user-actions-trigger"
                            aria-haspopup="menu"
                            aria-expanded={actionMenuState?.role?.id === role.id}
                            aria-label={`Actions for ${role.displayName || role.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (actionMenuState?.role?.id === role.id) {
                                setActionMenuState(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const openUpwards = rect.bottom + 170 > window.innerHeight;
                              setActionMenuState({
                                role,
                                isSystem,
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

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="prm-pagination">
            <span>
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} roles
            </span>
            <div className="prm-pagination-btns">
              <SecondaryButton
                type="button"
                disabled={!pagination.hasPrevPage || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </SecondaryButton>
              <SecondaryButton
                type="button"
                disabled={!pagination.hasNextPage || isLoading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </SecondaryButton>
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit / View Role Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        onClose={closeModal}
        size="lg"
        title={
          modalMode === 'add'
            ? 'Add New Role'
            : modalMode === 'edit'
              ? `Edit Role: ${activeRole?.name || ''}`
              : `Role Details: ${activeRole?.name || ''}`
        }
        kicker="Roles & Privileges"
        description={
          modalMode === 'view'
            ? 'Inspect module-level privileges assigned to this role.'
            : 'Configure role name and sidebar module privileges (View Only, Create, Modify, Delete).'
        }
        footer={
          modalMode === 'view' ? (
            <SecondaryButton type="button" onClick={closeModal}>
              Close
            </SecondaryButton>
          ) : (
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', width: '100%' }}>
              <SecondaryButton type="button" onClick={closeModal} disabled={isSubmitting}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" form="role-privilege-form" disabled={isSubmitting}>
                {isSubmitting
                  ? 'Saving...'
                  : modalMode === 'add'
                    ? 'Create Role'
                    : 'Save Changes'}
              </PrimaryButton>
            </div>
          )
        }
      >
        <form id="role-privilege-form" onSubmit={handleSaveRole} className="prm-modal-form">
          {modalError && (
            <AlertMessage variant="error" message={modalError} onClose={() => setModalError('')} />
          )}

          <div className="prm-form-grid">
            <label className="prm-field">
              <span>Role Name *</span>
              <input
                type="text"
                required
                disabled={modalMode === 'view'}
                value={roleNameInput}
                onChange={(e) => setRoleNameInput(e.target.value)}
                placeholder="e.g. Project Manager"
              />
              {modalMode !== 'view' && roleNameInput.trim() && (
                <small className="prm-name-preview">
                  Saved as: <code>{normalizedPreview || '—'}</code>
                </small>
              )}
            </label>

            <label className="prm-field">
              <span>Description</span>
              <input
                type="text"
                disabled={modalMode === 'view'}
                value={roleDescriptionInput}
                onChange={(e) => setRoleDescriptionInput(e.target.value)}
                placeholder="Short summary of this role's responsibility"
              />
            </label>
          </div>

          {modalMode !== 'view' && (
            <div className="prm-active-row">
              <label className="prm-checkbox-inline">
                <input
                  type="checkbox"
                  checked={roleIsActiveInput}
                  onChange={(e) => setRoleIsActiveInput(e.target.checked)}
                />
                <span>
                  Role is <strong>Active</strong> (visible in User Management dropdown)
                </span>
              </label>

              <button
                type="button"
                className="prm-select-all-btn"
                onClick={toggleAllPermissions}
              >
                {allSelectedCount === totalAvailableCount ? 'Unselect All' : 'Select All Privileges'}
              </button>
            </div>
          )}

          {/* Privilege Matrix */}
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
                  {modalMode !== 'view' && <th style={{ textAlign: 'center' }}>All</th>}
                </tr>
              </thead>
              <tbody>
                {SIDEBAR_MODULES.map((mod) => {
                  const rowKeys = PLATFORM_ACTIONS.map((a) => `${mod.key}:${a.key}`);
                  const allRowChecked = rowKeys.every((k) => selectedPermissions.has(k));

                  return (
                    <tr key={mod.key}>
                      <td>
                        <div className="prm-mod-label">{mod.label}</div>
                        <div className="prm-mod-desc">{mod.description}</div>
                      </td>

                      {PLATFORM_ACTIONS.map((act) => {
                        const permKey = `${mod.key}:${act.key}`;
                        const checked = selectedPermissions.has(permKey);
                        return (
                          <td key={act.key} style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              disabled={modalMode === 'view'}
                              onClick={() => togglePermission(permKey)}
                              className={`prm-perm-box ${checked ? 'is-checked' : ''}`}
                              aria-label={`${mod.label} ${act.label}`}
                            >
                              {checked && <Check size={13} strokeWidth={2.8} />}
                            </button>
                          </td>
                        );
                      })}

                      {modalMode !== 'view' && (
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className={`prm-row-all-btn ${allRowChecked ? 'is-checked' : ''}`}
                            onClick={() => toggleModuleRow(mod.key)}
                          >
                            {allRowChecked ? 'Clear' : 'All'}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </form>
      </Modal>
      {actionMenuState && typeof document !== 'undefined' && createPortal(
        <>
          <div className="user-actions-backdrop" onClick={() => setActionMenuState(null)} />
          <div
            className="user-actions-dropdown"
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
                const target = actionMenuState.role;
                setActionMenuState(null);
                navigate(`/roles-permissions/${encodeURIComponent(target.id)}`);
              }}
            >
              <Eye size={14} aria-hidden="true" />
              <span>View Details</span>
            </button>
            {!actionMenuState.isSystem && canModifyRole && (
              <button
                type="button"
                role="menuitem"
                className="user-actions-item user-actions-item--edit"
                onClick={() => {
                  const target = actionMenuState.role;
                  setActionMenuState(null);
                  openEditModal(target);
                }}
              >
                <Pencil size={14} aria-hidden="true" />
                <span>Edit Role</span>
              </button>
            )}
            {!actionMenuState.isSystem && canDeleteRole && (
              <button
                type="button"
                role="menuitem"
                className="user-actions-item user-actions-item--delete"
                disabled={deletingId === actionMenuState.role.id}
                onClick={() => {
                  const target = actionMenuState.role;
                  setActionMenuState(null);
                  void handleDeleteRole(target);
                }}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>{deletingId === actionMenuState.role.id ? 'Deleting...' : 'Delete Role'}</span>
              </button>
            )}
          </div>
        </>,
        document.body
      )}
    </ResponsiveLayout>
  );
}

export default RolesPermissionsPage;
