"use client";

import React, { useState, useEffect } from "react";
import {
  UserRole,
  UserProfileDTO,
  CompanyDTO,
  EmployeeDTO,
  ApprovalStatus,
} from "@/shared/types";
import { updateUserProfile, toggleUserStatus } from "@/frontend/services/userManagementService";
import {
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  X,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";

interface UserEditModalProps {
  isOpen: boolean;
  user: UserProfileDTO | null;
  companies: CompanyDTO[];
  employees: EmployeeDTO[];
  activeSuperAdminCount: number;
  currentUserId?: string;
  roles: UserRole[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

export default function UserEditModal({
  isOpen,
  user,
  companies,
  employees,
  activeSuperAdminCount,
  currentUserId,
  roles,
  onClose,
  onSaved,
}: UserEditModalProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("EMPLOYEE");
  const [allCompanies, setAllCompanies] = useState(false);
  const [allowedCompanies, setAllowedCompanies] = useState<string[]>([]);
  const [employeeId, setEmployeeId] = useState<string>("");
  const [isActive, setIsActive] = useState(true);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>("APPROVED");
  const [saving, setSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    setInlineError(null);
    if (isOpen && user) {
      setName(user.name);
      setRole(user.role);
      setAllCompanies(user.allCompanies);
      setAllowedCompanies([...user.allowedCompanies]);
      setEmployeeId(user.employeeId || "");
      setIsActive(user.isActive);
      setApprovalStatus(user.approvalStatus || "APPROVED");
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const isLockedSuperAdmin = user.role === "SUPER_ADMIN" && activeSuperAdminCount <= 1;

  const toggleCompany = (code: string) => {
    setAllowedCompanies((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);

    if (
      isLockedSuperAdmin &&
      (role !== "SUPER_ADMIN" || !isActive || approvalStatus !== "APPROVED")
    ) {
      setInlineError(
        "Operation denied: Cannot demote, deactivate, or unapprove the last remaining Super Admin account."
      );
      return;
    }

    setSaving(true);
    try {
      const nextIsActive = approvalStatus === "REJECTED" ? false : isActive;
      const isStatusChanged = nextIsActive !== user.isActive;

      const res = await updateUserProfile(
        user.id,
        {
          name: name.trim(),
          role,
          allCompanies,
          allowedCompanies: allCompanies ? [] : allowedCompanies,
          employeeId: employeeId || null,
          ...(isStatusChanged ? {} : { isActive: nextIsActive }),
          approvalStatus,
        },
        currentUserId
      );

      if (!res.success) {
        throw new Error(res.error || "Failed to update profile.");
      }

      if (isStatusChanged) {
        const statusRes = await toggleUserStatus(user.id, nextIsActive, currentUserId);
        if (!statusRes.success) {
          throw new Error(statusRes.error || "Failed to update account status.");
        }
      }

      await onSaved(`User profile for ${user.email} updated successfully.`);
      onClose();
    } catch (err: any) {
      setInlineError(err.message || "Failed to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-lg border border-[#E5E5E5] w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F0F0] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#5B0017]" />
            <div>
              <h3 className="font-semibold text-sm text-[#171717]">
                Edit Permissions: {user.name}
              </h3>
              <span className="text-[11px] font-mono text-[#737373]">{user.email}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          {inlineError && (
            <div
              role="alert"
              className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-2.5 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
              <p className="text-xs text-[#930012]">{inlineError}</p>
            </div>
          )}

          {isLockedSuperAdmin && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Super Admin Protection:</strong> This is the only active Super Admin
                account. Role demotion and account deactivation are disabled to prevent lockout.
              </span>
            </div>
          )}

          <div>
            <label className="block font-medium text-[#525252] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-1.5 bg-white border border-[#E5E5E5] rounded-md text-xs text-[#171717] focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-medium text-[#525252] mb-1">System Role</label>
            <Select
              size="compact"
              value={role}
              disabled={isLockedSuperAdmin}
              onValueChange={(val) => setRole(val as UserRole)}
              aria-label="Edit user role"
              className="w-full"
              options={roles.map((r) => ({ value: r, label: r }))}
            />
            <p className="text-[11px] text-[#737373] mt-1">
              Controls module access, financial data visibility, and system management privileges.
            </p>
          </div>

          <div className="p-4 bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-[#171717] block">
                  Grant All Companies Scope
                </span>
                <span className="text-[11px] text-[#737373]">
                  Unrestricted cross-company access across all current and future entities
                </span>
              </div>
              <input
                type="checkbox"
                checked={allCompanies}
                onChange={(e) => setAllCompanies(e.target.checked)}
                className="w-4 h-4 text-[#5B0017] rounded border-[#E5E5E5] focus:ring-[#5B0017]"
              />
            </div>

            {!allCompanies && (
              <div className="pt-2 border-t border-[#E5E5E5]">
                <label className="block font-medium text-[#525252] mb-2">
                  Assign Specific Operating Entities
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {companies.map((c) => {
                    const isChecked = allowedCompanies.includes(c.code);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer transition-colors ${
                          isChecked
                            ? "bg-brand-50/60 border-[#5B0017]/40 text-[#5B0017]"
                            : "bg-white border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCompany(c.code)}
                          className="w-3.5 h-3.5 text-[#5B0017] rounded border-[#E5E5E5] focus:ring-[#5B0017]"
                        />
                        <span className="font-semibold font-mono">{c.code}</span>
                        <span className="text-[10px] text-[#737373] truncate">({c.name})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block font-medium text-[#525252] mb-1">
              Link to Personnel Directory (Optional)
            </label>
            <Select
              size="compact"
              value={employeeId}
              onValueChange={setEmployeeId}
              aria-label="Link to Personnel Directory"
              className="w-full"
              options={[
                { value: "", label: "-- No Linked Employee --" },
                ...employees.map((emp) => ({
                  value: emp.id,
                  label: `${emp.name} (${emp.employeeId} - ${emp.company?.code || "Entity"})`,
                })),
              ]}
            />
          </div>

          <div>
            <label className="block font-medium text-[#525252] mb-1">
              Registration Approval Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["APPROVED", "PENDING", "REJECTED"] as ApprovalStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={isLockedSuperAdmin && status !== "APPROVED"}
                  onClick={() => {
                    setApprovalStatus(status);
                    if (status === "REJECTED") {
                      setIsActive(false);
                    } else if (status === "APPROVED" && !isActive) {
                      setIsActive(true);
                    }
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    approvalStatus === status
                      ? status === "APPROVED"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800 ring-1 ring-emerald-500/20"
                        : status === "PENDING"
                        ? "bg-amber-50 border-amber-300 text-amber-800 ring-1 ring-amber-500/20"
                        : "bg-rose-50 border-rose-300 text-rose-800 ring-1 ring-rose-500/20"
                      : "bg-white border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5]"
                  } disabled:opacity-40 disabled:cursor-not-allowed`}
                >
                  {status === "APPROVED" && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  {status === "PENDING" && <Clock className="w-3.5 h-3.5 text-amber-600" />}
                  {status === "REJECTED" && <XCircle className="w-3.5 h-3.5 text-rose-600" />}
                  <span>
                    {status === "APPROVED"
                      ? "Approved"
                      : status === "PENDING"
                      ? "Pending"
                      : "Rejected"}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#737373] mt-1">
              Only Approved accounts can authenticate and access authorized company data.
            </p>
          </div>

          <div className="flex items-center justify-between p-3 bg-[#F5F5F5] rounded-lg border border-[#E5E5E5]">
            <div>
              <span className="font-semibold text-[#171717] block">Account Status</span>
              <span className="text-[11px] text-[#737373]">
                Deactivated accounts immediately lose all authorized data access.
              </span>
            </div>
            <button
              type="button"
              disabled={isLockedSuperAdmin && isActive}
              onClick={() => setIsActive(!isActive)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors disabled:opacity-40 ${
                isActive
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-rose-50 text-rose-800 border-rose-300"
              }`}
            >
              {isActive ? "Active" : "Deactivated"}
            </button>
          </div>

          <div className="pt-3 border-t border-[#F0F0F0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#525252] rounded-md font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md font-medium transition-colors disabled:opacity-50"
            >
              {saving ? "Saving Changes..." : "Apply Permissions"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
