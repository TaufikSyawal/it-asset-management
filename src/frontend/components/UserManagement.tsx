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
import {
  getUsers,
  updateUserProfile,
  approveUser,
  rejectUser,
  resetUserPassword,
} from "@/frontend/services/userManagementService";
import {
  Users,
  Shield,
  ShieldCheck,
  Building2,
  UserCheck,
  UserX,
  History,
  KeyRound,
  Edit2,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  XCircle,
  Clock,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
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

const ROLE_COLORS: Record<UserRole, { bg: string; text: string; border: string }> = {
  SUPER_ADMIN: { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
  MANAGEMENT: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  IT_ADMIN: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
  FINANCE: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  AUDITOR: { bg: "bg-cyan-50", text: "text-cyan-700", border: "border-cyan-200" },
  EMPLOYEE: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
};

export default function UserManagement({
  companies,
  employees,
  currentUser,
  initialTab = "ALL",
  onRefreshMetadata,
  onReturnToLanding,
}: UserManagementProps) {
  // Enforce Super Admin authorization check before rendering or fetching
  if (currentUser?.role !== "SUPER_ADMIN") {
    return (
      <AccessDeniedView
        requestedModule="User Management & RBAC Governance"
        currentRole={currentUser?.role || "EMPLOYEE"}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  const toast = useToast();
  const [users, setUsers] = useState<UserProfileDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    kind: "approve" | "reject" | "reset_password" | "toggle_active";
    user: UserProfileDTO;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState(initialTab === "PENDING" ? "PENDING" : "ALL");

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
    fetchUserDirectory();
  }, []);

  const clearNotifications = () => {
    setTimeout(() => {
      setActionSuccess(null);
      setError(null);
    }, 4000);
  };

  // Pending approval counter
  const pendingCount = users.filter((u) => u.approvalStatus === "PENDING").length;

  // Filtered directory
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
    if (statusFilter === "PENDING" && u.approvalStatus !== "PENDING") return false;
    if (statusFilter === "ACTIVE" && (!u.isActive || u.approvalStatus === "PENDING" || u.approvalStatus === "REJECTED")) return false;
    if (statusFilter === "DEACTIVATED" && (u.isActive || u.approvalStatus === "PENDING" || u.approvalStatus === "REJECTED")) return false;
    if (statusFilter === "REJECTED" && u.approvalStatus !== "REJECTED") return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const activeSuperAdminCount = users.filter((u) => u.role === "SUPER_ADMIN" && u.isActive).length;

  // Handle Edit User
  const handleOpenEdit = (user: UserProfileDTO) => {
    setEditingUser(user);
    setIsEditModalOpen(true);
  };

  const handleUserEdited = async (message: string) => {
    setActionSuccess(message);
    await fetchUserDirectory();
    if (onRefreshMetadata) onRefreshMetadata();
    clearNotifications();
  };

  const handleUserInvited = async (message: string) => {
    setActionSuccess(message);
    await fetchUserDirectory();
    clearNotifications();
  };

  // Quick Approve Registration
  const handleQuickApprove = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "approve", user });
  };

  // Quick Reject Registration
  const handleQuickReject = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "reject", user });
  };

  // Handle Password Reset
  const handleResetPassword = (user: UserProfileDTO) => {
    setPendingConfirm({ kind: "reset_password", user });
  };

  // Handle Toggle Active/Deactivated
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
        const msg = `Registration for ${user.email} approved successfully.`;
        setActionSuccess(msg);
        toast.success("Registration approved", `${user.email} now has access.`);
        await fetchUserDirectory();
        if (onRefreshMetadata) onRefreshMetadata();
        clearNotifications();
      } else if (kind === "reject") {
        const res = await rejectUser(user.id, currentUser?.id);
        if (!res.success) throw new Error(res.error || "Failed to reject user.");
        const msg = `Registration for ${user.email} has been rejected.`;
        setActionSuccess(msg);
        toast.info("Registration rejected", `${user.email} has been blocked from access.`);
        await fetchUserDirectory();
        if (onRefreshMetadata) onRefreshMetadata();
        clearNotifications();
      } else if (kind === "reset_password") {
        const res = await resetUserPassword(user.email);
        if (!res.success) {
          throw new Error(res.error || "Failed to initiate reset.");
        }
        const msg =
          res.message || `Password recovery email dispatched directly to ${user.email}.`;
        setActionSuccess(msg);
        toast.info("Password recovery sent", `Reset instructions dispatched to ${user.email}.`);
        clearNotifications();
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
        const msg = `User account ${user.email} ${isDeactivating ? "deactivated" : "activated"}.`;
        setActionSuccess(msg);
        toast.success(
          isDeactivating ? "Account deactivated" : "Account activated",
          user.email
        );
        await fetchUserDirectory();
        clearNotifications();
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

  // Handle View Role History
  const handleOpenHistory = (user: UserProfileDTO) => {
    setHistoryUser(user);
    setIsHistoryModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Notifications */}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Registrations Attention Banner */}
      {pendingCount > 0 && statusFilter !== "PENDING" && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <span className="font-semibold text-[#171717]">
                {pendingCount} Registration{pendingCount > 1 ? "s" : ""} Awaiting Review:
              </span>
              <span className="text-[#525252] ml-1">
                New accounts cannot view company data or assets until approved and assigned company scopes.
              </span>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter("PENDING")}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold shrink-0 transition-colors cursor-pointer"
          >
            Review ({pendingCount})
          </button>
        </div>
      )}

      {/* Directory Header Card */}
      <div className="bg-white p-6 rounded-lg border border-[#E5E5E5] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl border border-purple-100">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900">
                  Enterprise User Directory & Access Governance
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                  {users.length} Registered
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized role assignment, multi-company access scopes, and security policy enforcement
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchUserDirectory}
              disabled={loading}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Refresh directory from database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="px-3.5 py-2 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Invite New User</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative w-56 sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or role..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-md text-xs placeholder:text-[#737373] focus:bg-white focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none"
              />
            </div>

            {/* Role Filter */}
            <Select
              size="compact"
              value={roleFilter}
              onValueChange={setRoleFilter}
              aria-label="Filter by role"
              className="min-w-[140px]"
              options={[
                { value: "ALL", label: `All Roles (${users.length})` },
                ...ROLES.map((r) => ({
                  value: r,
                  label: `${r} (${users.filter((u) => u.role === r).length})`,
                })),
              ]}
            />

            {/* Status Filter */}
            <Select
              size="compact"
              value={statusFilter}
              onValueChange={setStatusFilter}
              aria-label="Filter by approval status"
              className="min-w-[155px]"
              options={[
                { value: "ALL", label: `All Statuses (${users.length})` },
                ...(pendingCount > 0
                  ? [{ value: "PENDING", label: `Pending Approval (${pendingCount})` }]
                  : []),
                { value: "ACTIVE", label: "Active Only" },
                { value: "DEACTIVATED", label: "Deactivated Only" },
                { value: "REJECTED", label: "Rejected Only" },
              ]}
            />
          </div>

          <div className="text-xs text-slate-400">
            Showing <strong className="text-slate-700">{filteredUsers.length}</strong> of {users.length} accounts
          </div>
        </div>

        {/* User Directory Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Authorized Scope</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Linked Employee</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-brand-500 border-t-transparent" />
                    <p className="mt-2 text-xs">Loading user profiles...</p>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Users className="w-8 h-8 mx-auto text-slate-300 stroke-1" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">No users match your filters</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Adjust your search query or clear role filters.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const roleStyle = ROLE_COLORS[user.role] || ROLE_COLORS.EMPLOYEE;
                  const isCurrent = currentUser?.id === user.id;

                  return (
                    <tr
                      key={user.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        !user.isActive ? "bg-slate-50/60 opacity-75" : ""
                      }`}
                    >
                      {/* Name & Email */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-700 shrink-0">
                            {user.name ? user.name.slice(0, 2).toUpperCase() : user.email.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{user.name}</span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-50 text-[#5B0017] border border-brand-200">
                                  You
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 block font-mono">
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Role Badge */}
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${roleStyle.bg} ${roleStyle.text} ${roleStyle.border}`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{user.role}</span>
                        </span>
                      </td>

                      {/* Company Scope */}
                      <td className="py-3 px-3">
                        {user.allCompanies ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Building2 className="w-3 h-3 text-emerald-600" />
                            <span>All Entities (GMD, GMC, TEL, RCI)</span>
                          </span>
                        ) : user.allowedCompanies && user.allowedCompanies.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {user.allowedCompanies.map((c) => (
                              <EntityBadge key={c} code={c} size="xs" />
                            ))}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            Zero Trust (No Entities Granted)
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3">
                        {user.approvalStatus === "PENDING" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>Pending</span>
                          </span>
                        ) : user.approvalStatus === "REJECTED" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            <XCircle className="w-3 h-3 text-rose-600 shrink-0" />
                            <span>Rejected</span>
                          </span>
                        ) : user.isActive ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>Deactivated</span>
                          </span>
                        )}
                      </td>

                      {/* Linked Employee */}
                      <td className="py-3 px-3 text-slate-600">
                        {user.employee ? (
                          <div>
                            <span className="font-semibold block">{user.employee.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {user.employee.employeeId} {user.employee.department ? `• ${user.employee.department}` : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unlinked</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {user.approvalStatus === "PENDING" && (
                            <>
                              <button
                                onClick={() => handleQuickApprove(user)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title="Approve registration (grant access)"
                              >
                                <UserCheck className="w-3 h-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                onClick={() => handleQuickReject(user)}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                title="Reject registration"
                              >
                                <UserX className="w-3 h-3 text-rose-600" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => handleOpenEdit(user)}
                            className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit role, company scopes, and approval status"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleResetPassword(user)}
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                            title="Generate password reset link"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleOpenHistory(user)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            title="View role and permission change history"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>

                          {user.approvalStatus !== "PENDING" && (
                            <button
                              onClick={() => handleToggleActive(user)}
                              disabled={user.role === "SUPER_ADMIN" && activeSuperAdminCount <= 1 && user.isActive}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                user.isActive
                                  ? "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  : "text-emerald-600 hover:bg-emerald-50"
                              } disabled:opacity-30 disabled:cursor-not-allowed`}
                              title={user.isActive ? "Deactivate account" : "Activate account"}
                            >
                              {user.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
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
      </div>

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
                  : (pendingConfirm.user.role || "EMPLOYEE").replace(/_/g, " ")}
            </span>
          </div>
        </ConfirmActionModal>
      )}
    </div>
  );
}

