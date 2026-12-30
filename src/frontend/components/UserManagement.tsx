"use client";

import React, { useState, useEffect } from "react";
import AccessDeniedView from "./views/AccessDeniedView";
import {
  UserRole,
  UserProfileDTO,
  CompanyDTO,
  EmployeeDTO,
  UserSession,
} from "@/shared/types";
import { ROLE_METADATA } from "@/shared/permissions";
import { sortByEntityOrder } from "@/shared/format";
import {
  getUsers,
  updateUserProfile,
  approveUser,
  rejectUser,
  resetUserPassword,
} from "@/frontend/services/userManagementService";
import {
  Users,
  UserCheck,
  UserX,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { Icon } from "@/frontend/components/ui/Icon";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { useToast } from "@/frontend/components/ui/ToastProvider";
import UserEditModal from "@/frontend/components/users/UserEditModal";
import UserInviteModal from "@/frontend/components/users/UserInviteModal";
import UserRoleHistoryModal from "@/frontend/components/users/UserRoleHistoryModal";

interface UserManagementProps {
  companies: CompanyDTO[];
  employees: EmployeeDTO[];
  currentUser: UserSession | null;
  initialTab?: "ALL" | "PENDING";
  onRefreshMetadata?: () => void;
  onReturnToLanding?: () => void;
}

const ROLES: UserRole[] = [
  "SUPER_ADMIN",
  "MANAGEMENT",
  "IT_ADMIN",
  "FINANCE",
  "AUDITOR",
  "EMPLOYEE",
];

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  SUPER_ADMIN: "bg-[#F5E9EC] text-[#5B0017]",
  MANAGEMENT: "bg-[#EEF2FC] text-[#3C61BE]",
  IT_ADMIN: "bg-[#FEF3C7] text-[#92400E]",
  FINANCE: "bg-[#EBF9F4] text-[#097350]",
  AUDITOR: "bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5]",
  EMPLOYEE: "bg-[#F5F5F5] text-[#525252]",
};

export default function UserManagement({
  companies,
  employees,
  currentUser,
  initialTab = "ALL",
  onRefreshMetadata,
  onReturnToLanding,
}: UserManagementProps) {
  const toast = useToast();
  const isApprovalMode = initialTab === "PENDING";

  const [users, setUsers] = useState<UserProfileDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    kind: "approve" | "reject" | "reset_password" | "toggle_active";
    user: UserProfileDTO;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<string>(
    isApprovalMode ? "PENDING" : "ALL"
  );

  // Modals
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Selected User for Modals
  const [editingUser, setEditingUser] = useState<UserProfileDTO | null>(null);
  const [historyUser, setHistoryUser] = useState<UserProfileDTO | null>(null);

  const fetchUserDirectory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (err: any) {
      console.error("Failed to load users:", err);
      setError(err.message || "Failed to load enterprise user directory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.role === "SUPER_ADMIN") {
      fetchUserDirectory();
    }
  }, [currentUser?.role]);

  useEffect(() => {
    setStatusFilter(isApprovalMode ? "PENDING" : "ALL");
  }, [isApprovalMode]);

  // Enforce Super Admin authorization check before rendering
  if (currentUser?.role !== "SUPER_ADMIN") {
    return (
      <AccessDeniedView
        requestedModule="User Management & RBAC Governance"
        currentRole={currentUser?.role || "EMPLOYEE"}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  const pendingCount = users.filter((u) => u.approvalStatus === "PENDING").length;
  const approvedCount = users.filter((u) => u.approvalStatus === "APPROVED").length;
  const rejectedCount = users.filter((u) => u.approvalStatus === "REJECTED").length;
  const activeUsersCount = users.filter(
    (u) => u.isActive && u.approvalStatus === "APPROVED"
  ).length;
  const activeSuperAdminCount = users.filter(
    (u) => u.role === "SUPER_ADMIN" && u.isActive
  ).length;

  const filteredUsers = users.filter((u) => {
    if (!isApprovalMode && roleFilter !== "ALL" && u.role !== roleFilter) return false;
    if (statusFilter === "PENDING" && u.approvalStatus !== "PENDING") return false;
    if (statusFilter === "APPROVED" && u.approvalStatus !== "APPROVED") return false;
    if (
      statusFilter === "ACTIVE" &&
      (!u.isActive || u.approvalStatus === "PENDING" || u.approvalStatus === "REJECTED")
    ) {
      return false;
    }
    if (
      statusFilter === "DEACTIVATED" &&
      (u.isActive || u.approvalStatus === "PENDING" || u.approvalStatus === "REJECTED")
    ) {
      return false;
    }
    if (statusFilter === "REJECTED" && u.approvalStatus !== "REJECTED") return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const handleOpenEdit = (user: UserProfileDTO) => {
    setEditingUser(user);
    setIsEditModalOpen(true);
  };

  const handleUserEdited = async (message: string) => {
    toast.success("User updated", message);
    await fetchUserDirectory();
    if (onRefreshMetadata) onRefreshMetadata();
  };

  const handleUserInvited = async (message: string) => {
    toast.success("Invitation sent", message);
    await fetchUserDirectory();
    if (onRefreshMetadata) onRefreshMetadata();
  };

  const handleQuickApprove = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "approve", user });
  };

  const handleQuickReject = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "reject", user });
  };

  const handleResetPassword = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "reset_password", user });
  };

  const handleToggleActive = (user: UserProfileDTO) => {
    const isDeactivating = user.isActive;
    if (isDeactivating && user.role === "SUPER_ADMIN" && activeSuperAdminCount <= 1) {
      toast.warning(
        "Operation denied",
        "Cannot deactivate the last remaining Super Admin account."
      );
      return;
    }
    setPendingConfirm({ kind: "toggle_active", user });
  };

  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const { kind, user } = pendingConfirm;
    setConfirmLoading(true);

    try {
      if (kind === "approve") {
        const res = await approveUser(
          user.id,
          {
            role: user.role || "EMPLOYEE",
            allCompanies: user.allCompanies || false,
            allowedCompanies: user.allowedCompanies || [],
            employeeId: user.employeeId || null,
          },
          currentUser?.id
        );
        if (!res.success) throw new Error(res.error || "Failed to approve user.");
        toast.success("Registration approved", `${user.email} now has access.`);
        await fetchUserDirectory();
        if (onRefreshMetadata) onRefreshMetadata();
      } else if (kind === "reject") {
        const res = await rejectUser(user.id, currentUser?.id);
        if (!res.success) throw new Error(res.error || "Failed to reject user.");
        toast.info("Registration rejected", `${user.email} has been blocked from access.`);
        await fetchUserDirectory();
        if (onRefreshMetadata) onRefreshMetadata();
      } else if (kind === "reset_password") {
        const res = await resetUserPassword(user.email);
        if (!res.success) {
          throw new Error(res.error || "Failed to initiate reset.");
        }
        toast.info("Password recovery sent", `Reset instructions dispatched to ${user.email}.`);
      } else if (kind === "toggle_active") {
        const isDeactivating = user.isActive;
        const actionText = isDeactivating ? "deactivate" : "activate";
        const res = await updateUserProfile(
          user.id,
          { isActive: !user.isActive },
          currentUser?.id
        );
        if (!res.success) {
          throw new Error(res.error || `Failed to ${actionText} user.`);
        }
        toast.success(
          isDeactivating ? "Account deactivated" : "Account activated",
          user.email
        );
        await fetchUserDirectory();
      }
      setPendingConfirm(null);
    } catch (err: any) {
      const titles: Record<typeof kind, string> = {
        approve: "Approval failed",
        reject: "Rejection failed",
        reset_password: "Password reset failed",
        toggle_active: "Status update failed",
      };
      toast.error(titles[kind], err?.message || "Unexpected error.");
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleOpenHistory = (user: UserProfileDTO) => {
    setHistoryUser(user);
    setIsHistoryModalOpen(true);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const renderStatusCell = (user: UserProfileDTO) => {
    if (user.approvalStatus === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] shrink-0" />
          Pending
        </span>
      );
    }
    if (user.approvalStatus === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FFEDEB] text-[#930012] text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E51227] shrink-0" />
          Rejected
        </span>
      );
    }
    if (user.isActive) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171717]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D] shrink-0" />
          Active
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E51227]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#E51227] shrink-0" />
        Deactivated
      </span>
    );
  };

  const renderScopeCell = (user: UserProfileDTO) => {
    if (user.allCompanies) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#EBF9F4] text-[#097350] text-xs font-medium">
          All entities (RCI, GMD, GMC, TEL)
        </span>
      );
    }
    if (user.allowedCompanies && user.allowedCompanies.length > 0) {
      const ordered = sortByEntityOrder(user.allowedCompanies, (code) => code);
      return (
        <div className="flex flex-wrap gap-1">
          {ordered.map((c) => (
            <EntityBadge key={c} code={c} size="xs" showDot />
          ))}
        </div>
      );
    }
    return (
      <span className="text-xs text-[#737373]">
        {user.approvalStatus === "PENDING" ? "Unassigned (pending scope)" : "Unassigned"}
      </span>
    );
  };

  const renderModals = () => (
    <>
      <UserEditModal
        isOpen={isEditModalOpen}
        user={editingUser}
        companies={companies}
        employees={employees}
        activeSuperAdminCount={activeSuperAdminCount}
        currentUserId={currentUser?.id}
        roles={ROLES}
        onClose={() => setIsEditModalOpen(false)}
        onSaved={handleUserEdited}
      />

      <UserInviteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        onInvited={handleUserInvited}
      />

      <UserRoleHistoryModal
        isOpen={isHistoryModalOpen}
        user={historyUser}
        onClose={() => setIsHistoryModalOpen(false)}
      />

      {pendingConfirm && (
        <ConfirmActionModal
          isOpen={Boolean(pendingConfirm)}
          onClose={() => !confirmLoading && setPendingConfirm(null)}
          onConfirm={handleExecuteConfirmedAction}
          loading={confirmLoading}
          tone={
            pendingConfirm.kind === "approve"
              ? "success"
              : pendingConfirm.kind === "reset_password"
                ? "primary"
                : pendingConfirm.kind === "toggle_active" && !pendingConfirm.user.isActive
                  ? "success"
                  : "danger"
          }
          icon={
            pendingConfirm.kind === "approve" ? (
              <UserCheck className="w-5 h-5" />
            ) : pendingConfirm.kind === "reset_password" ? (
              <KeyRound className="w-5 h-5" />
            ) : pendingConfirm.kind === "toggle_active" && !pendingConfirm.user.isActive ? (
              <UserCheck className="w-5 h-5" />
            ) : (
              <UserX className="w-5 h-5" />
            )
          }
          title={
            pendingConfirm.kind === "approve"
              ? "Approve user registration"
              : pendingConfirm.kind === "reject"
                ? "Reject user registration"
                : pendingConfirm.kind === "reset_password"
                  ? "Send password reset email"
                  : pendingConfirm.user.isActive
                    ? "Deactivate user account"
                    : "Activate user account"
          }
          description={
            pendingConfirm.kind === "approve"
              ? "Grant access to this account with the default Employee role until entity scopes are assigned."
              : pendingConfirm.kind === "reject"
                ? "This account will be blocked from accessing the IT Asset Management System."
                : pendingConfirm.kind === "reset_password"
                  ? "A one-time password recovery link will be dispatched directly to this user's registered email."
                  : pendingConfirm.user.isActive
                    ? "This user will immediately lose access to the IT Asset Management System."
                    : "Restore access to the IT Asset Management System for this account."
          }
          confirmLabel={
            pendingConfirm.kind === "approve"
              ? "Approve account"
              : pendingConfirm.kind === "reject"
                ? "Reject registration"
                : pendingConfirm.kind === "reset_password"
                  ? "Send reset email"
                  : pendingConfirm.user.isActive
                    ? "Deactivate account"
                    : "Activate account"
          }
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Account</span>
            <span className="text-[13px] font-semibold text-[#171717] text-right">
              {pendingConfirm.user.name}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Email</span>
            <span className="text-xs font-mono tabular-nums text-[#525252] text-right">
              {pendingConfirm.user.email}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">
              {pendingConfirm.kind === "approve"
                ? "Initial role"
                : pendingConfirm.kind === "reject"
                  ? "Status"
                  : "Role"}
            </span>
            <span className="text-xs font-medium text-[#171717] text-right">
              {pendingConfirm.kind === "approve"
                ? "Employee"
                : pendingConfirm.kind === "reject"
                  ? "Pending"
                  : ROLE_METADATA[pendingConfirm.user.role]?.label || pendingConfirm.user.role}
            </span>
          </div>
        </ConfirmActionModal>
      )}
    </>
  );

  // =========================================================================
  // MODE B: ACCOUNT APPROVAL QUEUE
  // =========================================================================
  if (isApprovalMode) {
    const approvalTabs = [
      { id: "PENDING", label: `Pending (${pendingCount})` },
      { id: "APPROVED", label: `Approved (${approvedCount})` },
      { id: "REJECTED", label: `Rejected (${rejectedCount})` },
      { id: "ALL", label: `All (${users.length})` },
    ];

    return (
      <div className="flex flex-col gap-5">
        {/* 1. Unified 3-Tile Approval Summary Strip */}
        <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
          <div className="p-5 flex flex-col gap-1.5">
            <dt className="text-sm font-semibold text-[#171717]">Pending review</dt>
            <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#B45309]">
              {pendingCount}
            </dd>
          </div>
          <div className="p-5 flex flex-col gap-1.5">
            <dt className="text-sm font-semibold text-[#171717]">Approved accounts</dt>
            <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#097350]">
              {approvedCount}
            </dd>
          </div>
          <div className="p-5 flex flex-col gap-1.5">
            <dt className="text-sm font-semibold text-[#171717]">Rejected accounts</dt>
            <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#E51227]">
              {rejectedCount}
            </dd>
          </div>
        </dl>

        {error && (
          <div
            role="alert"
            className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-3 text-xs text-[#930012] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="text-[#930012] hover:text-[#171717]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 2. Full-Width Registration Approval Queue Card */}
        <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
            {/* Segmented Filter Tabs */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5 overflow-x-auto max-w-full"
              role="tablist"
              aria-label="Filter approval requests"
            >
              {approvalTabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`h-7 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                        : "text-[#525252] border border-transparent hover:text-[#171717]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search applicant name or email..."
                  aria-label="Search applicant name or email"
                  className="w-full h-8 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
                />
              </div>
              <button
                type="button"
                onClick={fetchUserDirectory}
                disabled={loading}
                aria-label="Refresh approval queue"
                title="Refresh approval queue"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white border border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Applicant
                  </th>
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Requested role
                  </th>
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Initial scope
                  </th>
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Submitted
                  </th>
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Decision
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center text-xs text-[#737373]">
                      Loading registration queue...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center">
                      <CheckCircle2 className="w-8 h-8 mx-auto text-[#097350] stroke-1 mb-2" />
                      <p className="text-sm font-semibold text-[#171717]">
                        {statusFilter === "PENDING"
                          ? "All caught up"
                          : "No accounts match your filter"}
                      </p>
                      <p className="text-xs text-[#525252] mt-0.5">
                        {statusFilter === "PENDING"
                          ? "There are no pending registration requests waiting for review."
                          : "Try adjusting your search query or switching status tabs."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const roleLabel = ROLE_METADATA[user.role]?.label || user.role;
                    const roleStyle = ROLE_BADGE_STYLES[user.role] || ROLE_BADGE_STYLES.EMPLOYEE;
                    const initials = (user.name || user.email).slice(0, 2).toUpperCase();

                    return (
                      <tr key={user.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center font-semibold text-xs text-[#171717] shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-[#171717] truncate">
                                {user.name}
                              </p>
                              <p className="text-xs font-mono tabular-nums text-[#525252] truncate">
                                {user.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${roleStyle}`}
                          >
                            {roleLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {renderScopeCell(user)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#525252] whitespace-nowrap">
                          {formatDate(user.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {renderStatusCell(user)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {user.approvalStatus === "PENDING" ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuickApprove(user)}
                                className="inline-flex items-center justify-center h-8 px-3 rounded-md bg-[#097350] hover:bg-[#075c40] text-white text-xs font-medium transition-colors"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickReject(user)}
                                className="inline-flex items-center justify-center h-8 px-3 rounded-md bg-white border border-[#E51227]/40 text-[#E51227] hover:bg-[#FFEDEB] text-xs font-medium transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(user)}
                              aria-label={`Edit ${user.name}`}
                              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-xs font-medium text-[#171717] transition-colors"
                            >
                              <Icon name="pencil" size="xs" decorative />
                              <span>Edit</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 bg-[#FAFAFA] border-t border-[#F0F0F0]">
            <p className="text-xs text-[#525252]">
              Approved accounts start with the Employee role and zero entity scope until permissions are assigned in User Management.
            </p>
          </div>
        </section>

        {renderModals()}
      </div>
    );
  }

  // =========================================================================
  // MODE A: ENTERPRISE USER MANAGEMENT
  // =========================================================================
  return (
    <div className="flex flex-col gap-5">
      {/* 1. Unified 4-Tile KPI Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Registered accounts</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#171717]">
            {users.length}
          </dd>
        </div>
        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Active users</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#097350]">
            {activeUsersCount}
          </dd>
        </div>
        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Pending approval</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#B45309]">
            {pendingCount}
          </dd>
        </div>
        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Super Admins</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#5B0017]">
            {activeSuperAdminCount}
          </dd>
        </div>
      </dl>

      {error && (
        <div
          role="alert"
          className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-3 text-xs text-[#930012] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="text-[#930012] hover:text-[#171717]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Full-Width User Directory Card */}
      <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        {/* Toolbar */}
        <div className="px-4 py-3 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60 sm:w-64">
              <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or role..."
                aria-label="Search name, email, or role"
                className="w-full h-8 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            <Select
              size="compact"
              value={roleFilter}
              onValueChange={setRoleFilter}
              aria-label="Filter by role"
              className="min-w-[140px]"
              options={[
                { value: "ALL", label: `All roles (${users.length})` },
                ...ROLES.map((r) => ({
                  value: r,
                  label: `${ROLE_METADATA[r]?.label || r} (${
                    users.filter((u) => u.role === r).length
                  })`,
                })),
              ]}
            />

            <Select
              size="compact"
              value={statusFilter}
              onValueChange={setStatusFilter}
              aria-label="Filter by approval status"
              className="min-w-[145px]"
              options={[
                { value: "ALL", label: `All statuses (${users.length})` },
                ...(pendingCount > 0
                  ? [{ value: "PENDING", label: `Pending (${pendingCount})` }]
                  : []),
                { value: "ACTIVE", label: "Active" },
                { value: "DEACTIVATED", label: "Deactivated" },
                { value: "REJECTED", label: "Rejected" },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono tabular-nums text-[#525252] mr-1 whitespace-nowrap">
              Showing {filteredUsers.length} of {users.length} accounts
            </span>

            <button
              type="button"
              onClick={fetchUserDirectory}
              disabled={loading}
              aria-label="Refresh user directory"
              title="Refresh directory from database"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white border border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setIsInviteModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>Invite user</span>
            </button>
          </div>
        </div>

        {/* Dense Scannable Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  User
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Role
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Authorized scope
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Status
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Linked employee
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-xs text-[#737373]">
                    Loading user profiles...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center">
                    <Users className="w-8 h-8 mx-auto text-[#737373] stroke-1 mb-2" />
                    <p className="text-sm font-semibold text-[#171717]">
                      No users match your filters
                    </p>
                    <p className="text-xs text-[#525252] mt-0.5">
                      Adjust your search query or clear role filters.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const roleLabel = ROLE_METADATA[user.role]?.label || user.role;
                  const roleStyle = ROLE_BADGE_STYLES[user.role] || ROLE_BADGE_STYLES.EMPLOYEE;
                  const isCurrent = currentUser?.id === user.id;
                  const initials = (user.name || user.email).slice(0, 2).toUpperCase();

                  return (
                    <tr
                      key={user.id}
                      className={`hover:bg-[#F5F5F5]/60 transition-colors ${
                        !user.isActive ? "opacity-70" : ""
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 ${
                              isCurrent
                                ? "bg-[#F5E9EC] text-[#5B0017]"
                                : "bg-[#F5F5F5] border border-[#E5E5E5] text-[#171717]"
                            }`}
                          >
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13px] font-semibold text-[#171717] truncate">
                                {user.name}
                              </span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F5F5F5] border border-[#E5E5E5] text-[11px] font-medium text-[#525252]">
                                  You
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-mono tabular-nums text-[#525252] block truncate">
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${roleStyle}`}
                        >
                          {roleLabel}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {renderScopeCell(user)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {renderStatusCell(user)}
                      </td>

                      <td className="py-3 px-3 text-xs text-[#525252] whitespace-nowrap">
                        {user.employee ? (
                          <div>
                            <span className="font-medium text-[#171717] block">
                              {user.employee.name}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-[#737373]">
                              {user.employee.employeeId}
                              {user.employee.department ? ` · ${user.employee.department}` : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#737373]">Unlinked</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          {user.approvalStatus === "PENDING" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleQuickApprove(user)}
                                className="inline-flex items-center gap-1 h-7 px-2.5 mr-1 bg-[#097350] hover:bg-[#075c40] text-white rounded-md text-xs font-medium transition-colors"
                                title="Approve registration"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickReject(user)}
                                className="inline-flex items-center gap-1 h-7 px-2.5 mr-1 bg-white border border-[#E51227]/40 text-[#E51227] hover:bg-[#FFEDEB] rounded-md text-xs font-medium transition-colors"
                                title="Reject registration"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(user)}
                            aria-label={`Edit ${user.name}`}
                            title="Edit role, company scopes, and approval status"
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#525252] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                          >
                            <Icon name="pencil" size="xs" decorative />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleResetPassword(user)}
                            aria-label={`Reset password for ${user.name}`}
                            title="Generate password reset link"
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#525252] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenHistory(user)}
                            aria-label={`View audit history for ${user.name}`}
                            title="View role and permission change history"
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#525252] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>

                          {user.approvalStatus !== "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(user)}
                              disabled={
                                user.role === "SUPER_ADMIN" &&
                                activeSuperAdminCount <= 1 &&
                                user.isActive
                              }
                              aria-label={
                                user.isActive
                                  ? `Deactivate ${user.name}`
                                  : `Activate ${user.name}`
                              }
                              title={
                                user.role === "SUPER_ADMIN" &&
                                activeSuperAdminCount <= 1 &&
                                user.isActive
                                  ? "Cannot deactivate last Super Admin"
                                  : user.isActive
                                    ? "Deactivate user account"
                                    : "Activate user account"
                              }
                              className={`inline-flex items-center justify-center w-7 h-7 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                user.isActive
                                  ? "text-[#E51227] hover:bg-[#FFEDEB]"
                                  : "text-[#097350] hover:bg-[#EBF9F4]"
                              }`}
                            >
                              {user.isActive ? (
                                <UserX className="w-3.5 h-3.5" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {renderModals()}
    </div>
  );
}
