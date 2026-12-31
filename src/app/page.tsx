"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Sidebar from "@/frontend/components/Sidebar";
import TopNav from "@/frontend/components/TopNav";
import DbStatusBanner from "@/frontend/components/DbStatusBanner";
import AuthModal from "@/frontend/components/AuthModal";

// Views
import ManagementOverview from "@/frontend/components/views/ManagementOverview";
import ITOperationsOverview from "@/frontend/components/views/ITOperationsOverview";
import FinancialOverview from "@/frontend/components/views/FinancialOverview";
import AuditOverview from "@/frontend/components/views/AuditOverview";
import AssetInventoryView from "@/frontend/components/views/AssetInventoryView";
import EmployeesView from "@/frontend/components/views/EmployeesView";
import AssignmentsView from "@/frontend/components/views/AssignmentsView";
import MaintenanceView from "@/frontend/components/views/MaintenanceView";
import StockOpnameView from "@/frontend/components/views/StockOpnameView";
import ReportsView from "@/frontend/components/views/ReportsView";
import AuditHistoryView from "@/frontend/components/views/AuditHistoryView";
import CompanyManagementView from "@/frontend/components/views/CompanyManagementView";
import UserManagement from "@/frontend/components/UserManagement";
import SettingsView from "@/frontend/components/views/SettingsView";
import EmployeeDashboardView from "@/frontend/components/views/EmployeeDashboardView";
import ProfileView from "@/frontend/components/views/ProfileView";
import AccessDeniedView from "@/frontend/components/views/AccessDeniedView";

// Modals & Drawers
import AssetModal from "@/frontend/components/AssetModal";
import AssetAssignModal from "@/frontend/components/AssetAssignModal";
import AssetDetailDrawer from "@/frontend/components/AssetDetailDrawer";
import ExcelImportModal from "@/frontend/components/ExcelImportModal";
import QRLabelModal from "@/frontend/components/QRLabelModal";

// Types, Permissions & Services
import { AssetDTO, CompanyDTO, EmployeeDTO, UserRole, AssignmentAction, UserSession } from "@/shared/types";
import {
  NavView,
  isViewAllowed,
  getDefaultLandingView,
  ROLE_METADATA,
  ROLE_PERMISSIONS,
} from "@/shared/permissions";
import { getCompanies } from "@/frontend/services/companyService";
import { getEmployees } from "@/frontend/services/employeeService";
import { getAssets, getAllAssetsForScope, getAssetById, archiveAsset, createEmptyStats } from "@/frontend/services/assetService";
import { OverviewSkeleton } from "@/frontend/components/ui/Skeleton";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { Trash2 } from "lucide-react";
import { getUserProfile, signOut, onAuthStateChange, isCloudAuthMode, getAuthLinkType } from "@/frontend/services/authService";
import { registerAutoSyncListener, getOfflineScans, syncOfflineScans, OFFLINE_QUEUE_EVENT } from "@/frontend/services/offlineSyncService";
import { getUsers } from "@/frontend/services/userManagementService";

const ACTIVE_VIEW_STORAGE_KEY = "itam_active_view";

function getActiveViewStorageKey(userId?: string | null): string {
  return userId ? `${ACTIVE_VIEW_STORAGE_KEY}:${userId}` : `${ACTIVE_VIEW_STORAGE_KEY}:local`;
}

function clearStoredActiveView(userId?: string | null) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ACTIVE_VIEW_STORAGE_KEY);
    window.localStorage.removeItem(ACTIVE_VIEW_STORAGE_KEY);
    window.sessionStorage.removeItem(getActiveViewStorageKey(userId));
  } catch {
    // Ignore storage access errors
  }
}

function resolveInitialViewForRole(role: UserRole, userId?: string | null): NavView {
  if (typeof window !== "undefined") {
    try {
      const stored = window.sessionStorage.getItem(getActiveViewStorageKey(userId));
      if (stored && isViewAllowed(role, stored as NavView)) {
        return stored as NavView;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return getDefaultLandingView(role);
}

export default function AppShell() {
  // Authentication & RBAC (least-privilege initial state until auth resolves)
  const [authenticatedUser, setAuthenticatedUser] = useState<UserSession | null>(null);
  const authenticatedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    authenticatedUserIdRef.current = authenticatedUser?.id || null;
  }, [authenticatedUser?.id]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<UserRole>("EMPLOYEE");
  const [authResolved, setAuthResolved] = useState(false);

  // Navigation & Layout
  const [activeView, setActiveView] = useState<NavView>("my_dashboard");
  const hasRestoredViewRef = useRef(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);

  useEffect(() => {
    if (!authResolved || isAuthModalOpen) return;
    if (isCloudAuthMode() && !authenticatedUser) return;
    try {
      window.sessionStorage.setItem(
        getActiveViewStorageKey(authenticatedUser?.id || null),
        activeView
      );
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }, [authResolved, isAuthModalOpen, authenticatedUser, activeView]);

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("itam_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage quota/privacy mode errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("itam_sidebar_collapsed") === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        const target = (e.target || document.activeElement) as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        toggleSidebarCollapse();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebarCollapse]);

  // Metadata & Tenant
  const [companies, setCompanies] = useState<CompanyDTO[]>([]);
  const [employees, setEmployees] = useState<EmployeeDTO[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("ALL");

  // Assets & Stats
  const [assets, setAssets] = useState<AssetDTO[]>([]);
  const [scopedAssets, setScopedAssets] = useState<AssetDTO[]>([]);
  const [scopedLoading, setScopedLoading] = useState(true);
  const [hasLoadedScoped, setHasLoadedScoped] = useState(false);
  const [totalAssets, setTotalAssets] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<any>(createEmptyStats());
  const [loading, setLoading] = useState(true);
  const [hasLoadedStats, setHasLoadedStats] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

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
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);

  // Modals
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [assetToEdit, setAssetToEdit] = useState<AssetDTO | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assetToAssign, setAssetToAssign] = useState<AssetDTO | null>(null);
  const [assignInitialAction, setAssignInitialAction] = useState<AssignmentAction>("ASSIGN");
  const [assignInitialEmployeeId, setAssignInitialEmployeeId] = useState<string | undefined>(undefined);

  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<AssetDTO | null>(null);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [assetToArchive, setAssetToArchive] = useState<AssetDTO | null>(null);
  const [archivingAsset, setArchivingAsset] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [assetsToPrint, setAssetsToPrint] = useState<AssetDTO[]>([]);

  // 1. Fetch metadata (companies, employees)
  const fetchMetadata = useCallback(async () => {
    try {
      const [compData, empData] = await Promise.all([
        getCompanies(),
        getEmployees(),
      ]);
      setCompanies(compData || []);
      setEmployees(empData || []);
    } catch (err) {
      console.error("Error fetching metadata:", err);
    }
  }, []);

  // Fetch pending approval registrations for Super Admin badge
  const fetchPendingCount = useCallback(async () => {
    if (currentRole === "SUPER_ADMIN" && isCloudAuthMode()) {
      try {
        const userList = await getUsers();
        const pending = userList.filter((u) => u.approvalStatus === "PENDING").length;
        setPendingApprovalCount(pending);
      } catch (err) {
        // Non-blocking
      }
    }
  }, [currentRole]);

  // 2. Fetch paginated inventory assets & statistics with in-flight request tracking
  const activeRequestIdRef = useRef(0);
  const scopedRequestIdRef = useRef(0);

  const fetchScopedAssets = useCallback(async () => {
    const reqId = ++scopedRequestIdRef.current;
    setScopedLoading(true);
    try {
      const allInScope = await getAllAssetsForScope(selectedCompanyId);
      if (reqId === scopedRequestIdRef.current) {
        setScopedAssets(allInScope);
      }
    } catch (err) {
      console.error("Error fetching scoped assets:", err);
    } finally {
      if (reqId === scopedRequestIdRef.current) {
        setScopedLoading(false);
        setHasLoadedScoped(true);
      }
    }
  }, [selectedCompanyId]);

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
        setFetchError(err.message || "Failed to load inventory assets. Please check connection.");
      }
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setLoading(false);
        setHasLoadedStats(true);
      }
    }
  }, [debouncedSearch, selectedCompanyId, statusFilter, categoryFilter, duplicateOnly, needsAttentionFilter, currentPage]);

  const clearSessionDomainState = useCallback(() => {
    const prevUserId = authenticatedUserIdRef.current;
    hasRestoredViewRef.current = false;
    setAuthenticatedUser(null);
    setCurrentRole("EMPLOYEE");
    setActiveView("my_dashboard");
    setSelectedCompanyId("ALL");
    setAssets([]);
    setScopedAssets([]);
    setTotalAssets(0);
    setTotalPages(1);
    setStats(createEmptyStats());
    setHasLoadedStats(false);
    setHasLoadedScoped(false);
    setEmployees([]);
    setCompanies([]);
    setPendingApprovalCount(0);
    setSelectedAsset(null);
    setIsDetailDrawerOpen(false);
    setAssetToAssign(null);
    setIsAssignModalOpen(false);
    setAssetToEdit(null);
    setIsAssetModalOpen(false);
    setAssetsToPrint([]);
    setIsLabelModalOpen(false);
    clearStoredActiveView(prevUserId);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("active_stock_opname_id");
      const u = new URL(window.location.href);
      if (u.searchParams.has("auditSession")) {
        u.searchParams.delete("auditSession");
        window.history.replaceState({}, "", u.toString());
      }
    }
  }, []);

  // 3. SINGLE permanent Auth subscription mounted once on app load
  useEffect(() => {
    let mounted = true;

    if (isCloudAuthMode()) {
      // Invite / recovery link: the user must set a password first. Keep them out of the
      // app and show the Set Password form (AuthModal) until that is done.
      if (getAuthLinkType()) {
        setAuthenticatedUser(null);
        setIsAuthModalOpen(true);
        setAuthResolved(true);
      } else {
        getUserProfile()
          .then((user) => {
            if (!mounted) return;
            if (user) {
              setAuthenticatedUser(user);
              setCurrentRole(user.role);
              setIsAuthModalOpen(false);
              // Restore last visited authorized view or fall back to role landing page
              hasRestoredViewRef.current = true;
              setActiveView(resolveInitialViewForRole(user.role, user.id));
            } else {
              setIsAuthModalOpen(true);
            }
          })
          .catch((err) => {
            console.warn("Initial auth check warning:", err);
          })
          .finally(() => {
            if (mounted) setAuthResolved(true);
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
          clearSessionDomainState();
          setIsAuthModalOpen(true);
        } else {
          setAuthenticatedUser(user);
          setCurrentRole(user.role);
          setIsAuthModalOpen(false);
          if (!hasRestoredViewRef.current) {
            hasRestoredViewRef.current = true;
            setActiveView(resolveInitialViewForRole(user.role, user.id));
          } else {
            const defaultLanding = getDefaultLandingView(user.role);
            setActiveView((prev) => (isViewAllowed(user.role, prev) ? prev : defaultLanding));
          }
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
              } else {
                clearSessionDomainState();
                setIsAuthModalOpen(true);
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
          const resolvedRole: UserRole = data.user?.role || "SUPER_ADMIN";
          setCurrentRole(resolvedRole);
          hasRestoredViewRef.current = true;
          setActiveView(resolveInitialViewForRole(resolvedRole));
        })
        .catch(() => {
          if (!mounted) return;
          setCurrentRole("SUPER_ADMIN");
          hasRestoredViewRef.current = true;
          setActiveView(resolveInitialViewForRole("SUPER_ADMIN"));
        })
        .finally(() => {
          if (mounted) setAuthResolved(true);
        });
    }
  }, [clearSessionDomainState]);

  // 4. Initial metadata fetch gated on auth resolution
  useEffect(() => {
    if (!authResolved) return;
    if (isCloudAuthMode() && !authenticatedUser) return;
    fetchMetadata();
  }, [authResolved, authenticatedUser, fetchMetadata]);

  // Fetch pending registration count on role change
  useEffect(() => {
    if (!authResolved) return;
    if (isCloudAuthMode() && !authenticatedUser) return;
    fetchPendingCount();
  }, [authResolved, authenticatedUser, fetchPendingCount]);

  // 5. Data fetch effect - gated on authResolved to avoid premature SUPER_ADMIN calls
  useEffect(() => {
    if (!authResolved) return;
    if (isCloudAuthMode() && !authenticatedUser) return;
    fetchAssets();
  }, [authResolved, authenticatedUser, fetchAssets, currentRole]);

  useEffect(() => {
    if (!authResolved) return;
    if (isCloudAuthMode() && !authenticatedUser) return;
    fetchScopedAssets();
  }, [authResolved, authenticatedUser, fetchScopedAssets, currentRole]);

  // 6. Offline sync listener
  useEffect(() => {
    const updateOfflineCount = async () => {
      const queued = await getOfflineScans();
      setOfflineQueueCount(queued.length);
    };

    updateOfflineCount();
    const handleQueueChange = () => {
      updateOfflineCount();
    };
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    const unregister = registerAutoSyncListener(async (res) => {
      await updateOfflineCount();
      if (res.failed > 0) {
        console.warn(`Offline sync completed with ${res.failed} failed item(s).`);
      }
      if (res.synced > 0) {
        fetchAssets();
        fetchScopedAssets();
      }
    });

    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
      unregister();
    };
  }, [fetchAssets, fetchScopedAssets]);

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
    clearSessionDomainState();
    if (isCloudAuthMode()) {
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

  const handleAssignAsset = (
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
    }
    setAssignInitialAction(action);
    setAssetToAssign(targetAsset);
    setAssignInitialEmployeeId(maybeEmployeeId);
    setIsAssignModalOpen(true);
  };

  const handleAssignToEmployee = (employeeId: string) => {
    const unassigned =
      scopedAssets.find((a) => !a.assignedEmployeeId && a.status === "AVAILABLE") ||
      assets.find((a) => !a.assignedEmployeeId && a.status === "AVAILABLE");
    setAssignInitialAction("ASSIGN");
    setAssetToAssign(unassigned || null);
    setAssignInitialEmployeeId(employeeId);
    setIsAssignModalOpen(true);
  };

  const handleViewDetails = (asset: AssetDTO) => {
    setSelectedAsset(asset);
    setIsDetailDrawerOpen(true);
  };

  const handleViewAssetById = async (assetId: string) => {
    const found = scopedAssets.find((a) => a.id === assetId) || assets.find((a) => a.id === assetId);
    if (found) {
      handleViewDetails(found);
      return;
    }
    const asset = await getAssetById(assetId);
    if (asset) {
      handleViewDetails(asset);
    }
  };

  const handleArchiveAsset = (asset: AssetDTO) => {
    setArchiveError(null);
    setAssetToArchive(asset);
  };

  const confirmArchiveAsset = async () => {
    if (!assetToArchive) return;
    setArchivingAsset(true);
    setArchiveError(null);
    try {
      const res = await archiveAsset(assetToArchive.id);
      if (res.success) {
        setAssetToArchive(null);
        fetchAssets();
        fetchScopedAssets();
        fetchMetadata();
      } else {
        setArchiveError(res.error || "Failed to archive asset");
      }
    } catch (err: any) {
      setArchiveError(err?.message || "Failed to archive asset");
    } finally {
      setArchivingAsset(false);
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
    setAssetsToPrint(batch && batch.length > 0 ? batch : scopedAssets.length > 0 ? scopedAssets : assets);
    setIsLabelModalOpen(true);
  };

  const handleNavigateToStockOpname = () => {
    setActiveView("stock_opname");
  };

  // Safe view change handler verifying authorization
  const handleViewChange = (view: NavView) => {
    setActiveView(view);
  };

  if (
    isCloudAuthMode() &&
    authResolved &&
    (isAuthModalOpen || !authenticatedUser)
  ) {
    return (
      <AuthModal
        isOpen={true}
        onSuccess={(user) => {
          hasRestoredViewRef.current = true;
          setAuthenticatedUser(user);
          setCurrentRole(user.role);
          setIsAuthModalOpen(false);
          setAuthResolved(true);
          setActiveView(getDefaultLandingView(user.role));
          fetchMetadata();
          fetchAssets();
          fetchScopedAssets();
          fetchPendingCount();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F5F5F5] text-[#171717] font-sans antialiased print:block print:min-h-0 print:h-auto print:bg-white">
      {/* Desktop Sidebar */}
      <div className="hidden lg:flex shrink-0 print:hidden">
        <Sidebar
          currentRole={currentRole}
          activeView={activeView}
          onViewChange={handleViewChange}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
          attentionCount={stats?.requiringAttention || 0}
          maintenanceCount={stats?.maintenance || 0}
          pendingApprovalCount={pendingApprovalCount}
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 w-72 bg-[#F5F5F5] flex flex-col">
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
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto h-screen print:block print:h-auto print:overflow-visible">
        {/* Database Sync Banner */}
        <div className="print:hidden">
          <DbStatusBanner onRefresh={() => { fetchMetadata(); fetchAssets(); }} />
        </div>

        {/* Offline Scans Synchronizing Badge */}
        {offlineQueueCount > 0 && (
          <div className="bg-sky-50 border-b border-sky-200 px-4 py-1.5 text-xs text-sky-800 flex items-center justify-between print:hidden">
            <span>Offline Audit Mode: <strong>{offlineQueueCount}</strong> scan(s) queued locally.</span>
            <button
              disabled={isSyncingOffline}
              onClick={async () => {
                if (isSyncingOffline) return;
                setIsSyncingOffline(true);
                try {
                  const res = await syncOfflineScans();
                  const queued = await getOfflineScans();
                  setOfflineQueueCount(queued.length);
                  if (res.synced > 0) {
                    fetchAssets();
                    fetchScopedAssets();
                  }
                } finally {
                  setIsSyncingOffline(false);
                }
              }}
              className="px-2 py-0.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded text-[11px] font-semibold"
            >
              {isSyncingOffline ? "Syncing..." : "Sync Now"}
            </button>
          </div>
        )}

        {/* Top Navigation */}
        <div className="print:hidden">
          <TopNav
            activeView={activeView}
            companies={companies}
            selectedCompanyId={selectedCompanyId}
            onCompanyChange={handleCompanyChange}
            currentRole={currentRole}
            onRoleChange={handleRoleChange}
            onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            authenticatedUser={authenticatedUser}
            onSignOut={handleSignOut}
            onNavigateToProfile={() => handleViewChange("profile")}
          />
        </div>

        {/* Page Content View Router with Strict Authorization Verification */}
        <main
          className={`flex-1 w-full mx-auto px-4 py-5 xl:px-6 print:p-0 print:m-0 print:max-w-none ${
            [
              "inventory",
              "employees",
              "assignments",
              "stock_opname",
              "users",
              "audit_history",
              "maintenance",
              "reports",
              "companies",
              "approvals",
              "settings",
            ].includes(activeView)
              ? "max-w-none"
              : "max-w-[1440px]"
          }`}
        >
          {!authResolved ? (
            <OverviewSkeleton />
          ) : isCloudAuthMode() && !authenticatedUser ? (
            <div className="min-h-[60vh] flex items-center justify-center text-sm text-[#737373]">
              Authentication required to access this workspace.
            </div>
          ) : !isViewAllowed(currentRole, activeView) ? (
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
                  loading={loading && !hasLoadedStats}
                  currentRole={currentRole}
                  selectedCompanyName={activeCompanyName}
                  onNavigateToInventory={handleNavigateToInventory}
                  onNavigateToMaintenance={handleNavigateToMaintenance}
                />
              )}

              {activeView === "operations" && (
                <ITOperationsOverview
                  stats={stats}
                  loading={loading && !hasLoadedStats}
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
                  assets={scopedAssets}
                  stats={stats}
                  loading={scopedLoading && !hasLoadedScoped}
                  currentRole={currentRole}
                  companies={companies}
                  selectedCompanyName={activeCompanyName}
                  onNavigateToInventory={() => handleNavigateToInventory()}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
                />
              )}

              {activeView === "audit" && (
                <AuditOverview
                  assets={scopedAssets}
                  stats={stats}
                  loading={scopedLoading && !hasLoadedScoped}
                  currentRole={currentRole}
                  companies={companies}
                  onNavigateToStockOpname={handleNavigateToStockOpname}
                  onNavigateToAuditHistory={() => setActiveView("audit_history")}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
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
                  onAddAsset={handleAddAsset}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  loading={loading}
                  error={fetchError}
                  onRetry={fetchAssets}
                />
              )}

              {activeView === "employees" && (
                <EmployeesView
                  employees={employees}
                  assets={scopedAssets}
                  companies={companies}
                  currentRole={currentRole}
                  onViewAssetDetails={handleViewDetails}
                  onAssignToEmployee={handleAssignToEmployee}
                  onRefreshMetadata={() => {
                    fetchMetadata();
                    fetchAssets();
                    fetchScopedAssets();
                  }}
                />
              )}

              {activeView === "assignments" && (
                <AssignmentsView
                  stats={stats}
                  companies={companies}
                  onViewAssetDetails={handleViewAssetById}
                />
              )}

              {activeView === "maintenance" && (
                <MaintenanceView
                  assets={scopedAssets}
                  currentRole={currentRole}
                  onViewDetails={handleViewDetails}
                  onAssignAsset={(asset) => handleAssignAsset("RETURN", asset)}
                  onSendToMaintenance={() => handleAssignAsset("REPLACEMENT")}
                  onRefresh={() => {
                    fetchAssets();
                    fetchScopedAssets();
                  }}
                />
              )}

              {activeView === "stock_opname" && (
                <StockOpnameView
                  assets={scopedAssets}
                  companies={companies}
                  employees={employees}
                  currentRole={currentRole}
                  currentUserName={authenticatedUser?.name || currentRole.replace("_", " ")}
                  selectedCompanyId={selectedCompanyId}
                  onDataMutated={() => {
                    fetchAssets();
                    fetchScopedAssets();
                  }}
                  onViewDetails={handleViewDetails}
                  onOpenLabelModal={handlePrintBatchLabels}
                />
              )}

              {activeView === "reports" && (
                <ReportsView
                  stats={stats}
                  assets={scopedAssets}
                  currentRole={currentRole}
                  companies={companies}
                  selectedCompanyName={activeCompanyName}
                />
              )}

              {activeView === "audit_history" && (
                <AuditHistoryView
                  currentRole={currentRole}
                  companies={companies}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
                />
              )}

              {activeView === "companies" && (
                <CompanyManagementView
                  currentRole={currentRole}
                  onRefreshMetadata={fetchMetadata}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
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
                  onRefreshPendingCount={fetchPendingCount}
                  onReturnToLanding={() => setActiveView(getDefaultLandingView(currentRole))}
                  employees={employees}
                  currentUser={authenticatedUser}
                />
              )}

              {activeView === "my_dashboard" && (
                <EmployeeDashboardView
                  subView="dashboard"
                  currentUser={authenticatedUser}
                  assets={scopedAssets}
                  employees={employees}
                  onViewAssetDetails={handleViewDetails}
                  onNavigateToTab={setActiveView}
                />
              )}

              {activeView === "my_assets" && (
                <EmployeeDashboardView
                  subView="assets"
                  currentUser={authenticatedUser}
                  assets={scopedAssets}
                  employees={employees}
                  onViewAssetDetails={handleViewDetails}
                  onNavigateToTab={setActiveView}
                />
              )}

              {activeView === "my_asset_history" && (
                <EmployeeDashboardView
                  subView="history"
                  currentUser={authenticatedUser}
                  assets={scopedAssets}
                  employees={employees}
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
      <AssetModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
        assetToEdit={assetToEdit}
        companies={companies}
        employees={employees}
        currentRole={currentRole}
        onSuccess={() => {
          fetchAssets();
          fetchScopedAssets();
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
        allAssets={scopedAssets}
        initialActionType={assignInitialAction}
        initialEmployeeId={assignInitialEmployeeId}
        employees={employees}
        onSuccess={() => {
          fetchAssets();
          fetchScopedAssets();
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
        onAssetUpdated={() => {
          fetchAssets();
          fetchScopedAssets();
        }}
      />

      <ExcelImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => {
          fetchAssets();
          fetchScopedAssets();
          fetchMetadata();
        }}
      />

      <QRLabelModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        assets={assetsToPrint}
      />

      <ConfirmActionModal
        isOpen={!!assetToArchive}
        onClose={() => {
          if (!archivingAsset) {
            setAssetToArchive(null);
            setArchiveError(null);
          }
        }}
        onConfirm={confirmArchiveAsset}
        tone="danger"
        icon={<Trash2 className="w-5 h-5" />}
        title={
          assetToArchive ? (
            <>
              Archive asset{" "}
              <span className="font-mono font-num tabular-nums">{assetToArchive.assetTag}</span>?
            </>
          ) : (
            "Archive asset?"
          )
        }
        description="This will remove the asset from active inventory and move it to the archived repository. Audit logs and custody history remain preserved."
        confirmLabel="Archive asset"
        loading={archivingAsset}
        error={archiveError}
      >
        {assetToArchive && (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#171717] truncate">
                {assetToArchive.assetName}
              </p>
              <EntityBadge code={assetToArchive.company?.code} size="xs" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono font-num tabular-nums text-xs text-[#525252]">
                S/N {assetToArchive.serialNumber || "Unrecorded"}
              </p>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-white border border-[#E5E5E5] text-[#525252]">
                {assetToArchive.status
                  .replace(/_/g, " ")
                  .toLowerCase()
                  .replace(/^\w/, (c) => c.toUpperCase())}
              </span>
            </div>
          </>
        )}
      </ConfirmActionModal>
    </div>
  );
}
