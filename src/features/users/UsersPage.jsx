import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Users as UsersIcon, Plus, Eye, EyeOff, Pencil, KeyRound, Trash2, MoreHorizontal, RotateCcw } from 'lucide-react';
import { hasModulePermission } from '../../constants/platformModules';
import ResponsiveLayout from '../../components/layout/ResponsiveLayout';
import { useToast, useConfirm } from '../../context';
import { AlertMessage } from '../../components/notifications';
import { Modal, SideDrawer } from '../../components/overlays';
import { Avatar, StatusBadge } from '../../components/data-display';
import { ProjectChipsCell } from '../../components/data-display/ProjectChipsCell';
import { TableSkeletonRows, EmptyState, NoSearchResults } from '../../components/feedback';
import { PrimaryButton, SecondaryButton } from '../../components/ui/buttons';
import { SearchableSelect } from '../../components/ui/forms/SearchableSelect';
import './users.css';
import { createUser, deleteUser, getUser, getUserAudit, listUsers, listRoles, resetUserPassword, updateUser, updateUserStatus, updateUsersStatus, AuthenticationError, } from './services/userService';
import { listProjects } from '../projects/projectService';

const PAGE_SIZE = 10;
const emptyForm = { name: '', email: '', phoneNumber: '', password: '', role: '', projects: [] };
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
function formatRoleLabel(roleName) {
    const raw = String(roleName || '').trim();
    if (!raw) return 'User';
    const cleaned = raw.toLowerCase().replace(/[\s_-]+/g, '');
    if (cleaned === 'superadmin') return 'Super Admin';
    return raw.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function fromApiUser(user, projectOptions) {
    const projectItems = user.assignedProjects.map((project) => {
        const matched = projectOptions.find((option) => option.id === project.id);
        return {
            id: project.id,
            name: matched?.name ?? project.name,
        };
    });
    return {
        id: user.id,
        userId: user.userId || user.id,
        name: user.fullName,
        email: user.email,
        phone: user.phoneNumber,
        role: user.role,
        roleDisplayName: user.roleDisplayName || formatRoleLabel(user.role),
        platformRoleId: user.platformRoleId ?? null,
        projects: projectItems.map((project) => project.name),
        projectItems,
        status: user.status === 'active' ? 'Active' : 'Inactive',
        createdAt: user.createdAt,
        createdBy: user.createdBy ?? null,
    };
}
function formatDate(value) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}
function formatDateTime(value) {
    if (!value)
        return 'Not recorded';
    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp)
        ? value
        : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}
function formatAuditValue(value) {
    if (value == null)
        return '';
    if (typeof value === 'string')
        return value;
    try {
        return JSON.stringify(value, null, 2);
    }
    catch {
        return String(value);
    }
}
function UserManagementPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [users, setUsers] = useState([]);
    const authUser = useSelector((state) => state.auth.user);
    const canCreateUser = hasModulePermission(authUser, 'users', 'create');
    const canModifyUser = hasModulePermission(authUser, 'users', 'modify');
    const canDeleteUser = hasModulePermission(authUser, 'users', 'delete');
    const [selectedUsers, setSelectedUsers] = useState(() => new Map());
    const [actionMenuState, setActionMenuState] = useState(null);
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);
    const [isProjectAssignmentOpen, setIsProjectAssignmentOpen] = useState(false);
    const [selectedProjectsToAdd, setSelectedProjectsToAdd] = useState([]);
    const [isAssigningProjects, setIsAssigningProjects] = useState(false);
    const [projectAssignmentError, setProjectAssignmentError] = useState('');
    const [roleOptions, setRoleOptions] = useState([]);
    const [projectOptions, setProjectOptions] = useState([]);
    const [totalUsers, setTotalUsers] = useState(0);
    const [search, setSearch] = useState(() => searchParams.get('search') || '');
    const [roleFilter, setRoleFilter] = useState(() => searchParams.get('role') || 'All');
    const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'All');
    const [page, setPage] = useState(() => {
        const p = Number(searchParams.get('page'));
        return Number.isFinite(p) && p > 0 ? p : 1;
    });
    const viewUserId = searchParams.get('viewUserId') || '';
    useEffect(() => {
        const next = new URLSearchParams();
        if (search.trim()) next.set('search', search.trim());
        if (roleFilter && roleFilter !== 'All') next.set('role', roleFilter);
        if (statusFilter && statusFilter !== 'All') next.set('status', statusFilter);
        if (page > 1) next.set('page', String(page));
        if (viewUserId) next.set('viewUserId', viewUserId);
        setSearchParams(next, { replace: true });
    }, [search, roleFilter, statusFilter, page, viewUserId, setSearchParams]);
    useEffect(() => {
        if (!viewUserId) return;
        const timer = window.setTimeout(() => {
            void openView({
                id: viewUserId,
                name: 'Loading...',
                email: '',
                role: '',
                projects: [],
                status: 'Active',
                createdAt: '',
            });
        }, 0);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [viewUserId]);
    const [refreshKey, setRefreshKey] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [form, setForm] = useState(emptyForm);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [viewingUser, setViewingUser] = useState(null);
    const [viewingUserPreview, setViewingUserPreview] = useState(null);
    const [isLoadingUserDetails, setIsLoadingUserDetails] = useState(false);
    const [userDetailsError, setUserDetailsError] = useState('');
    const [userActivityError, setUserActivityError] = useState('');
    const userDetailsRequestId = useRef(0);
    const [passwordResetUser, setPasswordResetUser] = useState(null);
    const [newPassword, setNewPassword] = useState('');
    const [showResetPassword, setShowResetPassword] = useState(false);
    const [logoutAllDevices, setLogoutAllDevices] = useState(true);
    const [passwordResetError, setPasswordResetError] = useState('');
    const [isResettingPassword, setIsResettingPassword] = useState(false);
    const [formError, setFormError] = useState('');
    const { toast } = useToast();
    const { confirm } = useConfirm();
    useEffect(() => {
        listRoles()
            .then((roles) => {
            setRoleOptions(roles.map((role) => ({
                value: role.name,
                label: role.displayName || role.name,
            })));
        })
            .catch((error) => {
            console.error('Failed to fetch roles:', error);
        });
        listProjects()
            .then((projects) => {
            setProjectOptions((projects || []).map((p) => ({
                id: p.id,
                name: p.name,
            })));
        })
            .catch((error) => {
            console.error('Failed to fetch projects:', error);
        });
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        listUsers({
            page,
            pageSize: PAGE_SIZE,
            search: search.trim(),
            role: roleFilter === 'All' ? '' : roleFilter,
            status: statusFilter === 'All' ? '' : statusFilter.toLowerCase(),
        }, controller.signal)
            .then((result) => {
            setUsers(result.users.map((user) => fromApiUser(user, projectOptions)));
            setTotalUsers(result.total);
        })
            .catch((error) => {
            if (controller.signal.aborted)
                return;
            if (error instanceof AuthenticationError) {
                setLoadError(getErrorMessage(error));
                return;
            }
            setLoadError(getErrorMessage(error));
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setIsLoading(false);
        });
        return () => controller.abort();
    }, [navigate, page, refreshKey, roleFilter, search, statusFilter]);
    const pageCount = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));
    const pageUsers = users;
    const selectedIds = Array.from(selectedUsers.keys());
    const allPageUsersSelected = pageUsers.length > 0 && pageUsers.every((user) => selectedUsers.has(user.id));
    function updateSelectedUser(user) {
        setSelectedUsers((current) => {
            if (!current.has(user.id))
                return current;
            const next = new Map(current);
            next.set(user.id, user);
            return next;
        });
    }
    function toggleUserSelection(user, selected) {
        setSelectedUsers((current) => {
            const next = new Map(current);
            if (selected)
                next.set(user.id, user);
            else
                next.delete(user.id);
            return next;
        });
    }
    function togglePageSelection(selected) {
        setSelectedUsers((current) => {
            const next = new Map(current);
            for (const user of pageUsers) {
                if (selected)
                    next.set(user.id, user);
                else
                    next.delete(user.id);
            }
            return next;
        });
    }
    function openProjectAssignment() {
        setSelectedProjectsToAdd([]);
        setProjectAssignmentError('');
        setIsProjectAssignmentOpen(true);
    }
    function closeProjectAssignment() {
        if (isAssigningProjects)
            return;
        setIsProjectAssignmentOpen(false);
        setSelectedProjectsToAdd([]);
        setProjectAssignmentError('');
    }
    function toggleProjectToAdd(projectId) {
        setSelectedProjectsToAdd((current) => current.includes(projectId)
            ? current.filter((id) => id !== projectId)
            : [...current, projectId]);
    }
    async function assignProjectsToSelectedUsers(event) {
        event.preventDefault();
        if (selectedIds.length === 0 || selectedProjectsToAdd.length === 0)
            return;
        setIsAssigningProjects(true);
        setProjectAssignmentError('');
        try {
            const results = await Promise.allSettled(Array.from(selectedUsers.entries(), async ([id, user]) => {
                const currentProjectIds = user.projects.map((projectName) => projectOptions.find((project) => project.name === projectName)?.id ?? projectName);
                const assignedProjects = Array.from(new Set([...currentProjectIds, ...selectedProjectsToAdd]));
                if (assignedProjects.length === currentProjectIds.length) {
                    return { id, updatedRecord: null };
                }
                const role = roleOptions.find((option) => option.label === user.role)?.value ?? user.role;
                const updatedUser = await updateUser(id, {
                    fullName: user.name,
                    email: user.email,
                    role,
                    assignedProjects,
                });
                return { id, updatedRecord: fromApiUser(updatedUser, projectOptions) };
            }));
            const authenticationFailure = results.find((result) => result.status === 'rejected' && result.reason instanceof AuthenticationError);
            if (authenticationFailure) {
                navigate('/login', { replace: true });
                return;
            }
            const successfulResults = results.filter((result) => result.status === 'fulfilled');
            const failedResults = results.filter((result) => result.status === 'rejected');
            const updatedRecords = successfulResults
                .map((result) => result.value.updatedRecord)
                .filter((record) => record !== null);
            const failedIds = new Set(results.flatMap((result, index) => result.status === 'rejected' ? [selectedIds[index]] : []));
            if (updatedRecords.length > 0) {
                setUsers((current) => current.map((user) => updatedRecords.find((updated) => updated.id === user.id) ?? user));
                setIsLoading(true);
                setLoadError('');
                setRefreshKey((current) => current + 1);
                toast.success(`${updatedRecords.length} user${updatedRecords.length === 1 ? '' : 's'} updated with the selected projects.`);
            }
            else if (failedResults.length === 0) {
                toast.success('The selected projects are already assigned to all selected users.');
            }
            setSelectedUsers((current) => new Map(Array.from(current.entries()).filter(([id]) => failedIds.has(id))));
            if (failedResults.length > 0) {
                const firstError = getErrorMessage(failedResults[0].reason);
                setProjectAssignmentError(`${failedResults.length} user${failedResults.length === 1 ? '' : 's'} could not be updated. ${firstError}`);
            }
            else {
                setIsProjectAssignmentOpen(false);
                setSelectedProjectsToAdd([]);
            }
        }
        finally {
            setIsAssigningProjects(false);
        }
    }
    async function changeSelectedUsersStatus(isActive) {
        if (selectedIds.length === 0)
            return;
        const status = isActive ? 'activate' : 'deactivate';
        const confirmed = await confirm({
            title: `${isActive ? 'Activate' : 'Deactivate'} selected users`,
            message: `Are you sure you want to ${status} ${selectedIds.length} selected user${selectedIds.length === 1 ? '' : 's'}?`,
            confirmText: isActive ? 'Activate selected' : 'Deactivate selected',
            confirmVariant: isActive ? 'primary' : 'warning',
        });
        if (!confirmed)
            return;
        setIsBulkUpdating(true);
        setActionError('');
        try {
            const result = await updateUsersStatus(selectedIds, isActive);
            if (result.usedIndividualFallback) {
                const updatedRecords = result.updatedUsers.map((user) => fromApiUser(user, projectOptions));
                const failedIds = new Set(result.failures.map((failure) => failure.userId));
                if (updatedRecords.length > 0) {
                    setUsers((current) => current.map((user) => updatedRecords.find((updated) => updated.id === user.id) ?? user));
                    const msg = `${updatedRecords.length} selected user${updatedRecords.length === 1 ? ' has' : 's have'} been ${isActive ? 'activated' : 'deactivated'} successfully.`;
                if (isActive) toast.success(msg);
                else toast.error(msg);
                }
                setSelectedUsers((current) => new Map(Array.from(current.entries()).filter(([id]) => failedIds.has(id))));
                if (result.failures.length > 0) {
                    setActionError(`The bulk status route was not found. ${result.failures.length} user${result.failures.length === 1 ? '' : 's'} could not be updated individually. ${getErrorMessage(result.failures[0].error)}`);
                }
            }
            else {
                const msg = `${selectedIds.length} selected user${selectedIds.length === 1 ? ' has' : 's have'} been ${isActive ? 'activated' : 'deactivated'} successfully.`;
                if (isActive) toast.success(msg);
                else toast.error(msg);
                setSelectedUsers(new Map());
            }
            setIsLoading(true);
            setLoadError('');
            setRefreshKey((current) => current + 1);
        }
        catch (error) {
            if (error instanceof AuthenticationError) {
                navigate('/login', { replace: true });
                return;
            }
            setActionError(getErrorMessage(error));
        }
        finally {
            setIsBulkUpdating(false);
        }
    }
    function updateFilter(setter, value) {
        setIsLoading(true);
        setLoadError('');
        setter(value);
        setPage(1);
        setActionError('');
    }
    function openCreate() {
        setEditingId(null);
        setForm(emptyForm);
        setFormError('');
        setIsFormOpen(true);
    }
    function closeForm() {
        setIsFormOpen(false);
        setForm((current) => ({ ...current, password: '' }));
    }
    function openEdit(user) {
        setEditingId(user.id);
        const normalizedUserRole = user.role === 'superadmin' || user.role === 'Super Admin' ? 'super_admin' : user.role;
        const matchedRole = roleOptions.find((role) => role.value === normalizedUserRole || role.label === user.role || role.value === user.role)?.value ?? normalizedUserRole;
        setForm({
            name: user.name,
            email: user.email,
            phoneNumber: user.phone || '',
            role: matchedRole,
            password: '',
            projects: user.projects.map((projectName) => projectOptions.find((option) => option.name === projectName)?.id ?? projectName),
        });
        setFormError('');
        setIsFormOpen(true);
    }
    async function saveUser(event) {
        event.preventDefault();
        const trimmedName = toProperName(form.name);
        const trimmedEmail = form.email.trim();
        const trimmedPhone = form.phoneNumber.trim();
        if (trimmedName.length < 2 || trimmedName.length > 100) {
            setFormError('Full name must be between 2 and 100 characters.');
            return;
        }
        if (!/^[a-zA-Z\u00C0-\u024F\s.'-]+$/.test(trimmedName) || !/[a-zA-Z\u00C0-\u024F]/.test(trimmedName)) {
            setFormError('Full name can only contain letters, spaces, dots, apostrophes, and hyphens.');
            return;
        }
        if (trimmedEmail.length > 254 ||
            !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail)) {
            setFormError('Enter a valid email address (maximum 254 characters).');
            return;
        }
        if (trimmedPhone) {
            const digitsOnly = trimmedPhone.replace(/\D/g, '');
            if (!/^\+?[\d\s()-]+$/.test(trimmedPhone) || digitsOnly.length < 10 || digitsOnly.length > 15) {
                setFormError('Enter a valid phone number with 10 to 15 digits (e.g. +91 9876543210).');
                return;
            }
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
        if (!form.role.trim()) {
            setFormError('Please select a role.');
            return;
        }
        const assignedProjects = form.projects.map((project) => project.trim()).filter(Boolean);
        setIsSaving(true);
        setFormError('');
        try {
            const input = {
                fullName: trimmedName,
                email: trimmedEmail,
                phoneNumber: trimmedPhone,
                role: form.role,
                assignedProjects,
            };
            if (editingId) {
                const updatedUser = await updateUser(editingId, input);
                const updatedRecord = fromApiUser(updatedUser, projectOptions);
                setUsers((current) => current.map((user) => user.id === updatedRecord.id ? updatedRecord : user));
                updateSelectedUser(updatedRecord);
                toast.success('User updated successfully.');
            }
            else {
                const createdUser = await createUser({ ...input, password: form.password });
                const createdRecord = fromApiUser(createdUser, projectOptions);
                setUsers((current) => [
                    createdRecord,
                    ...current.filter((user) => user.id !== createdRecord.id),
                ].slice(0, PAGE_SIZE));
                setTotalUsers((current) => current + 1);
                toast.success('User created successfully.');
                setSearch('');
                setRoleFilter('All');
                setStatusFilter('All');
                setPage(1);
            }
            setLoadError('');
            setEditingId(null);
            setIsFormOpen(false);
        }
        catch (error) {
            if (error instanceof AuthenticationError) {
                navigate('/login', { replace: true });
                return;
            }
            setFormError(getErrorMessage(error));
        }
        finally {
            setIsSaving(false);
        }
    }
    async function changeUserStatus(user, nextStatus) {
        if (nextStatus === user.status)
            return;
        setActionError('');
        try {
            const updatedUser = await updateUserStatus(user.id, nextStatus === 'Active' ? 'active' : 'inactive');
            const updatedRecord = fromApiUser(updatedUser, projectOptions);
            setUsers((current) => current.map((currentUser) => currentUser.id === updatedRecord.id ? updatedRecord : currentUser));
            updateSelectedUser(updatedRecord);
            const msg = `${user.name} has been ${nextStatus === 'Active' ? 'activated' : 'deactivated'} successfully.`;
            if (nextStatus === 'Active') {
                toast.success(msg);
            }
            else {
                toast.error(msg);
            }
        }
        catch (error) {
            if (error instanceof AuthenticationError) {
                setActionError(getErrorMessage(error));
                return;
            }
            setActionError(getErrorMessage(error));
        }
    }
    async function toggleStatus(user) {
        const nextStatus = user.status === 'Active' ? 'Inactive' : 'Active';
        const action = nextStatus === 'Inactive' ? 'deactivate' : 'activate';
        const confirmed = await confirm({
            title: `${action === 'deactivate' ? 'Deactivate' : 'Activate'} ${user.name}?`,
            message: `This will ${action} ${user.name}'s account. Do you want to continue?`,
            confirmText: action === 'deactivate' ? 'Yes, deactivate' : 'Yes, activate',
            confirmVariant: nextStatus === 'Inactive' ? 'warning' : 'primary',
        });
        if (!confirmed)
            return;
        await changeUserStatus(user, nextStatus);
    }
    function openView(user) {
        navigate(`/users/${encodeURIComponent(user.id)}`);
    }
    function closeUserDetails() {
        userDetailsRequestId.current += 1;
        setViewingUser(null);
        setViewingUserPreview(null);
        setIsLoadingUserDetails(false);
        setUserDetailsError('');
        setUserActivityError('');
        if (searchParams.has('viewUserId')) {
            const next = new URLSearchParams(searchParams);
            next.delete('viewUserId');
            setSearchParams(next, { replace: true });
        }
    }
    async function submitPasswordReset(event) {
        event.preventDefault();
        if (!passwordResetUser || !newPassword.trim()) {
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
            await resetUserPassword(passwordResetUser.id, newPassword, logoutAllDevices);
            toast.success(
                logoutAllDevices
                    ? `Password reset and logged out from all devices for ${passwordResetUser.name}.`
                    : `Password reset for ${passwordResetUser.name}.`
            );
            setPasswordResetUser(null);
            setNewPassword('');
            setLogoutAllDevices(true);
        }
        catch (error) {
            if (error instanceof AuthenticationError) {
                navigate('/login', { replace: true });
                return;
            }
            setPasswordResetError(getErrorMessage(error));
        }
        finally {
            setIsResettingPassword(false);
        }
    }
    function closePasswordReset() {
        setPasswordResetUser(null);
        setNewPassword('');
        setPasswordResetError('');
    }
    async function removeUser(user) {
        const confirmed = await confirm({
            title: 'Delete User',
            message: `Are you sure you want to delete ${user.name}? This action cannot be undone.`,
            confirmText: 'Delete User',
            confirmVariant: 'danger',
        });
        if (!confirmed)
            return;
        setActionError('');
        try {
            await deleteUser(user.id);
            setSelectedUsers((current) => {
                if (!current.has(user.id))
                    return current;
                const next = new Map(current);
                next.delete(user.id);
                return next;
            });
            toast.success('User deleted successfully.');
            if (page > 1 && totalUsers - 1 <= (page - 1) * PAGE_SIZE) {
                setIsLoading(true);
                setLoadError('');
                setPage((current) => current - 1);
            }
            else {
                setIsLoading(true);
                setLoadError('');
                setRefreshKey((current) => current + 1);
            }
        }
        catch (error) {
            if (error instanceof AuthenticationError) {
                navigate('/login', { replace: true });
                return;
            }
            setActionError(getErrorMessage(error));
        }
    }
    return (<ResponsiveLayout title="User Management" description="Create and manage platform user accounts." icon={<UsersIcon size={24}/>} headerActions={canCreateUser ? (<PrimaryButton icon={<Plus size={16}/>} onClick={openCreate}>
          Create User
        </PrimaryButton>) : undefined}>
      <div className="user-management-page">
      {actionError && (<AlertMessage type="error" description={actionError} dismissible onClose={() => setActionError('')} action={actionError === 'Your session has expired. Please sign in again.' ? (<SecondaryButton size="sm" onClick={() => navigate('/login', { replace: true })}>
                Sign in
              </SecondaryButton>) : undefined}/>)}
      {loadError && (<AlertMessage type="error" description={loadError} dismissible onClose={() => setLoadError('')} action={loadError === 'Your session has expired. Please sign in again.' ? (<SecondaryButton size="sm" onClick={() => navigate('/login', { replace: true })}>
                Sign in
              </SecondaryButton>) : undefined}/>)}

      <section className="users-card user-filter-card" aria-label="User search and filters">
        <label className="search-box user-search">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <span className="visually-hidden">Search by ID, name, email, or phone</span>
          <input type="search" placeholder="Search by ID, name, email, phone..." maxLength={100} value={search} onChange={(event) => updateFilter(setSearch, event.target.value)}/>
          {search && <button className="clear-search" type="button" onClick={() => updateFilter(setSearch, '')} aria-label="Clear search">×</button>}
        </label>
        <div className="user-filters">
          <div className="filter-caption"><span className="filter-glyph" aria-hidden="true">☷</span> Filters</div>
          <div className="filter-select" style={{ minWidth: '175px' }}>
            <SearchableSelect
              options={[{ value: 'All', label: 'All roles' }, ...roleOptions]}
              value={roleFilter}
              onChange={(val) => updateFilter(setRoleFilter, val || 'All')}
              placeholder="All roles"
              searchPlaceholder="Search roles..."
              ariaLabel="Filter by role"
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
            disabled={!search && roleFilter === 'All' && statusFilter === 'All'}
            onClick={() => {
              setIsLoading(true);
              setSearch('');
              setRoleFilter('All');
              setStatusFilter('All');
              setPage(1);
            }}
          >
            Reset Filters
          </SecondaryButton>
        </div>
      </section>

      <section className="users-card user-table-card" aria-label="Platform users">
        <div className="user-table-heading">
          <div><h2>Platform users</h2><span className="count-pill">{totalUsers} users</span></div>
          <span className="table-heading-caption">SUPER ADMIN DIRECTORY</span>
        </div>
        <div className="table-scroll">
          <table className="users-table user-management-table">
            <thead><tr>
              <th scope="col" className="user-selection-cell">
                <input type="checkbox" aria-label="Select all users on this page" checked={allPageUsersSelected} ref={(element) => {
            if (element)
                element.indeterminate = !allPageUsersSelected && pageUsers.some((user) => selectedUsers.has(user.id));
        }} disabled={isLoading || isBulkUpdating || isAssigningProjects || pageUsers.length === 0} onChange={(event) => togglePageSelection(event.target.checked)}/>
              </th>
              <th scope="col">USER ID</th>
              <th scope="col">USER</th>
              <th scope="col">EMAIL ADDRESS</th>
              <th scope="col">ROLE</th>
              <th scope="col">PHONE</th>
              <th scope="col">PROJECTS</th>
              <th scope="col">STATUS</th>
              <th scope="col">CREATED DATE</th>
              <th scope="col" className="actions-col-header">ACTIONS</th>
            </tr></thead>
            <tbody>
              {isLoading ? (<TableSkeletonRows rows={PAGE_SIZE} columns={8} hasSelection hasActions/>) : pageUsers.length === 0 ? (<tr>
                  <td colSpan={10}>
                    {search || roleFilter !== 'All' || statusFilter !== 'All' ? (<NoSearchResults query={search} onClearSearch={() => {
                    setSearch('');
                    setRoleFilter('All');
                    setStatusFilter('All');
                }}/>) : (<EmptyState title="No users in directory" description="Get started by creating the first platform user account." action={<button type="button" className="button button--primary" onClick={openCreate}>
                            Create user
                          </button>} size="sm"/>)}
                  </td>
                </tr>) : (pageUsers.map((user) => (<tr key={user.id}>
                    <td className="user-selection-cell">
                      <input type="checkbox" aria-label={`Select ${user.name}`} checked={selectedUsers.has(user.id)} disabled={isBulkUpdating || isAssigningProjects} onChange={(event) => toggleUserSelection(user, event.target.checked)}/>
                    </td>
                    <td><span className="user-id-chip">{user.userId}</span></td>
                    <td><button type="button" className="user-cell user-cell-link" title={`View ${user.name}`} onClick={() => void openView(user)}>
                      <Avatar name={user.name} size="sm"/>
                      <span className="user-identity"><strong>{user.name}</strong><span>Platform account</span></span>
                    </button></td>
                    <td><span className="user-email"><span className="email-glyph" aria-hidden="true">✉</span>{user.email}</span></td>
                    <td>
                      {(() => {
                        const matchedRole = roleOptions.find((r) => r.name === user.role);
                        const targetRoleId = user.platformRoleId || matchedRole?.id;
                        const roleLabel = user.roleDisplayName || matchedRole?.displayName || formatRoleLabel(user.role);
                        return targetRoleId ? (
                          <button
                            type="button"
                            className="role-badge role-badge--clickable"
                            title={`View ${roleLabel} role details`}
                            onClick={() => navigate(`/roles-permissions/${encodeURIComponent(targetRoleId)}`)}
                          >
                            <span className="role-glyph" aria-hidden="true">◈</span>{roleLabel}
                          </button>
                        ) : (
                          <span className="role-badge"><span className="role-glyph" aria-hidden="true">◈</span>{roleLabel}</span>
                        );
                      })()}
                    </td>
                    <td className="secondary-cell">{user.phone || '—'}</td>
                    <td className="project-cell">
                      <ProjectChipsCell
                        projects={user.projectItems}
                        onSelectProject={(projectId) =>
                          navigate(`/project-management?projectId=${encodeURIComponent(projectId)}`)
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={user.status === 'Active'}
                        aria-label={`Toggle ${user.name} status (currently ${user.status})`}
                        title={!canModifyUser ? 'No permission to modify status' : user.status === 'Active' ? 'Click to deactivate user' : 'Click to activate user'}
                        disabled={!canModifyUser}
                        className={`user-status-toggle ${user.status === 'Active' ? 'user-status-toggle--active' : 'user-status-toggle--inactive'}`}
                        onClick={() => canModifyUser && void changeUserStatus(user, user.status === 'Active' ? 'Inactive' : 'Active')}
                      >
                        <span className="user-status-toggle__track" aria-hidden="true">
                          <span className="user-status-toggle__thumb" />
                        </span>
                        <span className="user-status-toggle__label">{user.status}</span>
                      </button>
                    </td>
                    <td className="secondary-cell date-cell">
                      <div className="created-date-stack">
                        <span>{formatDate(user.createdAt)}</span>
                        {user.createdBy ? (
                          <span className="created-by-meta">
                            Created by{' '}
                            <button
                              type="button"
                              className="created-by-link"
                              title={`View ${user.createdBy.name}`}
                              onClick={() => navigate(`/users/${encodeURIComponent(user.createdBy.id)}`)}
                            >
                              {user.createdBy.name}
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
                          aria-expanded={actionMenuState?.user?.id === user.id}
                          aria-label={`Actions for ${user.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (actionMenuState?.user?.id === user.id) {
                              setActionMenuState(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const openUpwards = rect.bottom + 180 > window.innerHeight;
                            setActionMenuState({
                              user,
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
                  </tr>)))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>Showing <strong>{totalUsers ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, totalUsers)}</strong> of <strong>{totalUsers}</strong> users</span>
          <div className="pagination">
            <button className="page-button" type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => { setIsLoading(true); setLoadError(''); setPage((current) => Math.max(1, current - 1)); }}>‹</button>
            <span>Page <strong>{page}</strong> of <strong>{pageCount}</strong></span>
            <button className="page-button" type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => { setIsLoading(true); setLoadError(''); setPage((current) => Math.min(pageCount, current + 1)); }}>›</button>
          </div>
        </div>
      </section>

      <footer className="user-page-footer">DBMS SUPER ADMIN <span>•</span> USER DIRECTORY</footer>

      {selectedUsers.size > 0 && canModifyUser && (<div className="user-bulk-action-bar" role="region" aria-label="Bulk user actions">
          <span className="user-bulk-selection-count">
            {selectedUsers.size} selected
          </span>
          <button type="button" className="button button--primary" disabled={isBulkUpdating || isAssigningProjects || isLoading} onClick={() => void changeSelectedUsersStatus(true)}>
            Activate Selected
          </button>
          <button type="button" className="button button--secondary" disabled={isBulkUpdating || isAssigningProjects || isLoading} onClick={() => void changeSelectedUsersStatus(false)}>
            Deactivate Selected
          </button>
          <button type="button" className="button button--secondary" disabled={isBulkUpdating || isAssigningProjects || isLoading} onClick={openProjectAssignment}>
            Assign Projects
          </button>
          <button type="button" className="user-bulk-clear" disabled={isBulkUpdating || isAssigningProjects} onClick={() => setSelectedUsers(new Map())}>
            Clear
          </button>
        </div>)}

      <Modal isOpen={isProjectAssignmentOpen} onClose={closeProjectAssignment} kicker="PROJECT ASSIGNMENT" title="Add projects to selected users" size="sm">
        <form className="user-form" onSubmit={assignProjectsToSelectedUsers}>
          <p>
            Add projects to {selectedUsers.size} selected user{selectedUsers.size === 1 ? '' : 's'}.
            Their current project assignments will be kept.
          </p>
          {projectAssignmentError && (<div className="inline-alert inline-alert--error" role="alert">
              {projectAssignmentError}
            </div>)}
          <fieldset className="project-assignment-options">
            <legend>Projects to add</legend>
            {projectOptions.map((project) => (<label className="project-assignment-option" key={project.id}>
                <input type="checkbox" checked={selectedProjectsToAdd.includes(project.id)} disabled={isAssigningProjects || isLoading} onChange={() => toggleProjectToAdd(project.id)}/>
                <span>{project.name}</span>
              </label>))}
          </fieldset>
          <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
            <SecondaryButton onClick={closeProjectAssignment}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={isAssigningProjects || isLoading || selectedProjectsToAdd.length === 0} isLoading={isAssigningProjects} loadingText="Assigning...">
              Add projects
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isFormOpen} onClose={closeForm} kicker="ACCESS CONTROL" title={editingId ? 'Edit user details' : 'Create user account'} size="md">
        <form className="user-form" onSubmit={saveUser} noValidate>
          <p className="form-demo-hint">Changes are saved to the platform user directory.</p>
          {formError && <div className="inline-alert inline-alert--error" role="alert">{formError}</div>}
          <label className="field"><span>Full name <span className="required-mark">*</span></span><input autoComplete="name" maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}/></label>
          <label className="field"><span>Email address <span className="required-mark">*</span></span><input type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}/></label>
          <label className="field"><span>Phone number</span><input type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="e.g. +91 9876543210" value={form.phoneNumber} onChange={(event) => setForm((current) => ({ ...current, phoneNumber: event.target.value }))}/></label>
          {!editingId && <label className="field"><span>Password <span className="required-mark">*</span></span><input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} required/></label>}
          <label className="field">
            <span>Role <span className="required-mark">*</span></span>
            <SearchableSelect
              options={
                editingId && form.role && !roleOptions.some((r) => r.value === form.role)
                  ? [{ value: form.role, label: `${form.role} (Inactive)`, disabled: false }, ...roleOptions]
                  : roleOptions
              }
              value={form.role}
              onChange={(val) => setForm((current) => ({ ...current, role: val }))}
              placeholder="Select a role"
              searchPlaceholder="Search active roles..."
              ariaLabel="Select user role"
            />
          </label>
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
            {form.projects.length > 0 && (<div className="selected-projects" aria-label="Selected projects">
                {form.projects.map((project) => (<span className="selected-project-chip" key={project}>
                    {projectOptions.find((option) => option.id === project)?.name ?? project}
                    <button type="button" aria-label={`Remove ${project}`} onClick={() => setForm((current) => ({
                    ...current,
                    projects: current.projects.filter((assigned) => assigned !== project),
                }))}>×</button>
                  </span>))}
              </div>)}
            <span className="field-hint">
              Optional. Select one or more projects.
            </span>
          </div>
          <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
            <SecondaryButton onClick={closeForm}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={isSaving || projectOptions.length === 0} isLoading={isSaving} loadingText="Saving...">
              {editingId ? 'Save changes' : 'Create user'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <SideDrawer isOpen={Boolean(viewingUserPreview)} onClose={closeUserDetails} kicker="USER PROFILE & AUDIT" title={viewingUser?.fullName ?? viewingUserPreview?.name ?? 'User details'} description={viewingUser?.email ?? viewingUserPreview?.email} width="min(520px, 100vw)" bodyClassName="user-audit-drawer-body">
        {isLoadingUserDetails && (<div className="user-audit-state" role="status">Loading user details and activity…</div>)}
        {userDetailsError && (<AlertMessage type="error" description={userDetailsError}/>)}
        {(viewingUser || viewingUserPreview) && !isLoadingUserDetails && (<>
            <section className="user-audit-section" aria-labelledby="user-audit-account-heading">
              <h4 id="user-audit-account-heading">Account details</h4>
              <dl className="user-audit-details">
                <div><dt>User ID</dt><dd>{viewingUser?.id ?? viewingUserPreview?.userId}</dd></div>
                <div><dt>Role</dt><dd>{viewingUser?.role ?? viewingUserPreview?.role}</dd></div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge status={viewingUser?.status === 'active' || viewingUserPreview?.status === 'Active' ? 'Active' : 'Inactive'} size="sm"/>
                  </dd>
                </div>
                <div><dt>Phone</dt><dd>{viewingUser?.phoneNumber ?? viewingUserPreview?.phone ?? 'Not provided'}</dd></div>
                <div><dt>Created</dt><dd>{formatDateTime(viewingUser?.createdAt ?? viewingUserPreview?.createdAt)}</dd></div>
              </dl>
            </section>

            <section className="user-audit-section" aria-labelledby="user-audit-login-heading">
              <h4 id="user-audit-login-heading">Last login</h4>
              <dl className="user-audit-details">
                <div><dt>Date and time</dt><dd>{formatDateTime(viewingUser?.lastLoginAt)}</dd></div>
                <div><dt>IP address</dt><dd>{viewingUser?.lastLoginIp ?? 'Not recorded'}</dd></div>
                <div><dt>Device</dt><dd>{viewingUser?.lastLoginDevice ?? 'Not recorded'}</dd></div>
              </dl>
            </section>

            <section className="user-audit-section" aria-labelledby="user-audit-projects-heading">
              <h4 id="user-audit-projects-heading">Assigned projects</h4>
              {viewingUser?.assignedProjects.length ? (<ul className="user-audit-project-list">
                  {viewingUser.assignedProjects.map((project) => (<li key={project.id}>
                      <strong>{project.name}</strong>
                      <span>Project ID: {project.id}</span>
                      {project.description && <span>{project.description}</span>}
                      {project.status && <span>Status: {project.status}</span>}
                      {project.assignedAt && <span>Assigned: {formatDateTime(project.assignedAt)}</span>}
                    </li>))}
                </ul>) : !viewingUser && viewingUserPreview?.projects.length ? (<ul className="user-audit-project-list">
                  {viewingUserPreview.projects.map((project) => (<li key={project}>
                      <strong>{project}</strong>
                      <span>Project details were not returned by the user details API.</span>
                    </li>))}
                </ul>) : (<p className="user-audit-empty">
                  {viewingUser ? 'No project assignments are recorded.' : 'Project details are unavailable.'}
                </p>)}
            </section>

            <section className="user-audit-section" aria-labelledby="user-audit-history-heading">
              <h4 id="user-audit-history-heading">Historical activity</h4>
              {userActivityError && (<p className="user-audit-empty" role="alert">
                  Could not load audit activity: {userActivityError}
                </p>)}
              {viewingUser?.activityHistory?.length ? (<ol className="user-audit-timeline">
                  {viewingUser.activityHistory.map((activity) => (<li key={activity.id}>
                      <div className="user-audit-activity-heading">
                        <strong>{activity.action}</strong>
                        <time dateTime={activity.createdAt}>{formatDateTime(activity.createdAt)}</time>
                      </div>
                      {activity.description && <p>{activity.description}</p>}
                      {(activity.before != null || activity.after != null) && (<div className="user-audit-change">
                          {activity.before != null && (<div>
                              <span>Before</span>
                              <pre>{formatAuditValue(activity.before)}</pre>
                            </div>)}
                          {activity.after != null && (<div>
                              <span>After</span>
                              <pre>{formatAuditValue(activity.after)}</pre>
                            </div>)}
                        </div>)}
                      {(activity.ipAddress || activity.device) && (<span className="user-audit-activity-meta">
                          {[activity.ipAddress, activity.device].filter(Boolean).join(' · ')}
                        </span>)}
                    </li>))}
                </ol>) : (<p className="user-audit-empty">
                  {userActivityError
                    ? 'No activity records could be displayed.'
                    : viewingUser?.activityHistory
                        ? 'No historical activity is recorded.'
                        : 'Activity history is not available from the user details API.'}
                </p>)}
            </section>
          </>)}
      </SideDrawer>

      <Modal isOpen={Boolean(passwordResetUser)} onClose={closePasswordReset} kicker="ACCOUNT SECURITY" title="Reset password" size="sm">
        {passwordResetUser && (<form className="user-form" onSubmit={submitPasswordReset}>
            <p>Set a new password for {passwordResetUser.name}.</p>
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
                  onChange={(event) => setNewPassword(event.target.value)}
                  style={{ width: '100%', paddingRight: '38px' }}
                  required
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
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', color: '#334155', cursor: 'pointer', marginTop: '4px' }}>
              <input
                type="checkbox"
                checked={logoutAllDevices}
                onChange={(event) => setLogoutAllDevices(event.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#f96321', cursor: 'pointer' }}
              />
              <span>Logout from all devices</span>
            </label>
            <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <SecondaryButton onClick={closePasswordReset}>Cancel</SecondaryButton>
              <PrimaryButton type="submit" disabled={isResettingPassword} isLoading={isResettingPassword} loadingText="Saving...">
                Reset password
              </PrimaryButton>
            </div>
          </form>)}
      </Modal>
      </div>
      {actionMenuState && typeof document !== 'undefined' && createPortal(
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
                const target = actionMenuState.user;
                setActionMenuState(null);
                void openView(target);
              }}
            >
              <Eye size={14} aria-hidden="true" />
              <span>View Details</span>
            </button>
            {canModifyUser && (
              <button
                type="button"
                role="menuitem"
                className="user-actions-item user-actions-item--edit"
                onClick={() => {
                  const target = actionMenuState.user;
                  setActionMenuState(null);
                  openEdit(target);
                }}
              >
                <Pencil size={14} aria-hidden="true" />
                <span>Edit User</span>
              </button>
            )}
            {canModifyUser && (
              <button
                type="button"
                role="menuitem"
                className="user-actions-item user-actions-item--reset"
                onClick={() => {
                  const target = actionMenuState.user;
                  setActionMenuState(null);
                  setPasswordResetUser(target);
                  setNewPassword('');
                  setShowResetPassword(false);
                  setLogoutAllDevices(true);
                  setPasswordResetError('');
                }}
              >
                <KeyRound size={14} aria-hidden="true" />
                <span>Reset Password</span>
              </button>
            )}
            {canDeleteUser && (
              <button
                type="button"
                role="menuitem"
                aria-disabled="true"
                title="This feature is not available right now."
                className="user-actions-item user-actions-item--delete user-actions-item--disabled"
                onClick={() => {
                  setActionMenuState(null);
                  toast.info('This feature is not available right now.');
                }}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete User</span>
              </button>
            )}
          </div>
        </>,
        document.body
      )}
    </ResponsiveLayout>);
}
export default UserManagementPage;
