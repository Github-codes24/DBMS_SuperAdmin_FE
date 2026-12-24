import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Store, Plus, Eye, EyeOff, Pencil, KeyRound, Trash2, MoreHorizontal, RotateCcw } from 'lucide-react';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { hasModulePermission } from '../../constants/platformModules';
import { useToast, useConfirm } from '../../context';
import { AlertMessage } from '../../components/notifications';
import { Modal } from '../../components/overlays';
import { Avatar } from '../../components/data-display';
import { ProjectChipsCell } from '../../components/data-display/ProjectChipsCell';
import { TableSkeletonRows, EmptyState, NoSearchResults } from '../../components/feedback';
import { PrimaryButton, SecondaryButton } from '../../components/ui/buttons';
import { SearchableSelect } from '../../components/ui/forms/SearchableSelect';
import { INDIAN_STATES, INDIAN_STATES_CITIES } from '../../constants/indianStatesCities';
import '../users/users.css';
import {
  createVendor,
  deleteVendor,
  listVendors,
  resetVendorPassword,
  updateVendor,
  updateVendorStatus,
  updateVendorsStatus,
  AuthenticationError,
} from './services/vendorService';
import { listProjects } from '../projects/projectService';

const PAGE_SIZE = 10;
function getNowLocalInput() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const emptyForm = {
  name: '',
  email: '',
  phoneNumber: '',
  password: '',
  state: '',
  city: '',
  pincode: '',
  verificationDate: getNowLocalInput(),
  projects: [],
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

function fromApiVendor(vendor, projectOptions) {
  const projectItems = vendor.assignedProjects.map((project) => {
    const matched = projectOptions.find((option) => option.id === project.id);
    return {
      id: project.id,
      name: matched?.name ?? project.name,
    };
  });
  return {
    id: vendor.id,
    vendorId: vendor.vendorId || vendor.id,
    name: vendor.fullName,
    email: vendor.email,
    phone: vendor.phoneNumber,
    state: vendor.state || '',
    city: vendor.city || '',
    pincode: vendor.pincode || '',
    vendorStatus: vendor.vendorStatus || (vendor.status === 'active' ? 'Active' : 'Inactive'),
    verificationDate: vendor.verificationDate || '',
    projects: projectItems.map((project) => project.name),
    projectItems,
    status: vendor.status === 'active' ? 'Active' : 'Inactive',
    createdAt: vendor.createdAt,
    createdBy: vendor.createdBy ?? null,
  };
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function VendorsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const authUser = useSelector((state) => state.auth.user);
  const canCreateVendor = hasModulePermission(authUser, 'vendors', 'create');
  const canModifyVendor = hasModulePermission(authUser, 'vendors', 'modify');
  const canDeleteVendor = hasModulePermission(authUser, 'vendors', 'delete');

  const [selectedVendors, setSelectedVendors] = useState(() => new Map());
  const [actionMenuState, setActionMenuState] = useState(null);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [isProjectAssignmentOpen, setIsProjectAssignmentOpen] = useState(false);
  const [selectedProjectsToAdd, setSelectedProjectsToAdd] = useState([]);
  const [isAssigningProjects, setIsAssigningProjects] = useState(false);
  const [projectAssignmentError, setProjectAssignmentError] = useState('');
  const [projectOptions, setProjectOptions] = useState([]);
  const [totalVendors, setTotalVendors] = useState(0);

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [projectFilter, setProjectFilter] = useState(() => searchParams.get('projectId') || 'All');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'All');
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get('page'));
    return Number.isFinite(p) && p > 0 ? p : 1;
  });

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('search', search.trim());
    if (projectFilter && projectFilter !== 'All') next.set('projectId', projectFilter);
    if (statusFilter && statusFilter !== 'All') next.set('status', statusFilter);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [search, projectFilter, statusFilter, page, setSearchParams]);

  const [vendors, setVendors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [passwordResetVendor, setPasswordResetVendor] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState('');
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const projectOptionsRef = useRef(projectOptions);
  projectOptionsRef.current = projectOptions;

  useEffect(() => {
    listProjects()
      .then((projects) => {
        setProjectOptions(
          (projects || []).map((p) => ({
            id: p.id || p._id || p.projectId,
            name: p.name,
          }))
        );
      })
      .catch((error) => {
        console.error('Failed to fetch projects:', error);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      listVendors(
        {
          page,
          pageSize: PAGE_SIZE,
          search: search.trim() || undefined,
          projectId: projectFilter !== 'All' ? projectFilter : undefined,
          status: statusFilter !== 'All' ? statusFilter.toLowerCase() : undefined,
        },
        controller.signal
      )
        .then((result) => {
          setVendors(result.vendors.map((vendor) => fromApiVendor(vendor, projectOptionsRef.current)));
          setTotalVendors(result.total);
          setLoadError('');
          setIsLoading(false);
        })
        .catch((error) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return;
          if (error instanceof AuthenticationError) {
            setLoadError(error.message);
            setIsLoading(false);
            return;
          }
          setLoadError(getErrorMessage(error));
          setIsLoading(false);
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, search, projectFilter, statusFilter, reloadKey]);

  const pageCount = Math.max(1, Math.ceil(totalVendors / PAGE_SIZE));
  const pageVendors = vendors;
  const allPageVendorsSelected =
    pageVendors.length > 0 && pageVendors.every((vendor) => selectedVendors.has(vendor.id));

  function updateFilter(setter, value) {
    setIsLoading(true);
    setLoadError('');
    setter(value);
    setPage(1);
  }

  function updateSelectedVendor(updatedVendor) {
    setSelectedVendors((current) => {
      if (!current.has(updatedVendor.id)) return current;
      const next = new Map(current);
      next.set(updatedVendor.id, updatedVendor);
      return next;
    });
  }

  function toggleVendorSelection(vendor, selected) {
    setSelectedVendors((current) => {
      const next = new Map(current);
      if (selected) next.set(vendor.id, vendor);
      else next.delete(vendor.id);
      return next;
    });
  }

  function togglePageSelection(selected) {
    setSelectedVendors((current) => {
      const next = new Map(current);
      pageVendors.forEach((vendor) => {
        if (selected) next.set(vendor.id, vendor);
        else next.delete(vendor.id);
      });
      return next;
    });
  }

  function openProjectAssignment() {
    setProjectAssignmentError('');
    setSelectedProjectsToAdd([]);
    setIsProjectAssignmentOpen(true);
  }

  function closeProjectAssignment() {
    if (isAssigningProjects) return;
    setIsProjectAssignmentOpen(false);
    setSelectedProjectsToAdd([]);
    setProjectAssignmentError('');
  }

  function toggleProjectToAdd(projectId) {
    setSelectedProjectsToAdd((current) =>
      current.includes(projectId) ? current.filter((id) => id !== projectId) : [...current, projectId]
    );
  }

  async function assignProjectsToSelectedVendors(event) {
    event.preventDefault();
    const selectedIds = Array.from(selectedVendors.keys());
    if (selectedIds.length === 0 || selectedProjectsToAdd.length === 0) return;
    setIsAssigningProjects(true);
    setProjectAssignmentError('');
    setActionError('');
    try {
      const targets = Array.from(selectedVendors.values()).map((vendor) => {
        const currentProjectIds = (vendor.projectItems || []).map((p) => p.id);
        const assigned = Array.from(new Set([...currentProjectIds, ...selectedProjectsToAdd]));
        return {
          vendor,
          assignedProjects: assigned,
          hasNewProject: assigned.length > currentProjectIds.length,
        };
      });
      const results = await Promise.allSettled(
        targets.map((t) =>
          t.hasNewProject
            ? updateVendor(t.vendor.id, {
                fullName: t.vendor.name,
                email: t.vendor.email,
                assignedProjects: t.assignedProjects,
              })
            : Promise.resolve(null)
        )
      );
      const authFailure = results.find(
        (r) => r.status === 'rejected' && r.reason instanceof AuthenticationError
      );
      if (authFailure?.status === 'rejected') throw authFailure.reason;

      const updatedRecords = results.flatMap((r) =>
        r.status === 'fulfilled' && r.value ? [fromApiVendor(r.value, projectOptions)] : []
      );
      const updatedMap = new Map(updatedRecords.map((v) => [v.id, v]));
      if (updatedMap.size > 0) {
        setVendors((current) => current.map((v) => updatedMap.get(v.id) ?? v));
        setSelectedVendors((current) => {
          const next = new Map(current);
          updatedRecords.forEach((v) => next.set(v.id, v));
          return next;
        });
      }
      const failures = results.filter((r) => r.status === 'rejected');
      if (failures.length > 0) {
        setProjectAssignmentError(`${failures.length} vendor(s) could not be updated.`);
      } else {
        toast.success(`${updatedRecords.length} vendor(s) updated with the selected projects.`);
        setIsProjectAssignmentOpen(false);
        setSelectedProjectsToAdd([]);
      }
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setProjectAssignmentError(getErrorMessage(error));
    } finally {
      setIsAssigningProjects(false);
    }
  }

  async function changeSelectedVendorsStatus(isActive) {
    const selectedIds = Array.from(selectedVendors.keys());
    if (selectedIds.length === 0) return;
    setIsBulkUpdating(true);
    setActionError('');
    try {
      const result = await updateVendorsStatus(selectedIds, isActive);
      const updatedRecords = result.updatedVendors.map((v) => fromApiVendor(v, projectOptions));
      const updatedMap = new Map(updatedRecords.map((v) => [v.id, v]));
      if (updatedMap.size > 0) {
        setVendors((current) => current.map((v) => updatedMap.get(v.id) ?? v));
        setSelectedVendors((current) => {
          const next = new Map(current);
          updatedRecords.forEach((v) => next.set(v.id, v));
          return next;
        });
      }
      if (result.failures.length > 0) {
        setActionError(`${result.failures.length} vendor(s) could not be updated.`);
      } else {
        const msg = `${updatedRecords.length} selected vendor${
          updatedRecords.length === 1 ? ' has' : 's have'
        } been ${isActive ? 'activated' : 'deactivated'} successfully.`;
        if (isActive) toast.success(msg);
        else toast.error(msg);
      }
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setActionError(getErrorMessage(error));
    } finally {
      setIsBulkUpdating(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, verificationDate: getNowLocalInput() });
    setShowCreatePassword(false);
    setFormError('');
    setIsFormOpen(true);
  }

  function openEdit(vendor) {
    setEditingId(vendor.id);
    setForm({
      name: vendor.name,
      email: vendor.email,
      phoneNumber: vendor.phone || '',
      password: '',
      state: vendor.state || '',
      city: vendor.city || '',
      pincode: vendor.pincode || '',
      verificationDate: vendor.verificationDate || getNowLocalInput(),
      projects: (vendor.projectItems || []).map((p) => p.id),
    });
    setShowCreatePassword(false);
    setFormError('');
    setIsFormOpen(true);
  }

  async function saveVendor(event) {
    event.preventDefault();
    const trimmedName = toProperName(form.name);
    const trimmedEmail = form.email.trim();
    const trimmedPhone = form.phoneNumber.trim();
    const trimmedState = form.state.trim();
    const trimmedCity = form.city.trim();
    const trimmedPincode = form.pincode.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFormError('Vendor name must be between 2 and 100 characters.');
      return;
    }
    if (!/^[a-zA-Z\u00C0-\u024F\s.'-]+$/.test(trimmedName) || !/[a-zA-Z\u00C0-\u024F]/.test(trimmedName)) {
      setFormError('Vendor name can only contain letters, spaces, dots, apostrophes, and hyphens.');
      return;
    }
    if (trimmedEmail.length > 254 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail)) {
      setFormError('Enter a valid email address (maximum 254 characters).');
      return;
    }
    if (trimmedPhone) {
      const digitsOnly = trimmedPhone.replace(/\D/g, '');
      if (!/^\+?[\d\s()-]+$/.test(trimmedPhone) || digitsOnly.length < 10 || digitsOnly.length > 15) {
        setFormError('Enter a valid contact number with 10 to 15 digits (e.g. +91 9876543210).');
        return;
      }
    }
    if (!trimmedState) {
      setFormError('Please select a State.');
      return;
    }
    if (trimmedPincode && !/^\d{6}$/.test(trimmedPincode)) {
      setFormError('Pincode must be a valid 6-digit number.');
      return;
    }
    if (!editingId) {
      if (form.password.length < 8 || form.password.length > 128) {
        setFormError('Password must be between 8 and 128 characters.');
        return;
      }
      if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/\d/.test(form.password)) {
        setFormError('Password must include at least one uppercase letter, one lowercase letter, and one number.');
        return;
      }
    }

    const assignedProjects = form.projects.map((project) => project.trim()).filter(Boolean);
    setIsSaving(true);
    setFormError('');
    try {
      const input = {
        fullName: trimmedName,
        email: trimmedEmail,
        phoneNumber: trimmedPhone,
        state: trimmedState,
        city: trimmedCity,
        pincode: trimmedPincode,
        verificationDate: form.verificationDate || '',
        assignedProjects,
      };
      if (editingId) {
        const updated = await updateVendor(editingId, input);
        const updatedRecord = fromApiVendor(updated, projectOptions);
        setVendors((current) => current.map((v) => (v.id === updatedRecord.id ? updatedRecord : v)));
        updateSelectedVendor(updatedRecord);
        toast.success('Vendor updated successfully.');
      } else {
        const created = await createVendor({ ...input, password: form.password });
        const createdRecord = fromApiVendor(created, projectOptions);
        setVendors((current) =>
          [createdRecord, ...current.filter((v) => v.id !== createdRecord.id)].slice(0, PAGE_SIZE)
        );
        setTotalVendors((current) => current + 1);
        toast.success('Vendor created successfully.');
        setSearch('');
        setProjectFilter('All');
        setStatusFilter('All');
        setPage(1);
      }
      setLoadError('');
      setEditingId(null);
      setIsFormOpen(false);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setFormError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  async function changeVendorStatus(vendor, nextStatus) {
    if (nextStatus === vendor.status) return;
    setActionError('');
    try {
      const updated = await updateVendorStatus(vendor.id, nextStatus === 'Active' ? 'active' : 'inactive');
      const updatedRecord = fromApiVendor(updated, projectOptions);
      setVendors((current) => current.map((v) => (v.id === updatedRecord.id ? updatedRecord : v)));
      updateSelectedVendor(updatedRecord);
      const msg = `${vendor.name} has been ${nextStatus === 'Active' ? 'activated' : 'deactivated'} successfully.`;
      if (nextStatus === 'Active') toast.success(msg);
      else toast.error(msg);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setActionError(getErrorMessage(error));
    }
  }

  function openView(vendor) {
    navigate(`/vendors/${encodeURIComponent(vendor.id)}`);
  }

  async function submitPasswordReset(event) {
    event.preventDefault();
    if (!passwordResetVendor || !newPassword.trim()) {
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
      await resetVendorPassword(passwordResetVendor.id, newPassword);
      toast.success(`Password reset for ${passwordResetVendor.name}.`);
      setPasswordResetVendor(null);
      setNewPassword('');
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setPasswordResetError(getErrorMessage(error));
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function removeVendor(vendor) {
    const confirmed = await confirm({
      title: 'Delete Vendor',
      message: `Are you sure you want to delete ${vendor.name}? This action cannot be undone.`,
      confirmText: 'Delete Vendor',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    setActionError('');
    try {
      await deleteVendor(vendor.id);
      setSelectedVendors((current) => {
        if (!current.has(vendor.id)) return current;
        const next = new Map(current);
        next.delete(vendor.id);
        return next;
      });
      toast.success('Vendor deleted successfully.');
      const nextTotal = Math.max(0, totalVendors - 1);
      setTotalVendors(nextTotal);
      const nextPageCount = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
      if (page > nextPageCount) setPage(nextPageCount);
      else setReloadKey((k) => k + 1);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        navigate('/login', { replace: true });
        return;
      }
      setActionError(getErrorMessage(error));
    }
  }

  return (
    <ResponsiveLayout
      title="Vendor Management"
      description="Create and manage platform vendor accounts and project assignments."
      icon={<Store size={24} />}
      headerActions={
        canCreateVendor ? (
          <PrimaryButton icon={<Plus size={16} />} onClick={openCreate}>
            Create Vendor
          </PrimaryButton>
        ) : undefined
      }
    >
      <div className="user-management-page">
        {actionError && (
          <AlertMessage type="error" description={actionError} dismissible onClose={() => setActionError('')} />
        )}
        {loadError && (
          <AlertMessage type="error" description={loadError} dismissible onClose={() => setLoadError('')} />
        )}

        <section className="users-card user-filter-card" aria-label="Vendor search and filters">
          <label className="search-box user-search">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <span className="visually-hidden">Search by ID, name, email, or phone</span>
            <input
              type="search"
              placeholder="Search by ID, name, email, phone..."
              maxLength={100}
              value={search}
              onChange={(event) => updateFilter(setSearch, event.target.value)}
            />
            {search && (
              <button className="clear-search" type="button" onClick={() => updateFilter(setSearch, '')} aria-label="Clear search">
                ×
              </button>
            )}
          </label>
          <div className="user-filters">
            <div className="filter-caption"><span className="filter-glyph" aria-hidden="true">☷</span> Filters</div>
            <div className="filter-select" style={{ minWidth: '185px' }}>
              <SearchableSelect
                options={[
                  { value: 'All', label: 'All projects' },
                  ...projectOptions.map((project) => ({ value: project.id, label: project.name })),
                ]}
                value={projectFilter}
                onChange={(val) => updateFilter(setProjectFilter, val || 'All')}
                placeholder="All projects"
                searchPlaceholder="Search projects..."
                ariaLabel="Filter by project"
              />
            </div>
            <div className="filter-select" style={{ minWidth: '155px' }}>
              <SearchableSelect
                options={[
                  { value: 'All', label: 'All statuses' },
                  { value: 'Active', label: 'Active' },
                  { value: 'Inactive', label: 'Inactive' },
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
              disabled={!search && projectFilter === 'All' && statusFilter === 'All'}
              onClick={() => {
                setIsLoading(true);
                setSearch('');
                setProjectFilter('All');
                setStatusFilter('All');
                setPage(1);
              }}
            >
              Reset Filters
            </SecondaryButton>
          </div>
        </section>

        <section className="users-card user-table-card" aria-label="Platform vendors">
          <div className="user-table-heading">
            <div>
              <h2>Platform vendors</h2>
              <span className="count-pill">{totalVendors} vendors</span>
            </div>
            <span className="table-heading-caption">VENDOR DIRECTORY</span>
          </div>
          <div className="table-scroll">
            <table className="users-table user-management-table">
              <thead>
                <tr>
                  <th scope="col" className="user-selection-cell">
                    <input
                      type="checkbox"
                      aria-label="Select all vendors on this page"
                      checked={allPageVendorsSelected}
                      ref={(element) => {
                        if (element) {
                          element.indeterminate =
                            !allPageVendorsSelected && pageVendors.some((v) => selectedVendors.has(v.id));
                        }
                      }}
                      disabled={isLoading || isBulkUpdating || isAssigningProjects || pageVendors.length === 0}
                      onChange={(event) => togglePageSelection(event.target.checked)}
                    />
                  </th>
                  <th scope="col">VENDOR ID</th>
                  <th scope="col">VENDOR</th>
                  <th scope="col">EMAIL ADDRESS</th>
                  <th scope="col">PHONE</th>
                  <th scope="col">PROJECTS</th>
                  <th scope="col">STATUS</th>
                  <th scope="col">CREATED DATE</th>
                  <th scope="col" className="actions-col-header">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <TableSkeletonRows rows={PAGE_SIZE} columns={7} hasSelection hasActions />
                ) : pageVendors.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      {search || projectFilter !== 'All' || statusFilter !== 'All' ? (
                        <NoSearchResults
                          query={search}
                          onClearSearch={() => {
                            setSearch('');
                            setProjectFilter('All');
                            setStatusFilter('All');
                          }}
                        />
                      ) : (
                        <EmptyState
                          title="No vendors in directory"
                          description="Get started by creating the first vendor account."
                          action={
                            canCreateVendor ? (
                              <button type="button" className="button button--primary" onClick={openCreate}>
                                Create vendor
                              </button>
                            ) : undefined
                          }
                          size="sm"
                        />
                      )}
                    </td>
                  </tr>
                ) : (
                  pageVendors.map((vendor) => (
                    <tr key={vendor.id}>
                      <td className="user-selection-cell">
                        <input
                          type="checkbox"
                          aria-label={`Select ${vendor.name}`}
                          checked={selectedVendors.has(vendor.id)}
                          disabled={isBulkUpdating || isAssigningProjects}
                          onChange={(event) => toggleVendorSelection(vendor, event.target.checked)}
                        />
                      </td>
                      <td><span className="user-id-chip">{vendor.vendorId}</span></td>
                      <td>
                        <button
                          type="button"
                          className="user-cell user-cell-link"
                          title={`View ${vendor.name}`}
                          onClick={() => openView(vendor)}
                        >
                          <Avatar name={vendor.name} size="sm" />
                          <span className="user-identity">
                            <strong>{vendor.name}</strong>
                            <span>Vendor account</span>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className="user-email">
                          <span className="email-glyph" aria-hidden="true">✉</span>
                          {vendor.email}
                        </span>
                      </td>
                      <td className="secondary-cell">{vendor.phone || '—'}</td>
                      <td className="project-cell">
                        <ProjectChipsCell
                          projects={vendor.projectItems}
                          onSelectProject={(projectId) =>
                            navigate(`/project-management?projectId=${encodeURIComponent(projectId)}`)
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={vendor.status === 'Active'}
                          aria-label={`Toggle ${vendor.name} status (currently ${vendor.status})`}
                          title={
                            !canModifyVendor
                              ? 'No permission to modify status'
                              : vendor.status === 'Active'
                                ? 'Click to deactivate vendor'
                                : 'Click to activate vendor'
                          }
                          disabled={!canModifyVendor}
                          className={`user-status-toggle ${
                            vendor.status === 'Active'
                              ? 'user-status-toggle--active'
                              : 'user-status-toggle--inactive'
                          }`}
                          onClick={() =>
                            canModifyVendor &&
                            void changeVendorStatus(vendor, vendor.status === 'Active' ? 'Inactive' : 'Active')
                          }
                        >
                          <span className="user-status-toggle__track" aria-hidden="true">
                            <span className="user-status-toggle__thumb" />
                          </span>
                          <span className="user-status-toggle__label">{vendor.status}</span>
                        </button>
                      </td>
                      <td className="secondary-cell date-cell">
                        <div className="created-date-stack">
                          <span>{formatDate(vendor.createdAt)}</span>
                          {vendor.createdBy ? (
                            <span className="created-by-meta">
                              Created by{' '}
                              <button
                                type="button"
                                className="created-by-link"
                                title={`View ${vendor.createdBy.name}`}
                                onClick={() => navigate(`/users/${encodeURIComponent(vendor.createdBy.id)}`)}
                              >
                                {vendor.createdBy.name}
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
                            aria-expanded={actionMenuState?.vendor?.id === vendor.id}
                            aria-label={`Actions for ${vendor.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (actionMenuState?.vendor?.id === vendor.id) {
                                setActionMenuState(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const openUpwards = rect.bottom + 180 > window.innerHeight;
                              setActionMenuState({
                                vendor,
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
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>
              Showing <strong>{totalVendors ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, totalVendors)}</strong> of{' '}
              <strong>{totalVendors}</strong> vendors
            </span>
            <div className="pagination">
              <button
                className="page-button"
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => {
                  setIsLoading(true);
                  setPage((current) => Math.max(1, current - 1));
                }}
              >
                ‹
              </button>
              <span>
                Page <strong>{page}</strong> of <strong>{pageCount}</strong>
              </span>
              <button
                className="page-button"
                type="button"
                aria-label="Next page"
                disabled={page >= pageCount}
                onClick={() => {
                  setIsLoading(true);
                  setPage((current) => Math.min(pageCount, current + 1));
                }}
              >
                ›
              </button>
            </div>
          </div>
        </section>

        <footer className="user-page-footer">DBMS SUPER ADMIN <span>•</span> VENDOR DIRECTORY</footer>

        {selectedVendors.size > 0 && canModifyVendor && (
          <div className="user-bulk-action-bar" role="region" aria-label="Bulk vendor actions">
            <span className="user-bulk-selection-count">{selectedVendors.size} selected</span>
            <button
              type="button"
              className="button button--primary"
              disabled={isBulkUpdating || isAssigningProjects || isLoading}
              onClick={() => void changeSelectedVendorsStatus(true)}
            >
              {isBulkUpdating ? 'Updating...' : 'Activate selected'}
            </button>
            <button
              type="button"
              className="button button--secondary"
              disabled={isBulkUpdating || isAssigningProjects || isLoading}
              onClick={() => void changeSelectedVendorsStatus(false)}
            >
              Deactivate selected
            </button>
            <button
              type="button"
              className="button button--secondary"
              disabled={isBulkUpdating || isAssigningProjects || isLoading}
              onClick={openProjectAssignment}
            >
              Assign projects
            </button>
            <button
              type="button"
              className="user-bulk-clear"
              disabled={isBulkUpdating || isAssigningProjects}
              onClick={() => setSelectedVendors(new Map())}
            >
              Clear
            </button>
          </div>
        )}

        <Modal
          isOpen={isProjectAssignmentOpen}
          onClose={closeProjectAssignment}
          kicker="PROJECT ASSIGNMENT"
          title="Add projects to selected vendors"
          size="sm"
        >
          <form className="user-form" onSubmit={assignProjectsToSelectedVendors}>
            <p className="form-demo-hint">
              Add projects to {selectedVendors.size} selected vendor{selectedVendors.size === 1 ? '' : 's'}.
            </p>
            {projectAssignmentError && (
              <div className="inline-alert inline-alert--error" role="alert">
                {projectAssignmentError}
              </div>
            )}
            <fieldset className="bulk-project-list">
              <legend>Projects to add</legend>
              {projectOptions.map((project) => (
                <label className="bulk-project-option" key={project.id}>
                  <input
                    type="checkbox"
                    checked={selectedProjectsToAdd.includes(project.id)}
                    disabled={isAssigningProjects || isLoading}
                    onChange={() => toggleProjectToAdd(project.id)}
                  />
                  <span>{project.name}</span>
                </label>
              ))}
            </fieldset>
            <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <SecondaryButton onClick={closeProjectAssignment}>Cancel</SecondaryButton>
              <PrimaryButton
                type="submit"
                disabled={isAssigningProjects || isLoading || selectedProjectsToAdd.length === 0}
                isLoading={isAssigningProjects}
                loadingText="Assigning..."
              >
                Add projects
              </PrimaryButton>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={isFormOpen}
          onClose={() => !isSaving && setIsFormOpen(false)}
          kicker="PRIMARY DETAILS"
          title={editingId ? 'Edit vendor record' : 'Add new vendor record'}
          size="lg"
        >
          <form className="user-form" onSubmit={saveVendor} noValidate>
            <p className="form-demo-hint">Changes are saved to the platform vendor directory.</p>
            {formError && <div className="inline-alert inline-alert--error" role="alert">{formError}</div>}
            <label className="field">
              <span>Vendor Name <span className="required-mark">*</span></span>
              <input
                autoComplete="name"
                maxLength={100}
                placeholder="e.g. Zenith Traders Pvt Ltd"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label className="field">
                <span>Email Address <span className="required-mark">*</span></span>
                <input
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="e.g. vendor@example.com"
                  value={form.email}
                  onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>Contact No.</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={20}
                  placeholder="e.g. 9876543210"
                  value={form.phoneNumber}
                  onChange={(event) => setForm((current) => ({ ...current, phoneNumber: event.target.value }))}
                />
              </label>
            </div>
            {!editingId && (
              <label className="field">
                <span>Password <span className="required-mark">*</span></span>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showCreatePassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    placeholder="Enter vendor login password"
                    value={form.password}
                    onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                    style={{ width: '100%', paddingRight: '38px' }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((prev) => !prev)}
                    aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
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
                    {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <div className="field">
                <span>State <span className="required-mark">*</span></span>
                <SearchableSelect
                  options={INDIAN_STATES.map((st) => ({ value: st, label: st }))}
                  value={form.state}
                  onChange={(val) => setForm((current) => ({ ...current, state: val || '', city: '' }))}
                  placeholder="-- Select State --"
                  searchPlaceholder="Search state..."
                  ariaLabel="Select state"
                />
              </div>
              <div className="field">
                <span>City</span>
                <SearchableSelect
                  options={(INDIAN_STATES_CITIES[form.state] || []).map((c) => ({ value: c, label: c }))}
                  value={form.city}
                  onChange={(val) => setForm((current) => ({ ...current, city: val || '' }))}
                  disabled={!form.state}
                  placeholder={form.state ? '-- Select City --' : 'Select state first'}
                  searchPlaceholder="Search city..."
                  ariaLabel="Select city"
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              <label className="field">
                <span>Pincode</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="e.g. 110001"
                  value={form.pincode}
                  onChange={(event) => setForm((current) => ({ ...current, pincode: event.target.value.replace(/\D/g, '').slice(0, 6) }))}
                />
              </label>
              <label className="field">
                <span>Verification Date</span>
                <input
                  type="datetime-local"
                  value={form.verificationDate}
                  onChange={(event) => setForm((current) => ({ ...current, verificationDate: event.target.value }))}
                />
              </label>
            </div>
            <div className="field assigned-projects-field">
              <span>Assigned projects</span>
              <SearchableSelect
                options={projectOptions.map((project) => ({
                  value: project.id,
                  label: `${project.name}${form.projects.includes(project.id) ? ' (assigned)' : ''}`,
                  disabled: form.projects.includes(project.id),
                }))}
                value=""
                onChange={(selectedProject) => {
                  if (!selectedProject) return;
                  setForm((current) => ({
                    ...current,
                    projects: current.projects.includes(selectedProject)
                      ? current.projects
                      : [...current.projects, selectedProject],
                  }));
                }}
                disabled={projectOptions.length === 0}
                placeholder={projectOptions.length ? 'Select a project' : 'Projects unavailable'}
                searchPlaceholder="Search projects..."
                ariaLabel="Assign projects"
              />
              {form.projects.length > 0 && (
                <div className="selected-projects" aria-label="Selected projects">
                  {form.projects.map((project) => (
                    <span className="selected-project-chip" key={project}>
                      {projectOptions.find((option) => option.id === project)?.name ?? project}
                      <button
                        type="button"
                        aria-label={`Remove ${project}`}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            projects: current.projects.filter((assigned) => assigned !== project),
                          }))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <span className="field-hint">Optional. Select one or more projects for this vendor.</span>
            </div>
            <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <SecondaryButton onClick={() => !isSaving && setIsFormOpen(false)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={isSaving} isLoading={isSaving} loadingText="Saving...">
                {editingId ? 'Save changes' : 'Create vendor'}
              </PrimaryButton>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={Boolean(passwordResetVendor)}
          onClose={() => !isResettingPassword && setPasswordResetVendor(null)}
          kicker="VENDOR CREDENTIALS"
          title="Reset vendor password"
          description={passwordResetVendor ? `Set a new password for ${passwordResetVendor.name}` : undefined}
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
                  title={showResetPassword ? 'Hide password' : 'Show password'}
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
              <SecondaryButton onClick={() => !isResettingPassword && setPasswordResetVendor(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={isResettingPassword} isLoading={isResettingPassword} loadingText="Resetting...">
                Reset password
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
                  const target = actionMenuState.vendor;
                  setActionMenuState(null);
                  openView(target);
                }}
              >
                <Eye size={14} aria-hidden="true" />
                <span>View Details</span>
              </button>
              {canModifyVendor && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--edit"
                  onClick={() => {
                    const target = actionMenuState.vendor;
                    setActionMenuState(null);
                    openEdit(target);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Vendor</span>
                </button>
              )}
              {canModifyVendor && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--reset"
                  onClick={() => {
                    const target = actionMenuState.vendor;
                    setActionMenuState(null);
                    setPasswordResetVendor(target);
                    setNewPassword('');
                    setShowResetPassword(false);
                    setPasswordResetError('');
                  }}
                >
                  <KeyRound size={14} aria-hidden="true" />
                  <span>Reset Password</span>
                </button>
              )}
              {canDeleteVendor && (
                <button
                  type="button"
                  role="menuitem"
                  className="user-actions-item user-actions-item--delete"
                  onClick={() => {
                    const target = actionMenuState.vendor;
                    setActionMenuState(null);
                    void removeVendor(target);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete Vendor</span>
                </button>
              )}
            </div>
          </>,
          document.body
        )}
    </ResponsiveLayout>
  );
}

export default VendorsPage;
