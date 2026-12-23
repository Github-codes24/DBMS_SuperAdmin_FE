import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BriefcaseBusiness,
  CheckCircle2,
  Download,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import ResponsiveLayout from "../../components/layout/ResponsiveLayout";
import { StatisticsCard, StatusBadge } from "../../components/data-display";
import { AlertMessage } from "../../components/notifications";
import { EmptyState, TableSkeletonRows } from "../../components/feedback";
import { PrimaryButton, IconButton } from "../../components/ui/buttons";
import { getProjectStats, listProjects } from "../projects/projectService";
import { listUsers } from "../users/services/userService";
import { listPlatformRoles } from "../roles/platformRolesService";
import "../reports/reports.css";

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function DashboardPage() {
  const [projectStats, setProjectStats] = useState(null);
  const [recentProjects, setRecentProjects] = useState([]);
  const [recentUsers, setRecentUsers] = useState([]);
  const [totalUsers, setTotalUsers] = useState(null);
  const [totalRoles, setTotalRoles] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (signal) => {
    setIsLoading(true);
    setError("");
    try {
      const [statsRes, projectsRes, usersRes, rolesRes] = await Promise.allSettled([
        getProjectStats(signal),
        listProjects(undefined, signal),
        listUsers({ page: 1, pageSize: 5 }, signal),
        listPlatformRoles({ page: 1, limit: 1 }, signal),
      ]);

      if (signal?.aborted) return;

      if (statsRes.status === "fulfilled") {
        setProjectStats(statsRes.value);
      }
      if (projectsRes.status === "fulfilled") {
        const list = Array.isArray(projectsRes.value) ? projectsRes.value : [];
        setRecentProjects(list.slice(0, 5));
      }
      if (usersRes.status === "fulfilled") {
        setRecentUsers(usersRes.value?.users || []);
        setTotalUsers(usersRes.value?.total ?? 0);
      }
      if (rolesRes.status === "fulfilled") {
        setTotalRoles(rolesRes.value?.pagination?.total ?? 0);
      }

      const allFailed = [statsRes, projectsRes, usersRes, rolesRes].every(
        (r) => r.status === "rejected"
      );
      if (allFailed) {
        setError("Unable to load live dashboard metrics from the server.");
      }
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      setError(err?.message || "Unable to load dashboard data.");
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadDashboard(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadDashboard]);

  function exportDashboardCsv() {
    const csvRows = [
      ["Section", "Name", "Status / Role", "Details", "Date"],
      ...recentProjects.map((p) => [
        "Project",
        p.name,
        p.status,
        `${p.panelLinks?.length || 0} panels`,
        p.startDate || p.createdAt || "",
      ]),
      ...recentUsers.map((u) => [
        "User",
        u.fullName,
        u.role,
        u.email,
        u.createdAt || "",
      ]),
    ];
    const csv = `\uFEFF${csvRows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const blobUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `dbms-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }

  const headerActions = (
    <div className="reports-header-actions">
      <IconButton
        icon={<RefreshCw size={15} />}
        ariaLabel="Refresh dashboard"
        variant="secondary"
        onClick={() => void loadDashboard()}
      />
      <PrimaryButton
        disabled={isLoading || (recentProjects.length === 0 && recentUsers.length === 0)}
        onClick={exportDashboardCsv}
        icon={<Download size={15} />}
      >
        Export Summary
      </PrimaryButton>
    </div>
  );

  const cards = [
    {
      label: "Total Projects",
      value: isLoading ? "..." : (projectStats?.totalProjects ?? recentProjects.length),
      icon: BriefcaseBusiness,
      tone: "orange",
      subtitle: "Live from database",
    },
    {
      label: "Active Projects",
      value: isLoading ? "..." : (projectStats?.activeProjects ?? 0),
      icon: CheckCircle2,
      tone: "green",
      subtitle: "Currently operational",
    },
    {
      label: "Total Users",
      value: isLoading ? "..." : (totalUsers ?? 0),
      icon: Users,
      tone: "blue",
      subtitle: "Platform & project accounts",
    },
    {
      label: "Platform Roles",
      value: isLoading ? "..." : (totalRoles ?? 0),
      icon: ShieldCheck,
      tone: "purple",
      subtitle: "Configured RBAC roles",
    },
  ];

  return (
    <ResponsiveLayout
      title="Dashboard"
      description="Live platform overview of projects, users, and role-based access."
      icon={<LayoutDashboard size={24} />}
      headerActions={headerActions}
    >
      {error && (
        <AlertMessage variant="error" message={error} onClose={() => setError("")} />
      )}

      <section className="reports-kpi-grid" aria-label="Live summary statistics">
        {cards.map(({ label, value, icon: Icon, tone, subtitle }) => (
          <StatisticsCard
            key={label}
            title={label}
            value={value}
            icon={<Icon size={18} />}
            tone={tone}
            subtitle={subtitle}
          />
        ))}
      </section>

      <section className="reports-chart-grid" aria-label="Recent projects and users">
        {/* Recent Projects */}
        <article className="reports-card">
          <div className="reports-card-heading">
            <div>
              <h2>Recent Projects</h2>
              <p>Latest tenant projects registered in the platform.</p>
            </div>
            <Link to="/project-management" className="reports-chart-range" style={{ textDecoration: "none" }}>
              View all
            </Link>
          </div>
          <div className="reports-table-scroll">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Panels</th>
                  <th>Status</th>
                  <th>Start Date</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <TableSkeletonRows rows={3} columns={4} />
                ) : recentProjects.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: "1.25rem", border: "none" }}>
                      <EmptyState
                        title="No projects yet"
                        description="Create your first project in Project Management."
                        size="sm"
                      />
                    </td>
                  </tr>
                ) : (
                  recentProjects.map((project) => (
                    <tr key={project.id}>
                      <td style={{ fontWeight: 600 }}>{project.name}</td>
                      <td>{project.panelLinks?.length || 0}</td>
                      <td>
                        <StatusBadge
                          status={String(project.status || "active").toLowerCase()}
                          label={project.status || "Active"}
                        />
                      </td>
                      <td>{formatDate(project.startDate || project.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>

        {/* Recent Users */}
        <article className="reports-card">
          <div className="reports-card-heading">
            <div>
              <h2>Recent Users</h2>
              <p>Latest user accounts created across the platform.</p>
            </div>
            <Link to="/users" className="reports-chart-range" style={{ textDecoration: "none" }}>
              View all
            </Link>
          </div>
          <div className="reports-table-scroll">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <TableSkeletonRows rows={3} columns={4} />
                ) : recentUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: "1.25rem", border: "none" }}>
                      <EmptyState
                        title="No users found"
                        description="Create users in User Management."
                        size="sm"
                      />
                    </td>
                  </tr>
                ) : (
                  recentUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <Link
                          to={`/users/${encodeURIComponent(user.id)}`}
                          style={{ color: "#f96321", fontWeight: 600, textDecoration: "none" }}
                        >
                          {user.fullName}
                        </Link>
                      </td>
                      <td>{user.role}</td>
                      <td>
                        <StatusBadge
                          status={user.status === "active" ? "active" : "inactive"}
                          label={user.status === "active" ? "Active" : "Inactive"}
                        />
                      </td>
                      <td>{formatDate(user.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </ResponsiveLayout>
  );
}

export default DashboardPage;
