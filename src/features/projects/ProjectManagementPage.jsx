import { useCallback, useEffect, useMemo, useState, } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { hasModulePermission } from "../../constants/platformModules";
import { ArrowDownUp, Calendar, Check, ChevronDown, CircleCheck, Clock3, ExternalLink, FolderKanban, LayoutGrid, Mail, CalendarClock, PauseCircle, Pencil, Phone, Plus, Search, Trash2, Upload, UserRound, UserRoundPlus, Users, UsersRound, X, } from "lucide-react";
import ResponsiveLayout from "../../components/layout/ResponsiveLayout";
import { useToast, useConfirm } from "../../context";
import { Modal, ImagePreview } from "../../components/overlays";
import { StatisticsCard, StatusBadge, DataDetailView } from "../../components/data-display";
import { CardSkeleton, EmptyState, NoSearchResults } from "../../components/feedback";
import { PrimaryButton, SecondaryButton, DangerButton, BackButton } from "../../components/ui/buttons";
import { AlertMessage } from "../../components/notifications";
import { DEFAULT_PROJECT_THEME, initialProjectAdmins, projectStatuses, } from "./projectData";
import "./projectManagement.css";
import { getFromStorage, saveToStorage } from "../../utils/storage";
import { createProject, createProjectAdmin, deleteProject as deleteProjectRequest, deleteProjectAdmin, getProject, getProjectStats, listProjectAdmins, listProjects, ProjectAuthenticationError, updateProject, updateProjectAdmin, } from "./projectService";
const PROJECT_ADMINS_STORAGE_KEY = "platform-admin.project-admins";
const emptyProjectForm = {
    name: "",
    description: "",
    panelLinks: [],
};
const emptyAdminForm = {
    name: "",
    email: "",
    phone: "",
    username: "",
    status: "Active",
    projectIds: [],
};
// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatDate(value) {
    if (!value)
        return "—";
    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(new Date(`${value}T12:00:00`));
}
function initials(name) {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0] ?? "")
        .join("")
        .toUpperCase();
}
function totalUsers(project) {
    return project.userTypes.reduce((s, ut) => s + (ut.count || 0), 0);
}
function statusClass(status) {
    return status.toLowerCase().replace(/\s+/g, "-");
}
function isProjectAdminActive(admin) {
    return admin.status.toLowerCase() === "active" || admin.isActive === true;
}
function processLogoFile(file) {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith("image/")) {
            reject(new Error("Please upload an image file (PNG, JPG, SVG, WebP)."));
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            reject(new Error("Image size should be less than 2MB."));
            return;
        }
        if (file.type === "image/svg+xml") {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Failed to read SVG file."));
            reader.readAsDataURL(file);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const maxSize = 256;
                let width = img.width;
                let height = img.height;
                if (width > height) {
                    if (width > maxSize) {
                        height = Math.round((height * maxSize) / width);
                        width = maxSize;
                    }
                }
                else {
                    if (height > maxSize) {
                        width = Math.round((width * maxSize) / height);
                        height = maxSize;
                    }
                }
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                if (ctx) {
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = "high";
                    ctx.drawImage(img, 0, 0, width, height);
                    resolve(canvas.toDataURL("image/png", 0.92));
                }
                else {
                    resolve(reader.result);
                }
            };
            img.onerror = () => reject(new Error("Failed to process image."));
            img.src = reader.result;
        };
        reader.onerror = () => reject(new Error("Failed to read image file."));
        reader.readAsDataURL(file);
    });
}
function ProjectLogo({ name, size }) {
    return (<span className={`pm-project-logo pm-project-logo--${size}`} style={{ background: DEFAULT_PROJECT_THEME }}>
      {initials(name)}
    </span>);
}
function SummaryCard({ title, value, icon, tone }) {
    return (<StatisticsCard title={title} value={value} icon={icon} tone={tone} subtitle="Across the platform" className="projects-summary-card"/>);
}
function ModalActions({ onCancel, submitLabel = "Save", cancelLabel = "Cancel", hideSubmit = false, submitDisabled = false, }) {
    return (<div className="projects-modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '16px' }}>
      <SecondaryButton type="button" onClick={onCancel}>
        {cancelLabel}
      </SecondaryButton>
      {!hideSubmit && (<PrimaryButton type="submit" disabled={submitDisabled} icon={<Check size={15}/>}>
          {submitLabel}
        </PrimaryButton>)}
    </div>);
}
// ─── Main Component ───────────────────────────────────────────────────────────
function ProjectManagementPage() {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { confirm } = useConfirm();
    const authUser = useSelector((state) => state.auth.user);
    const canCreateProject = hasModulePermission(authUser, "projects", "create");
    const canModifyProject = hasModulePermission(authUser, "projects", "modify");
    const canDeleteProject = hasModulePermission(authUser, "projects", "delete");
    // ── data ──
    const [projects, setProjects] = useState([]);
    const [admins, setAdmins] = useState([]);
    const [isLoadingProjects, setIsLoadingProjects] = useState(true);
    const [projectLoadError, setProjectLoadError] = useState("");
    const [isSavingProject, setIsSavingProject] = useState(false);
    const [deletingProjectId, setDeletingProjectId] = useState(null);
    // ── view ──
    const [detailProject, setDetailProject] = useState(null);
    const [projectModalOpen, setProjectModalOpen] = useState(false);
    const [adminModalOpen, setAdminModalOpen] = useState(false);
    const [viewAdmin, setViewAdmin] = useState(null);
    const [previewImage, setPreviewImage] = useState(null);
    // ── form ──
    const [editingProjectId, setEditingProjectId] = useState(null);
    const [editingAdminId, setEditingAdminId] = useState(null);
    const [projectForm, setProjectForm] = useState(emptyProjectForm);
    const [adminForm, setAdminForm] = useState(emptyAdminForm);
    const [projectError, setProjectError] = useState("");
    const [adminError, setAdminError] = useState("");
    // ── list controls ──
    const [searchParams, setSearchParams] = useSearchParams();
    const urlProjectId = searchParams.get("projectId") || "";
    const [search, setSearch] = useState(() => searchParams.get("search") || "");
    const [sortAscending, setSortAscending] = useState(() => searchParams.get("order") !== "desc");
    useEffect(() => {
        const next = new URLSearchParams();
        if (search.trim()) next.set("search", search.trim());
        if (!sortAscending) next.set("order", "desc");
        const activeProjectId = detailProject?.id || detailProject?.projectId || urlProjectId;
        if (activeProjectId) next.set("projectId", activeProjectId);
        setSearchParams(next, { replace: true });
    }, [search, sortAscending, detailProject, urlProjectId, setSearchParams]);
    useEffect(() => {
        if (!urlProjectId) return;
        const currentId = detailProject?.id || detailProject?.projectId;
        if (currentId === urlProjectId) return;
        const matched = projects.find((p) => p.id === urlProjectId || p.projectId === urlProjectId);
        if (matched) {
            void openProjectDetail(matched);
            return;
        }
        getProject(urlProjectId)
            .then((fresh) => {
            if (fresh) setDetailProject(fresh);
        })
            .catch(() => { });
    }, [urlProjectId, projects]);
    // ── notifications ──
    const [notice, setNotice] = useState("");
    const [stats, setStats] = useState(null);
    // ── API ──────────────────────────────────────────────────────────────────
    const refreshStats = useCallback(async () => {
        try {
            const nextStats = await getProjectStats();
            setStats(nextStats);
        }
        catch {
            // Graceful fallback to client-calculated counts
        }
    }, []);
    const refreshAdmins = useCallback(async () => {
        try {
            const list = await listProjectAdmins();
            setAdmins(Array.isArray(list) ? list : []);
        }
        catch {
            // Keep existing admins state on transient error
        }
    }, []);
    const refreshProjects = useCallback(async () => {
        setIsLoadingProjects(true);
        try {
            const next = await listProjects();
            setProjects(next);
            setProjectLoadError("");
            void refreshStats();
            void refreshAdmins();
            return next;
        }
        catch (error) {
            if (error instanceof ProjectAuthenticationError) {
                navigate("/login", { replace: true });
                return null;
            }
            setProjectLoadError(error instanceof Error ? error.message : "Could not load projects.");
            return null;
        }
        finally {
            setIsLoadingProjects(false);
        }
    }, [navigate, refreshAdmins, refreshStats]);
    useEffect(() => {
        const ctrl = new AbortController();
        setIsLoadingProjects(true);
        Promise.allSettled([
            listProjects(undefined, ctrl.signal),
            getProjectStats(ctrl.signal),
            listProjectAdmins(ctrl.signal),
        ])
            .then(([projRes, statsRes, adminRes]) => {
            if (ctrl.signal.aborted)
                return;
            if (projRes.status === "fulfilled") {
                setProjects(projRes.value);
                setProjectLoadError("");
            }
            else {
                const err = projRes.reason;
                if (err instanceof ProjectAuthenticationError) {
                    navigate("/login", { replace: true });
                    return;
                }
                setProjectLoadError(err instanceof Error ? err.message : "Could not load projects.");
            }
            if (statsRes.status === "fulfilled") {
                setStats(statsRes.value);
            }
            if (adminRes.status === "fulfilled" && Array.isArray(adminRes.value) && adminRes.value.length > 0) {
                setAdmins(adminRes.value);
                saveToStorage(PROJECT_ADMINS_STORAGE_KEY, adminRes.value);
            }
        })
            .finally(() => {
            if (!ctrl.signal.aborted)
                setIsLoadingProjects(false);
        });
        return () => ctrl.abort();
    }, [navigate]);
    useEffect(() => {
        const sync = (e) => {
            if (e.key !== PROJECT_ADMINS_STORAGE_KEY)
                return;
            try {
                setAdmins(getFromStorage(PROJECT_ADMINS_STORAGE_KEY, initialProjectAdmins));
            }
            catch {
                /* ignore */
            }
        };
        window.addEventListener("storage", sync);
        return () => window.removeEventListener("storage", sync);
    }, []);
    function persistAdmins(next) {
        try {
            saveToStorage(PROJECT_ADMINS_STORAGE_KEY, next);
            setAdmins(next);
            return true;
        }
        catch (err) {
            setNotice(err instanceof Error ? err.message : "Could not save.");
            return false;
        }
    }
    // ── Derived ───────────────────────────────────────────────────────────────
    const visibleProjects = useMemo(() => {
        const q = search.trim().toLowerCase();
        return projects
            .filter((p) => !q ||
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q))
            .sort((a, b) => {
            const cmp = a.name.localeCompare(b.name);
            return sortAscending ? cmp : -cmp;
        });
    }, [projects, search, sortAscending]);
    const counts = {
        total: stats?.totalProjects ?? projects.length,
        panels: stats?.totalPanels ?? projects.reduce((sum, p) => sum + (p.panelLinks?.length || 0), 0),
        admins: stats?.totalProjectAdmins ?? admins.length,
    };
    function projectName(id) {
        return projects.find((p) => p.id === id)?.name;
    }
    function adminProjectIds(a) {
        return [...new Set([...(a.projectIds || [])])];
    }
    // ── Project handlers ──────────────────────────────────────────────────────
    function openAddProject() {
        setEditingProjectId(null);
        setProjectForm(emptyProjectForm);
        setProjectError("");
        setProjectModalOpen(true);
    }
    function openEditProject(project) {
        setEditingProjectId(project.id);
        setProjectForm({
            name: project.name || "",
            description: project.description || "",
            panelLinks: Array.isArray(project.panelLinks) ? project.panelLinks : [],
        });
        setProjectError("");
        setProjectModalOpen(true);
    }
    async function openProjectDetail(project) {
        setDetailProject(project);
        try {
            const fresh = await getProject(project.projectId || project.id);
            if (fresh) {
                setDetailProject(fresh);
            }
        }
        catch {
            // Keep current project in case of error
        }
    }
    async function saveProject(e) {
        e.preventDefault();
        const name = projectForm.name.trim();
        if (!name) {
            setProjectError("Project name is required.");
            return;
        }
        for (const pl of projectForm.panelLinks) {
            if (!pl.name.trim()) {
                setProjectError("Each panel must have a name.");
                return;
            }
            if (!pl.url.trim()) {
                setProjectError(`Panel "${pl.name}" must have a URL.`);
                return;
            }
        }
        setIsSavingProject(true);
        setProjectError("");
        try {
            if (editingProjectId) {
                await updateProject(editingProjectId, { ...projectForm, name });
            }
            else {
                await createProject({ ...projectForm, name });
            }
            await refreshProjects();
            if (detailProject &&
                (detailProject.id === editingProjectId ||
                    detailProject.projectId === editingProjectId)) {
                try {
                    const fresh = await getProject(editingProjectId);
                    if (fresh)
                        setDetailProject(fresh);
                }
                catch {
                    // Keep current
                }
            }
            setProjectModalOpen(false);
            setNotice(editingProjectId
                ? "Project updated successfully."
                : "Project created successfully.");
        }
        catch (err) {
            if (err instanceof ProjectAuthenticationError) {
                navigate("/login", { replace: true });
                return;
            }
            setProjectError(err instanceof Error ? err.message : "Could not save project.");
        }
        finally {
            setIsSavingProject(false);
        }
    }
    async function deleteProject(project) {
        const confirmed = await confirm({
            title: `Delete Project: ${project.name}`,
            message: `Are you sure you want to delete "${project.name}"? This cannot be undone.`,
            confirmText: "Delete Project",
            confirmVariant: "danger",
        });
        if (!confirmed)
            return;
        setDeletingProjectId(project.id);
        setProjectLoadError("");
        try {
            await deleteProjectRequest(project.id);
            setProjects((cur) => cur.filter((p) => p.id !== project.id));
            if (detailProject?.id === project.id)
                setDetailProject(null);
            setNotice(`"${project.name}" deleted successfully.`);
            toast.success(`"${project.name}" deleted successfully.`);
        }
        catch (err) {
            if (err instanceof ProjectAuthenticationError) {
                navigate("/login", { replace: true });
                return;
            }
            setProjectLoadError(err instanceof Error ? err.message : "Could not delete project.");
        }
        finally {
            setDeletingProjectId(null);
        }
    }
    // ── Admin handlers ────────────────────────────────────────────────────────
    function openAddAdmin() {
        setEditingAdminId(null);
        setAdminForm(emptyAdminForm);
        setAdminError("");
        setAdminModalOpen(true);
    }
    function openEditAdmin(a) {
        const { id, ...v } = a;
        setEditingAdminId(id);
        setAdminForm(v);
        setAdminError("");
        setAdminModalOpen(true);
    }
    async function saveAdmin(e) {
        e.preventDefault();
        const name = adminForm.name.trim();
        const email = adminForm.email.trim().toLowerCase();
        if (!name || !email) {
            setAdminError("Full name and email are required.");
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setAdminError("Enter a valid email address.");
            return;
        }
        if (admins.some((a) => a.id !== editingAdminId && a.email.toLowerCase() === email)) {
            setAdminError("Email already exists.");
            return;
        }
        try {
            if (editingAdminId) {
                let updated;
                try {
                    updated = await updateProjectAdmin(editingAdminId, {
                        fullName: name,
                        email,
                        phone: adminForm.phone,
                        username: adminForm.username,
                        status: adminForm.status,
                        projects: adminForm.projectIds,
                    });
                }
                catch {
                    updated = { ...adminForm, id: editingAdminId, name, email };
                }
                const nextList = admins.map((a) => a.id === editingAdminId ? updated : a);
                persistAdmins(nextList);
            }
            else {
                let created;
                try {
                    created = await createProjectAdmin({
                        fullName: name,
                        email,
                        phone: adminForm.phone,
                        username: adminForm.username,
                        status: adminForm.status,
                        projects: adminForm.projectIds,
                    });
                }
                catch {
                    created = {
                        ...adminForm,
                        id: `admin-${Date.now()}`,
                        name,
                        email,
                    };
                }
                persistAdmins([created, ...admins]);
            }
            setAdminModalOpen(false);
            const msg = editingAdminId
                ? "Project Admin updated."
                : "Project Admin added.";
            setNotice(msg);
            toast.success(msg);
            void refreshStats();
        }
        catch (err) {
            setAdminError(err instanceof Error ? err.message : "Failed to save Project Admin.");
        }
    }
    async function toggleAdminStatus(a) {
        const nextStatus = a.status === "Active" ? "Inactive" : "Active";
        const confirmed = await confirm({
            title: `${nextStatus === "Inactive" ? "Deactivate" : "Activate"} Project Admin`,
            message: `Are you sure you want to ${nextStatus === "Inactive" ? "deactivate" : "activate"} ${a.name}?`,
            confirmText: nextStatus === "Inactive" ? "Deactivate" : "Activate",
            confirmVariant: nextStatus === "Inactive" ? "warning" : "primary",
        });
        if (!confirmed)
            return;
        try {
            await updateProjectAdmin(a.id, { status: nextStatus });
        }
        catch {
            // Local fallback
        }
        if (persistAdmins(admins.map((item) => item.id === a.id ? { ...item, status: nextStatus } : item))) {
            const msg = `${a.name} is now ${nextStatus.toLowerCase()}.`;
            setNotice(msg);
            toast.success(msg);
        }
    }
    async function deleteAdmin(a) {
        const confirmed = await confirm({
            title: "Delete Project Admin",
            message: `Are you sure you want to delete Project Admin ${a.name}?`,
            confirmText: "Delete Admin",
            confirmVariant: "danger",
        });
        if (!confirmed)
            return;
        try {
            await deleteProjectAdmin(a.id);
        }
        catch {
            // Local fallback
        }
        if (persistAdmins(admins.filter((item) => item.id !== a.id))) {
            const msg = `${a.name} deleted.`;
            setNotice(msg);
            toast.success(msg);
            void refreshStats();
        }
    }
    void [openEditAdmin, toggleAdminStatus, deleteAdmin];
    function toggleProjectSelection(id) {
        setAdminForm((f) => ({
            ...f,
            projectIds: f.projectIds.includes(id)
                ? f.projectIds.filter((x) => x !== id)
                : [...f.projectIds, id],
        }));
    }
    function changeSort(field) {
        if (sortField === field) {
            setSortAscending((v) => !v);
            return;
        }
        setSortField(field);
        setSortAscending(true);
    }
    // ── Panel/UserType form helpers ───────────────────────────────────────────
    const addPanelLink = () => setProjectForm((f) => ({
        ...f,
        panelLinks: [...f.panelLinks, { name: "", url: "" }],
    }));
    const removePanelLink = (i) => setProjectForm((f) => ({
        ...f,
        panelLinks: f.panelLinks.filter((_, idx) => idx !== i),
    }));
    const updatePanelLink = (i, field, val) => setProjectForm((f) => ({
        ...f,
        panelLinks: f.panelLinks.map((pl, idx) => idx === i ? { ...pl, [field]: val } : pl),
    }));
    const addUserType = () => setProjectForm((f) => ({
        ...f,
        userTypes: [...f.userTypes, { role: "", count: 0 }],
    }));
    const removeUserType = (i) => setProjectForm((f) => ({
        ...f,
        userTypes: f.userTypes.filter((_, idx) => idx !== i),
    }));
    const updateUserType = (i, field, val) => setProjectForm((f) => ({
        ...f,
        userTypes: f.userTypes.map((ut, idx) => idx === i ? { ...ut, [field]: val } : ut),
    }));
    // ─────────────────────────────────────────────────────────────────────────
    return (<ResponsiveLayout>
      <div className="projects-page-inner">
        <main className="projects-main">
          {/* ════════════════════════════════════════════════════════════════
            DETAIL VIEW
        ════════════════════════════════════════════════════════════════ */}
          {detailProject ? (<div className="pm-detail">
              {/* Back */}
              <div className="pm-detail__back">
                <BackButton onClick={() => {
                setDetailProject(null);
                const next = new URLSearchParams(searchParams);
                next.delete("projectId");
                setSearchParams(next, { replace: true });
            }} label="Back to Projects"/>
                <div className="pm-detail__back-actions">
                  {canModifyProject && (
                    <SecondaryButton size="sm" icon={<Pencil size={13}/>} onClick={() => openEditProject(detailProject)}>
                      Edit
                    </SecondaryButton>
                  )}
                  {canDeleteProject && (
                    <DangerButton size="sm" icon={<Trash2 size={13}/>} disabled={deletingProjectId === detailProject.id} isLoading={deletingProjectId === detailProject.id} loadingText="Deleting…" onClick={() => void deleteProject(detailProject)}>
                      Delete
                    </DangerButton>
                  )}
                </div>
              </div>

              {/* Header card */}
              <div className="pm-detail__header-card">
                <div className="pm-detail__header-accent" style={{
                background: DEFAULT_PROJECT_THEME,
            }}/>
                <div className="pm-detail__header-body">
                  <ProjectLogo name={detailProject.name} size="lg"/>
                  <div className="pm-detail__header-info">
                    <div className="pm-detail__header-top">
                      <h2 className="pm-detail__title">{detailProject.name}</h2>
                    </div>
                    {detailProject.description && (<p className="pm-detail__description">
                        {detailProject.description}
                      </p>)}
                    <div className="pm-detail__meta-row">
                      <span className="pm-detail__meta-item">
                        <LayoutGrid size={12}/>
                        <span>
                          <strong>{detailProject.panelLinks.length}</strong>{" "}
                          panel
                          {detailProject.panelLinks.length !== 1 ? "s" : ""}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Detail sections */}
              <div className="pm-detail__sections">
                {/* Panels */}
                <section className="projects-card">
                  <div className="projects-section-heading">
                    <div>
                      <h2>Panels</h2>
                      <p>Launch each panel via your super admin credentials.</p>
                    </div>
                  </div>
                  {detailProject.panelLinks.length === 0 ? (<p className="pm-empty-hint pm-empty-hint--spaced">
                      No panels configured. Edit the project to add panel links.
                    </p>) : (<div className="pm-panels-grid">
                      {detailProject.panelLinks.map((pl, i) => (<div key={i} className="pm-panel-card">
                          <span className="pm-panel-card__icon" style={{
                        background: DEFAULT_PROJECT_THEME,
                    }}>
                            <LayoutGrid size={14}/>
                          </span>
                          <span className="pm-panel-card__name">{pl.name}</span>
                          <a href={pl.url} target="_blank" rel="noopener noreferrer" className="pm-panel-card__launch">
                            <ExternalLink size={11}/> Launch
                          </a>
                        </div>))}
                    </div>)}
                </section>
              </div>
            </div>) : (
        /* ════════════════════════════════════════════════════════════════
         LISTING VIEW
      ════════════════════════════════════════════════════════════════ */
        <>
              {/* Page header */}
              <section className="projects-header-card">
                <div className="projects-heading-copy">
                  <span className="projects-heading-icon">
                    <FolderKanban size={24}/>
                  </span>
                  <div>
                    <h1>Project Management</h1>
                    <p>
                      Create and manage child projects, their panels, users, and
                      Project Admins.
                    </p>
                  </div>
                </div>
                <div className="projects-heading-actions" style={{ display: 'flex', gap: '8px' }}>
                  {canCreateProject && (
                    <>
                      <SecondaryButton icon={<UserRoundPlus size={15}/>} onClick={openAddAdmin}>
                        Add Project Admin
                      </SecondaryButton>
                      <PrimaryButton icon={<Plus size={16}/>} onClick={openAddProject}>
                        Add Project
                      </PrimaryButton>
                    </>
                  )}
                </div>
              </section>

              {notice && (<AlertMessage variant="success" message={notice} onClose={() => setNotice("")}/>)}
              {projectLoadError && (<AlertMessage variant="error" message={projectLoadError} action={<SecondaryButton size="sm" onClick={() => void refreshProjects()}>
                      Retry
                    </SecondaryButton>}/>)}

              {/* Stats */}
              <section className="projects-summary-grid" aria-label="Project summary">
                <SummaryCard title="Total Projects" value={counts.total} icon={<FolderKanban size={18}/>} tone="orange"/>
                <SummaryCard title="Total Panels" value={counts.panels} icon={<LayoutGrid size={18}/>} tone="green"/>
                <SummaryCard title="Total Project Admins" value={counts.admins} icon={<UsersRound size={18}/>} tone="blue"/>
              </section>

              {/* Projects card-grid */}
              <section className="projects-card">
                <div className="projects-section-heading">
                  <div>
                    <h2>Projects</h2>
                    <p>
                      Click a project to view its panels and user breakdown.
                    </p>
                  </div>
                </div>

                <div className="projects-toolbar">
                  <label className="projects-search">
                    <Search size={15} aria-hidden="true"/>
                    <span className="projects-visually-hidden">
                      Search projects
                    </span>
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search project name or description…"/>
                  </label>
                  <button className="projects-sort-button" type="button" onClick={() => setSortAscending((prev) => !prev)} title="Sort by project name">
                    <ArrowDownUp size={14}/> Sort: Name
                    <span>{sortAscending ? "↑" : "↓"}</span>
                  </button>
                </div>

                {isLoadingProjects ? (<CardSkeleton count={6} variant="project"/>) : visibleProjects.length === 0 ? (search ? (<NoSearchResults query={search} onClearSearch={() => {
                    setSearch("");
                }}/>) : (<EmptyState title="No projects yet" description="Get started by clicking Add Project to create the first project." action={<button type="button" className="projects-button projects-button--primary" onClick={openAddProject}>
                          <Plus size={15}/> Add Project
                        </button>}/>)) : (<div className="pm-cards-grid">
                    {visibleProjects.map((project) => (<article key={project.id} className="pm-project-card" style={{
                        "--card-theme": DEFAULT_PROJECT_THEME,
                    }}>
                        <div className="pm-project-card__accent"/>
                        <div className="pm-project-card__body">
                          <div className="pm-project-card__header">
                            <ProjectLogo name={project.name} size="sm"/>
                          </div>
                          <h3 className="pm-project-card__name">
                            {project.name}
                          </h3>
                          <p className="pm-project-card__desc">
                            {project.description || "No description provided."}
                          </p>
                          <div className="pm-project-card__meta">
                            <span>
                              <LayoutGrid size={10}/>{" "}
                              {project.panelLinks.length} panel
                              {project.panelLinks.length !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="pm-project-card__actions">
                            <button className="pm-project-card__view-btn" type="button" onClick={() => void openProjectDetail(project)}>
                              View Details
                            </button>
                            {canModifyProject && (
                              <button className="pm-project-card__icon-btn" type="button" aria-label={`Edit ${project.name}`} title="Edit project" onClick={() => openEditProject(project)}>
                                <Pencil size={13}/>
                              </button>
                            )}
                            {canDeleteProject && (
                              <button className="pm-project-card__icon-btn" type="button" aria-label={`Delete ${project.name}`} title="Delete project" disabled={deletingProjectId === project.id} onClick={() => void deleteProject(project)}>
                                <Trash2 size={13}/>
                              </button>
                            )}
                          </div>
                        </div>
                      </article>))}
                  </div>)}
                <div className="projects-table-footer">
                  Showing {visibleProjects.length} of {projects.length} project
                  {projects.length !== 1 ? "s" : ""}
                </div>
              </section>

              {/* Project Admins section */}
              <section className="projects-card">
                <div className="projects-section-heading">
                  <div>
                    <h2>Project Admins</h2>
                    <p>Manage account details and project assignments.</p>
                  </div>
                  <button className="projects-button projects-button--secondary" type="button" onClick={openAddAdmin}>
                    <UserRoundPlus size={15}/> Add Project Admin
                  </button>
                </div>
                <div className="projects-table-scroll">
                  <table className="projects-table projects-admins-table">
                    <thead>
                      <tr>
                        <th>Admin Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Projects</th>
                        <th>Status</th>
                        <th>
                          <span className="projects-visually-hidden">
                            Actions
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map((admin) => (<tr key={admin.id}>
                          <td>
                            <span className="projects-admin-person">
                              <span className="projects-avatar">
                                {initials(admin.name)}
                              </span>
                              <strong>{admin.name}</strong>
                            </span>
                          </td>
                          <td>{admin.email}</td>
                          <td>{admin.phone || "—"}</td>
                          <td>
                            {adminProjectIds(admin)
                    .map((id) => projectName(id))
                    .filter(Boolean)
                    .join(", ") || (<span className="projects-unassigned">
                                Unassigned
                              </span>)}
                          </td>
                          <td>
                            <span className={`projects-status projects-status--${admin.status.toLowerCase()}`}>
                              {admin.status}
                            </span>
                          </td>
                          <td>
                            <div className="projects-row-actions">
                              <button type="button" aria-label={`View ${admin.name}`} title="View details" onClick={() => setViewAdmin(admin)}>
                                <Users size={14}/>
                              </button>
                              {canModifyProject && (
                                <button type="button" aria-label={`Edit ${admin.name}`} title="Edit" onClick={() => openEditAdmin(admin)}>
                                  <Pencil size={14}/>
                                </button>
                              )}
                              {canModifyProject && (
                                <button type="button" aria-label={`${admin.status === "Active" ? "Deactivate" : "Activate"} ${admin.name}`} title={admin.status === "Active"
                      ? "Deactivate"
                      : "Activate"} onClick={() => toggleAdminStatus(admin)}>
                                  <UserRound size={14}/>
                                </button>
                              )}
                              {canDeleteProject && (
                                <button type="button" aria-label={`Delete ${admin.name}`} title="Delete" onClick={() => deleteAdmin(admin)}>
                                  <Trash2 size={14}/>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>))}
                      {admins.length === 0 && (<tr>
                          <td className="projects-empty-state" colSpan={6}>
                            No Project Admins yet.
                          </td>
                        </tr>)}
                    </tbody>
                  </table>
                </div>
                <div className="projects-table-footer">
                  Showing {admins.length} Project Admin
                  {admins.length !== 1 ? "s" : ""}
                </div>
              </section>
            </>)}
        </main>

      {/* ════ Project create / edit modal ════ */}
      <Modal isOpen={projectModalOpen} onClose={() => setProjectModalOpen(false)} kicker="PROJECT MANAGEMENT" title={editingProjectId ? "Edit Project" : "Add Project"} size="lg" className="pm-form-modal">
        <form onSubmit={saveProject} noValidate>
              {/* Basic Info */}
              <div className="pm-form-section">
                <p className="pm-form-section-title">Basic Information</p>
                <div className="projects-form-grid">
                  <label className="projects-field projects-field--wide">
                    <span>
                      Project Name <b>*</b>
                    </span>
                    <input autoFocus value={projectForm.name} onChange={(e) => setProjectForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Customer Portal" required/>
                  </label>
                  <label className="projects-field projects-field--wide">
                    <span>Description</span>
                    <textarea rows={3} value={projectForm.description} onChange={(e) => setProjectForm((f) => ({
            ...f,
            description: e.target.value,
        }))} placeholder="Briefly describe the project…"/>
                  </label>
                </div>
              </div>

              {/* Panels */}
              <div className="pm-form-section">
                <div className="pm-form-section-heading">
                  <p className="pm-form-section-title">
                    Panels ({projectForm.panelLinks.length})
                  </p>
                  <button type="button" className="pm-add-row-btn" onClick={addPanelLink}>
                    <Plus size={12}/> Add Panel
                  </button>
                </div>
                {projectForm.panelLinks.length === 0 ? (<p className="pm-empty-hint">
                    Define each panel (sub-app) with a name and its URL for
                    super admin access.
                  </p>) : (<div className="pm-dynamic-list">
                    {projectForm.panelLinks.map((pl, i) => (<div key={i} className="pm-dynamic-row pm-dynamic-row--wide">
                        <input value={pl.name} onChange={(e) => updatePanelLink(i, "name", e.target.value)} placeholder="Panel name, e.g. Admin Panel"/>
                        <input value={pl.url} onChange={(e) => updatePanelLink(i, "url", e.target.value)} placeholder="https://app.example.com"/>
                        <button type="button" className="pm-remove-btn" aria-label="Remove panel" onClick={() => removePanelLink(i)}>
                          <X size={13}/>
                        </button>
                      </div>))}
                  </div>)}
              </div>

              {projectError && (<p className="projects-form-error" role="alert">
                  {projectError}
                </p>)}
              <ModalActions onCancel={() => setProjectModalOpen(false)} submitLabel={isSavingProject
            ? "Saving…"
            : editingProjectId
                ? "Save Changes"
                : "Create Project"} submitDisabled={isSavingProject}/>
            </form>
      </Modal>

      {/* ════ Admin modal ════ */}
      <Modal isOpen={adminModalOpen} onClose={() => setAdminModalOpen(false)} kicker="PROJECT MANAGEMENT" title={editingAdminId ? "Edit Project Admin" : "Add Project Admin"} size="md">
        <p className="projects-form-demo-note">
          Demo only — no login credentials are created.
        </p>
        <form onSubmit={saveAdmin} noValidate>
              <div className="projects-form-grid">
                <label className="projects-field projects-field--wide">
                  <span>
                    Full Name <b>*</b>
                  </span>
                  <input autoFocus value={adminForm.name} onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))} placeholder="Enter full name"/>
                </label>
                <label className="projects-field">
                  <span>
                    Email <b>*</b>
                  </span>
                  <input type="email" value={adminForm.email} onChange={(e) => setAdminForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@example.com"/>
                </label>
                <label className="projects-field">
                  <span>Phone</span>
                  <input type="tel" value={adminForm.phone} onChange={(e) => setAdminForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 98765 43210"/>
                </label>
                <label className="projects-field">
                  <span>Username</span>
                  <input value={adminForm.username} onChange={(e) => setAdminForm((f) => ({ ...f, username: e.target.value }))} placeholder="Optional"/>
                </label>
                <label className="projects-field">
                  <span>Status</span>
                  <select value={adminForm.status} onChange={(e) => setAdminForm((f) => ({
            ...f,
            status: e.target.value,
        }))}>
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </label>
                <fieldset className="projects-project-select projects-field--wide">
                  <legend>Projects</legend>
                  {projects.length === 0 ? (<p className="projects-unassigned">No projects yet.</p>) : (projects.map((p) => (<label key={p.id}>
                        <input type="checkbox" checked={adminForm.projectIds.includes(p.id)} onChange={() => toggleProjectSelection(p.id)}/>
                        <span>{p.name}</span>
                      </label>)))}
                </fieldset>
              </div>
              {adminError && (<p className="projects-form-error" role="alert">
                  {adminError}
                </p>)}
              <ModalActions onCancel={() => setAdminModalOpen(false)} submitLabel={editingAdminId ? "Save Changes" : "Add Project Admin"}/>
            </form>
      </Modal>

      {/* ════ Admin detail modal ════ */}
      <Modal isOpen={Boolean(viewAdmin)} onClose={() => setViewAdmin(null)} kicker="PROJECT MANAGEMENT" title={viewAdmin?.name ?? "Admin Details"} size="md" className="projects-details-modal">
        {viewAdmin && (<>
            <p className="projects-form-demo-note">
              Demo record — no credentials stored.
            </p>
            <DataDetailView columns={2} items={[
                {
                    label: "Email",
                    value: viewAdmin.email,
                    icon: <Mail size={14}/>,
                    copyable: true,
                },
                {
                    label: "Phone",
                    value: viewAdmin.phone || "Not provided",
                    icon: <Phone size={14}/>,
                },
                {
                    label: "Username",
                    value: viewAdmin.username || "Not set",
                },
                {
                    label: "Account Status",
                    value: <StatusBadge status={viewAdmin.status} size="sm"/>,
                },
                {
                    label: "Assigned Projects",
                    value: adminProjectIds(viewAdmin)
                        .map((id) => projectName(id))
                        .filter(Boolean)
                        .join(", ") || "Unassigned",
                    fullWidth: true,
                },
            ]}/>
            <ModalActions onCancel={() => setViewAdmin(null)} cancelLabel="Close" hideSubmit/>
          </>)}
      </Modal>

      {/* ════ Fullscreen logo image preview lightbox ════ */}
      <ImagePreview isOpen={Boolean(previewImage)} src={previewImage?.src || ""} alt={previewImage?.alt} title={previewImage?.alt} onClose={() => setPreviewImage(null)}/>
      </div>
    </ResponsiveLayout>);
}
export default ProjectManagementPage;
