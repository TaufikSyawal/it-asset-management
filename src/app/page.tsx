"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import DbStatusBanner from "@/components/DbStatusBanner";
import AuthModal from "@/components/AuthModal";

// Views
import ManagementOverview from "@/components/views/ManagementOverview";
import ITOperationsOverview from "@/components/views/ITOperationsOverview";
import FinancialOverview from "@/components/views/FinancialOverview";
import AuditOverview from "@/components/views/AuditOverview";
import AssetInventoryView from "@/components/views/AssetInventoryView";
import EmployeesView from "@/components/views/EmployeesView";
import AssignmentsView from "@/components/views/AssignmentsView";
import MaintenanceView from "@/components/views/MaintenanceView";
import StockOpnameView from "@/components/views/StockOpnameView";
import ReportsView from "@/components/views/ReportsView";
import AuditHistoryView from "@/components/views/AuditHistoryView";
import CompanyManagementView from "@/components/views/CompanyManagementView";
import UserManagement from "@/components/UserManagement";
import SettingsView from "@/components/views/SettingsView";
import EmployeeDashboardView from "@/components/views/EmployeeDashboardView";
import ProfileView from "@/components/views/ProfileView";
import AccessDeniedView from "@/components/views/AccessDeniedView";

// Modals & Drawers
import AssetModal from "@/components/AssetModal";
import AssetAssignModal from "@/components/AssetAssignModal";
import AssetDetailDrawer from "@/components/AssetDetailDrawer";
import ExcelImportModal from "@/components/ExcelImportModal";
import QRLabelModal from "@/components/QRLabelModal";

// Types, Permissions & Services
import { AssetDTO, CompanyDTO, EmployeeDTO, UserRole, AssignmentAction, UserSession } from "@/types";
import {
  NavView,
  isViewAllowed,
  getDefaultLandingView,
  ROLE_METADATA,
  ROLE_PERMISSIONS,
} from "@/lib/permissions";
import { getCompanies } from "@/services/companyService";
import { getEmployees } from "@/services/employeeService";
import { getAssets, getAssetById, archiveAsset, createEmptyStats } from "@/services/assetService";
import { getUserProfile, signOut, onAuthStateChange } from "@/services/authService";
import { registerAutoSyncListener, getOfflineScans, syncOfflineScans } from "@/services/offlineSyncService";
import { getUsers } from "@/services/userManagementService";
import { isSupabaseConfigured, getAuthLinkType } from "@/lib/supabase";

export default function AppShell() {
  // Authentication & RBAC
  const [authenticatedUser, setAuthenticatedUser] = useState<UserSession | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>("SUPER_ADMIN");

  // Navigation & Layout
  const [activeView, setActiveView] = useState<NavView>("management");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);

  // Metadata & Tenant
  const [companies, setCompanies] = useState<CompanyDTO[]>([]);
  const [employees, setEmployees] = useState<EmployeeDTO[]>([]);
  const [employeesError, setEmployeesError] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("ALL");

  // Assets & Stats
  const [assets, setAssets] = useState<AssetDTO[]>([]);
  const [totalAssets, setTotalAssets] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<any>(createEmptyStats());
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Filters for Asset Inventory
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [duplicateOnly, setDuplicateOnly] = useState(false);
  const [needsAttentionFilter, setNeedsAttentionFilter] = useState(false);

  // Debounce search input to prevent rapid request loops
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset page to 1 when filters or debounced search change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, selectedCompanyId, statusFilter, categoryFilter, duplicateOnly, needsAttentionFilter]);

  // Offline Audit Queue
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);

  // Modals
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [assetToEdit, setAssetToEdit] = useState<AssetDTO | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assetToAssign, setAssetToAssign] = useState<AssetDTO | null>(null);
  const [assignInitialAction, setAssignInitialAction] = useState<AssignmentAction>("ASSIGN");
  const [assignInitialEmployeeId, setAssignInitialEmployeeId] = useState<string | undefined>(undefined);
  const [assignableAssets, setAssignableAssets] = useState<AssetDTO[]>([]);

  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<AssetDTO | null>(null);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [assetsToPrint, setAssetsToPrint] = useState<AssetDTO[]>([]);

  // 1. Fetch metadata (companies, employees)
  const fetchMetadata = useCallback(async () => {
    const [compRes, empRes] = await Promise.allSettled([
      getCompanies(),
      getEmployees(),
    ]);

    if (compRes.status === "fulfilled") {
      setCompanies(compRes.value || []);
    } else {
      console.error("Error fetching companies:", compRes.reason);
    }

    if (empRes.status === "fulfilled") {
      setEmployees(empRes.value || []);
      setEmployeesError(null);
    } else {
      console.error("Error fetching employees:", empRes.reason);
      setEmployeesError(
        empRes.reason?.message || "Couldn't load personnel directory. Check your connection and try again."
      );
    }
  }, []);

  // Fetch pending approval registrations for Super Admin badge
  const fetchPendingCount = useCallback(async () => {
    if (currentRole === "SUPER_ADMIN" && isSupabaseConfigured()) {
      try {
        const userList = await getUsers();
        const pending = userList.filter((u) => u.approvalStatus === "PENDING").length;
        setPendingApprovalCount(pending);
      } catch (err) {
        // Non-blocking
      }
    }
  }, [currentRole]);

  // 2. Fetch assets & statistics with in-flight request tracking
  const activeRequestIdRef = useRef(0);

  const fetchAssets = useCallback(async () => {
    const reqId = ++activeRequestIdRef.current;
    setLoading(true);
    setFetchError(null);
    try {
      const result = await getAssets({
        search: debouncedSearch,
        companyId: selectedCompanyId,
        status: statusFilter,
        category: categoryFilter,
        isDuplicateTag: duplicateOnly,
        needsAttention: needsAttentionFilter,
        page: currentPage,
        limit: 15,
      });

      // Discard stale in-flight responses
      if (reqId === activeRequestIdRef.current) {
        if (currentPage > Math.max(1, result.totalPages || 1)) {
          setCurrentPage(Math.max(1, result.totalPages || 1));
          return;
        }
        setAssets(result.assets || []);
        setTotalAssets(result.total || 0);
        setTotalPages(result.totalPages || 1);
        if (result.stats) {
          setStats(result.stats);
        }
        setFetchError(null);
      }
    } catch (err: any) {
      if (reqId === activeRequestIdRef.current) {
        console.error("Error fetching assets:", err);
        setFetchError("Couldn't load inventory records. Check your connection and try again.");
      }
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, selectedCompanyId, statusFilter, categoryFilter, duplicateOnly, needsAttentionFilter, currentPage]);

  // 3. SINGLE permanent Auth subscription mounted once on app load
  useEffect(() => {
    let mounted = true;

    if (isSupabaseConfigured()) {
      // Invite / recovery link: the user must set a password first. Keep them out of the
      // app and show the Set Password form (AuthModal) until that is done.
      if (getAuthLinkType()) {
        setAuthenticatedUser(null);
        setIsAuthModalOpen(true);
      } else {
        getUserProfile()
          .then((user) => {
            if (!mounted) return;
            if (user) {
              setAuthenticatedUser(user);
              setCurrentRole(user.role);
              setIsAuthModalOpen(false);
              // Route to user's authorized role workspace landing page
              const defaultLanding = getDefaultLandingView(user.role);
              setActiveView(defaultLanding);
            } else {
              setIsAuthModalOpen(true);
            }
          })
          .catch((err) => {
            console.warn("Initial auth check warning:", err);
          });
      }

      const authSub = onAuthStateChange((user, event) => {
        if (!mounted) return;
        if (getAuthLinkType() && event !== "SIGNED_OUT") {
          // Session comes from an invite / recovery link: wait for the new password
          setIsAuthModalOpen(true);
          return;
        }
        if (event === "SIGNED_OUT" || !user) {
          setAuthenticatedUser(null);
          setIsAuthModalOpen(true);
        } else {
          setAuthenticatedUser(user);
          setCurrentRole(user.role);
          setIsAuthModalOpen(false);
          const defaultLanding = getDefaultLandingView(user.role);
          setActiveView((prev) => (isViewAllowed(user.role, prev) ? prev : defaultLanding));
        }
      });

      // Window focus and visibility listener to detect real-time role changes and deactivations
      const handleWindowFocus = () => {
        if (document.visibilityState === "visible" && mounted && !getAuthLinkType()) {
          getUserProfile(undefined, true)
            .then((refreshedUser) => {
              if (!mounted) return;
              if (refreshedUser) {
                setAuthenticatedUser(refreshedUser);
                setCurrentRole(refreshedUser.role);
              }
            })
            .catch(() => {});
        }
      };

      window.addEventListener("focus", handleWindowFocus);
      document.addEventListener("visibilitychange", handleWindowFocus);

      return () => {
        mounted = false;
        authSub.unsubscribe();
        window.removeEventListener("focus", handleWindowFocus);
        document.removeEventListener("visibilitychange", handleWindowFocus);
      };
    } else {
      // Local dev role fetch
      fetch("/api/auth/role")
        .then((res) => res.json())
        .then((data) => {
          if (!mounted) return;
          if (data.user?.role) {
            setCurrentRole(data.user.role);
            setActiveView(getDefaultLandingView(data.user.role));
          }
        })
        .catch(() => {});
    }
  }, []);

  // 4. Initial metadata fetch on mount
  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  // Fetch pending registration count on role change
  useEffect(() => {
    fetchPendingCount();
  }, [fetchPendingCount]);

  // 5. Data fetch effect - strictly triggered by filter/page/role changes
  useEffect(() => {
    fetchAssets();
  }, [fetchAssets, currentRole]);

  // 6. Offline sync listener
  useEffect(() => {
    const updateOfflineCount = async () => {
      const queued = await getOfflineScans();
      setOfflineQueueCount(queued.length);
    };

    updateOfflineCount();
    const unregister = registerAutoSyncListener(async (res) => {
      if (res.synced > 0) {
        updateOfflineCount();
        fetchAssets();
      }
    });

    return () => unregister();
  }, [fetchAssets]);

  // Handlers
  const handleRoleChange = (newRole: UserRole) => {
    setCurrentRole(newRole);
    setCurrentPage(1);
    setActiveView(getDefaultLandingView(newRole));
  };

  const handleCompanyChange = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setCurrentPage(1);
  };

  const handleSignOut = async () => {
    await signOut();
    setAuthenticatedUser(null);
    if (isSupabaseConfigured()) {
      setIsAuthModalOpen(true);
    }
  };

  const handleAddAsset = () => {
    setAssetToEdit(null);
    setIsAssetModalOpen(true);
  };

  const handleEditAsset = (asset: AssetDTO) => {
    setAssetToEdit(asset);
    setIsAssetModalOpen(true);
  };

  const handleAssignAsset = async (
    actionOrAsset?: AssignmentAction | AssetDTO,
    maybeAsset?: AssetDTO,
    maybeEmployeeId?: string
  ) => {
    let action: AssignmentAction = "ASSIGN";
    let targetAsset: AssetDTO | null = null;
    if (typeof actionOrAsset === "string") {
      action = actionOrAsset;
      targetAsset = maybeAsset || null;
    } else if (actionOrAsset) {
      targetAsset = actionOrAsset;
      if (targetAsset.assignedEmployeeId) {
        action = "TRANSFER";
      }
    }
    setAssignInitialAction(action);
    setAssetToAssign(targetAsset);
    setAssignInitialEmployeeId(maybeEmployeeId);
    if (!targetAsset) {
      try {
        const firstPage = await getAssets({ companyId: selectedCompanyId, page: 1, limit: 100 });
        const inventory = [...firstPage.assets];
        for (let page = 2; page <= firstPage.totalPages; page += 1) {
          const result = await getAssets({ companyId: selectedCompanyId, page, limit: 100 });
          inventory.push(...result.assets);
        }
        setAssignableAssets(inventory.filter((a) => !a.isArchived && a.status !== "DISPOSED"));
      } catch (err) {
        console.error("Failed to load assignable assets:", err);
        setAssignableAssets(assets);
      }
    }
    setIsAssignModalOpen(true);
  };

  const handleAssignToEmployee = async (employeeId: string) => {
    const targetEmployee = employees.find((employee) => employee.id === employeeId);
    setAssignInitialAction("ASSIGN");
    setAssetToAssign(null);
    setAssignInitialEmployeeId(employeeId);
    try {
      const firstPage = await getAssets({ status: "AVAILABLE", companyId: targetEmployee?.companyId, page: 1, limit: 100 });
      const inventory = [...firstPage.assets];
      for (let page = 2; page <= firstPage.totalPages; page += 1) {
        const result = await getAssets({ status: "AVAILABLE", companyId: targetEmployee?.companyId, page, limit: 100 });
        inventory.push(...result.assets);
      }
      setAssignableAssets(inventory.filter((a) => !a.assignedEmployeeId && a.status === "AVAILABLE"));
    } catch (err) {
      console.error("Error fetching available devices for assignment:", err);
      setAssignableAssets([]);
    }
    setIsAssignModalOpen(true);
  };

  const handleViewDetails = (asset: AssetDTO) => {
    setSelectedAsset(asset);
    setIsDetailDrawerOpen(true);
  };

  const handleViewAssetById = async (assetId: string) => {
    const found = assets.find((a) => a.id === assetId);
    if (found) {
      handleViewDetails(found);
      return;
    }
    const asset = await getAssetById(assetId);
    if (asset) {
      handleViewDetails(asset);
    }
  };

  const handleArchiveAsset = async (asset: AssetDTO) => {
    const confirmMsg = `Are you sure you want to archive asset ${asset.assetTag} (${asset.assetName})?\n\nThis will soft-archive the record and preserve its entire audit history.`;
    if (!window.confirm(confirmMsg)) return;

    setArchiveError(null);
    const res = await archiveAsset(asset.id);
    if (res.success) {
      fetchAssets();
      fetchMetadata();
    } else {
      console.error("Failed to archive asset:", res.error);
      setArchiveError("Couldn't archive this asset. Please try again. If the problem continues, contact support.");
    }
  };

  const activeCompanyName =
    selectedCompanyId === "ALL"
      ? companies.length > 0
        ? `All Entities (${companies.map((c) => c.code).join(" • ")})`
        : "All Entities"
      : companies.find((c) => c.id === selectedCompanyId)?.name || "Selected Entity";

  // Navigation shortcuts from Overview pages
  const handleNavigateToInventory = (filter?: {
    status?: string;
    duplicateOnly?: boolean;
    needsAttention?: boolean;
    category?: string;
  }) => {
    setStatusFilter(filter?.status || "ALL");
    setDuplicateOnly(filter?.duplicateOnly ?? false);
    setNeedsAttentionFilter(filter?.needsAttention ?? false);
    setCategoryFilter(filter?.category || "ALL");
    setSearch("");
    setDebouncedSearch("");
    setCurrentPage(1);
    setActiveView("inventory");
  };

  const handleNavigateToMaintenance = () => {
    setActiveView("maintenance");
  };

  const handlePrintSingleLabel = (asset: AssetDTO) => {
    setAssetsToPrint([asset]);
    setIsLabelModalOpen(true);
  };

  const handlePrintBatchLabels = (batch: AssetDTO[]) => {
    setAssetsToPrint(batch && batch.length > 0 ? batch : assets);
    setIsLabelModalOpen(true);
  };

  const handleNavigateToStockOpname = () => {
    setActiveView("stock_opname");
  };

  // Safe view change handler verifying authorization
  const handleViewChange = (view: NavView) => {
    setActiveView(view);
  };

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50 text-slate-900 font-sans antialiased">
      {/* Desktop Sidebar */}
      <div className="hidden lg:flex h-full shrink-0">
        <Sidebar
          currentRole={currentRole}
          activeView={activeView}
          onViewChange={handleViewChange}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          attentionCount={stats?.requiringAttention || 0}
          maintenanceCount={stats?.maintenance || 0}
          pendingApprovalCount={pendingApprovalCount}
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 w-72 bg-slate-900 flex flex-col">
            <Sidebar
              currentRole={currentRole}
              activeView={activeView}
              onViewChange={(v) => {
                handleViewChange(v);
                setMobileSidebarOpen(false);
              }}
              collapsed={false}
              onToggleCollapse={() => setMobileSidebarOpen(false)}
              attentionCount={stats?.requiringAttention || 0}
              maintenanceCount={stats?.maintenance || 0}
              pendingApprovalCount={pendingApprovalCount}
            />
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto h-full">
        {/* Database Sync Banner */}
        <DbStatusBanner onRefresh={() => { fetchMetadata(); fetchAssets(); }} />

        {/* Offline Scans Synchronizing Badge */}
        {offlineQueueCount > 0 && (
          <div className="bg-sky-50 border-b border-sky-200 px-4 py-1.5 text-xs text-sky-800 flex items-center justify-between">
            <span>Offline Audit Mode: <strong>{offlineQueueCount}</strong> scan(s) queued locally.</span>
            <button
              onClick={async () => {
                const res = await syncOfflineScans();
                if (res.synced > 0) {
                  const queued = await getOfflineScans();
                  setOfflineQueueCount(queued.length);
                  fetchAssets();
                }
              }}
              className="px-2 py-0.5 bg-sky-600 hover:bg-sky-700 text-white rounded text-[11px] font-semibold"
            >
              Sync Now
            </button>
          </div>
        )}

        {/* Top Navigation */}
        <TopNav
          activeView={activeView}
          companies={companies}
          selectedCompanyId={selectedCompanyId}
          onCompanyChange={handleCompanyChange}
          currentRole={currentRole}
          onRoleChange={handleRoleChange}
          onAddAsset={handleAddAsset}
          onOpenImport={() => setIsImportModalOpen(true)}
          onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          authenticatedUser={authenticatedUser}
          onSignOut={handleSignOut}
          onNavigateToProfile={() => handleViewChange("profile")}
        />

        {archiveError && (
          <div role="alert" className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 sm:mx-6 lg:mx-8">
            <span>{archiveError}</span>
            <button
              type="button"
              onClick={() => setArchiveError(null)}
              className="shrink-0 font-semibold text-rose-700 hover:text-rose-900"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Page Content View Router with Strict Authorization Verification */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {!isViewAllowed(currentRole, activeView) ? (
            <AccessDeniedView
              requestedModule={activeView}
              currentRole={currentRole}
              onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
            />
          ) : (
            <>
              {activeView === "management" && (
                <ManagementOverview
                  stats={stats}
                  loading={loading}
                  currentRole={currentRole}
                  selectedCompanyName={activeCompanyName}
                  onNavigateToInventory={handleNavigateToInventory}
                  onNavigateToMaintenance={handleNavigateToMaintenance}
                />
              )}

              {activeView === "operations" && (
                <ITOperationsOverview
                  stats={stats}
                  loading={loading}
                  currentRole={currentRole}
                  selectedCompanyName={activeCompanyName}
                  onAddAsset={handleAddAsset}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  onAssignAsset={handleAssignAsset}
                  onNavigateToInventory={handleNavigateToInventory}
                  onNavigateToMaintenance={handleNavigateToMaintenance}
                  onNavigateToStockOpname={handleNavigateToStockOpname}
                  onViewAssetDetails={handleViewAssetById}
                />
              )}

              {activeView === "financials" && (
                <FinancialOverview
                  assets={assets}
                  stats={stats}
                  currentRole={currentRole}
                  companies={companies}
                  selectedCompanyName={activeCompanyName}
                  onNavigateToInventory={() => handleNavigateToInventory()}
                />
              )}

              {activeView === "audit" && (
                <AuditOverview
                  assets={assets}
                  stats={stats}
                  currentRole={currentRole}
                  companies={companies}
                  onNavigateToStockOpname={handleNavigateToStockOpname}
                  onNavigateToAuditHistory={() => setActiveView("audit_history")}
                />
              )}

              {activeView === "inventory" && (
                <AssetInventoryView
                  assets={assets}
                  totalAssets={totalAssets}
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                  search={search}
                  onSearchChange={(s) => {
                    setSearch(s);
                    setCurrentPage(1);
                  }}
                  statusFilter={statusFilter}
                  onStatusFilterChange={(st) => {
                    setStatusFilter(st);
                    setNeedsAttentionFilter(false);
                    setCurrentPage(1);
                  }}
                  categoryFilter={categoryFilter}
                  onCategoryFilterChange={(cat) => {
                    setCategoryFilter(cat);
                    setCurrentPage(1);
                  }}
                  duplicateOnly={duplicateOnly}
                  onDuplicateOnlyChange={(dup) => {
                    setDuplicateOnly(dup);
                    setCurrentPage(1);
                  }}
                  needsAttention={needsAttentionFilter}
                  onNeedsAttentionChange={(att) => {
                    setNeedsAttentionFilter(att);
                    if (att) setStatusFilter("ALL");
                    setCurrentPage(1);
                  }}
                  currentRole={currentRole}
                  companies={companies}
                  onViewDetails={handleViewDetails}
                  onEditAsset={handleEditAsset}
                  onAssignAsset={handleAssignAsset}
                  onArchiveAsset={handleArchiveAsset}
                  onPrintLabel={handlePrintSingleLabel}
                  onPrintBatchLabels={handlePrintBatchLabels}
                  loading={loading}
                  error={fetchError}
                  onRetry={fetchAssets}
                />
              )}

              {activeView === "employees" && (
                <EmployeesView
                  employees={employees}
                  companies={companies}
                  currentRole={currentRole}
                  onViewAssetDetails={handleViewAssetById}
                  onAssignToEmployee={handleAssignToEmployee}
                  onRefreshMetadata={() => {
                    fetchMetadata();
                    fetchAssets();
                  }}
                  error={employeesError}
                  onRetry={fetchMetadata}
                />
              )}

              {activeView === "assignments" && (
                <AssignmentsView
                  stats={stats}
                  companies={companies}
                  selectedCompanyId={selectedCompanyId}
                  onViewAssetDetails={handleViewAssetById}
                />
              )}

              {activeView === "maintenance" && (
                <MaintenanceView
                  assets={assets}
                  currentRole={currentRole}
                  onViewDetails={handleViewDetails}
                  onAssignAsset={handleAssignAsset}
                  onSendToMaintenance={() => handleAssignAsset("REPLACEMENT")}
                  onRefresh={() => {
                    fetchAssets();
                  }}
                />
              )}

              {activeView === "stock_opname" && (
                <StockOpnameView
                  assets={assets}
                  companies={companies}
                  currentRole={currentRole}
                  currentUserName={authenticatedUser?.name || currentRole.replace("_", " ")}
                  onViewDetails={handleViewDetails}
                  onOpenLabelModal={handlePrintBatchLabels}
                />
              )}

              {activeView === "reports" && (
                <ReportsView
                  stats={stats}
                  assets={assets}
                  currentRole={currentRole}
                  companies={companies}
                  selectedCompanyName={activeCompanyName}
                />
              )}

              {activeView === "audit_history" && (
                <AuditHistoryView
                  currentRole={currentRole}
                  companies={companies}
                />
              )}

              {activeView === "companies" && (
                <CompanyManagementView
                  currentRole={currentRole}
                  onRefreshMetadata={fetchMetadata}
                />
              )}

              {activeView === "users" && (
                <UserManagement
                  companies={companies}
                  employees={employees}
                  currentUser={authenticatedUser}
                  initialTab="ALL"
                  onRefreshMetadata={fetchPendingCount}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
                />
              )}

              {activeView === "approvals" && (
                <UserManagement
                  companies={companies}
                  employees={employees}
                  currentUser={authenticatedUser}
                  initialTab="PENDING"
                  onRefreshMetadata={fetchPendingCount}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
                />
              )}

              {activeView === "settings" && (
                <SettingsView
                  currentRole={currentRole}
                  onRoleChange={handleRoleChange}
                  companies={companies}
                  onRefreshCompanies={fetchMetadata}
                  employees={employees}
                  currentUser={authenticatedUser}
                />
              )}

              {activeView === "my_dashboard" && (
                <EmployeeDashboardView
                  subView="dashboard"
                  currentUser={authenticatedUser}
                  assets={assets}
                  onViewAssetDetails={handleViewDetails}
                  onNavigateToTab={setActiveView}
                />
              )}

              {activeView === "my_assets" && (
                <EmployeeDashboardView
                  subView="assets"
                  currentUser={authenticatedUser}
                  assets={assets}
                  onViewAssetDetails={handleViewDetails}
                  onNavigateToTab={setActiveView}
                />
              )}

              {activeView === "my_asset_history" && (
                <EmployeeDashboardView
                  subView="history"
                  currentUser={authenticatedUser}
                  assets={assets}
                  onViewAssetDetails={handleViewDetails}
                  onNavigateToTab={setActiveView}
                />
              )}

              {activeView === "profile" && (
                <ProfileView
                  currentUser={authenticatedUser}
                  companies={companies}
                  employees={employees}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Modals & Drawers */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onSuccess={(user) => {
          setAuthenticatedUser(user);
          setCurrentRole(user.role);
          setIsAuthModalOpen(false);
          setActiveView(getDefaultLandingView(user.role));
          fetchMetadata();
          fetchAssets();
          fetchPendingCount();
        }}
      />

      <AssetModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
        assetToEdit={assetToEdit}
        companies={companies}
        employees={employees}
        currentRole={currentRole}
        onSuccess={() => {
          fetchAssets();
          fetchMetadata();
        }}
      />

      <AssetAssignModal
        isOpen={isAssignModalOpen}
        onClose={() => {
          setIsAssignModalOpen(false);
          setAssignInitialEmployeeId(undefined);
        }}
        asset={assetToAssign}
        allAssets={assetToAssign ? assets : assignableAssets}
        initialActionType={assignInitialAction}
        initialEmployeeId={assignInitialEmployeeId}
        employees={employees}
        onSuccess={() => {
          fetchAssets();
          fetchMetadata();
        }}
      />

      <AssetDetailDrawer
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        asset={selectedAsset}
        currentRole={currentRole}
        onEdit={() => {
          if (selectedAsset) {
            setIsDetailDrawerOpen(false);
            handleEditAsset(selectedAsset);
          }
        }}
        onAssign={() => {
          if (selectedAsset) {
            setIsDetailDrawerOpen(false);
            handleAssignAsset(selectedAsset);
          }
        }}
        onPrintLabel={handlePrintSingleLabel}
        onAssetUpdated={fetchAssets}
      />

      <ExcelImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          fetchAssets();
          fetchMetadata();
        }}
      />

      <QRLabelModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        assets={assetsToPrint}
      />
    </div>
  );
}
