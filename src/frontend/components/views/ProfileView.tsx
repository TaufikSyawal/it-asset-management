"use client";

import React, { useState } from "react";
import { UserRole, UserSession, CompanyDTO, EmployeeDTO } from "@/shared/types";
import { ROLE_METADATA } from "@/shared/permissions";
import { ENTITY_ORDER, sortByEntityOrder } from "@/shared/format";
import { updateCurrentPassword } from "@/frontend/services/authService";
import {
  Mail,
  KeyRound,
  LogOut,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface ProfileViewProps {
  currentUser: UserSession | null;
  companies: CompanyDTO[];
  employees: EmployeeDTO[];
  onSignOut?: () => void;
}

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  SUPER_ADMIN: "bg-[#F5E9EC] text-[#5B0017]",
  MANAGEMENT: "bg-[#EEF2FC] text-[#3C61BE]",
  IT_ADMIN: "bg-[#FEF3C7] text-[#92400E]",
  FINANCE: "bg-[#EBF9F4] text-[#097350]",
  AUDITOR: "bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5]",
  EMPLOYEE: "bg-[#F5F5F5] text-[#525252]",
};

export default function ProfileView({
  currentUser,
  companies,
  employees,
  onSignOut,
}: ProfileViewProps) {
  const toast = useToast();
  const activeRole: UserRole = currentUser?.role || "EMPLOYEE";
  const roleMeta = ROLE_METADATA[activeRole] || ROLE_METADATA.EMPLOYEE;
  const roleBadgeClass = ROLE_BADGE_STYLES[activeRole] || ROLE_BADGE_STYLES.EMPLOYEE;

  // Change password form state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Find linked employee record if any
  const userEmail = currentUser?.email?.trim().toLowerCase();
  const linkedEmployee = currentUser?.employeeId
    ? employees.find(
        (e) =>
          e.id === currentUser.employeeId ||
          e.employeeId === currentUser.employeeId
      )
    : userEmail
      ? employees.find(
          (e) => !!e.email && e.email.trim().toLowerCase() === userEmail
        )
      : undefined;

  const initials = (currentUser?.name || currentUser?.email || "U")
    .slice(0, 2)
    .toUpperCase();

  const orderedAllEntityCodes =
    companies.length > 0
      ? sortByEntityOrder(companies).map((c) => c.code)
      : [...ENTITY_ORDER];

  const orderedAllowedCodes =
    currentUser?.allowedCompanies && currentUser.allowedCompanies.length > 0
      ? sortByEntityOrder(currentUser.allowedCompanies, (code) => code)
      : [];

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Password confirmation does not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await updateCurrentPassword(newPassword);
      if (!res.success) {
        throw new Error(
          res.error || "Failed to update password. Please try again."
        );
      }
      const successMsg =
        "Password updated successfully. Keep your new credentials secure.";
      setPasswordSuccess(successMsg);
      toast.success("Password updated", "Your new credentials are active.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      console.error("Failed to update password:", err);
      const errMsg =
        err.message || "Failed to update password. Please try again.";
      setPasswordError(errMsg);
      toast.error("Password update failed", errMsg);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="w-full max-w-[960px] flex flex-col gap-5">
      {/* 1. Profile Identity Header Card */}
      <section
        aria-label="Profile identity"
        className="bg-white border border-[#E5E5E5] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-[52px] h-[52px] rounded-lg bg-[#F5E9EC] text-[#5B0017] text-base font-semibold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg leading-6 tracking-[-0.01em] font-semibold text-[#171717]">
                {currentUser?.name || "User Profile"}
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${roleBadgeClass}`}
              >
                {roleMeta.label}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#525252]">
                <Mail className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                <span>{currentUser?.email || "No email recorded"}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#097350]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D] shrink-0" />
                <span>Approved &amp; active</span>
              </span>
            </div>
          </div>
        </div>

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-md bg-white border border-[#E51227]/40 text-[#E51227] hover:bg-[#FFEDEB] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        )}
      </section>

      {/* 2. Two-Column Balanced Detail Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        {/* Left Card — Authorized corporate scope */}
        <section
          aria-label="Authorized corporate scope"
          className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#E5E5E5]">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Authorized corporate scope
            </h2>
          </div>

          <div className="px-5 divide-y divide-[#F0F0F0]">
            {/* 1. Enterprise role */}
            <div className="py-3.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#525252]">
                  Enterprise role
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${roleBadgeClass}`}
                >
                  {roleMeta.label}
                </span>
              </div>
              <p className="text-[13px] text-[#525252]">
                {roleMeta.description}
              </p>
            </div>

            {/* 2. Authorized entities */}
            <div className="py-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#525252]">
                  Authorized entities
                </span>
                <span className="text-xs font-medium text-[#171717]">
                  {currentUser?.allCompanies
                    ? "All entities"
                    : orderedAllowedCodes.length > 0
                      ? `${orderedAllowedCodes.length} entities`
                      : "Single / assigned only"}
                </span>
              </div>

              {currentUser?.allCompanies ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {orderedAllEntityCodes.map((code) => (
                    <EntityBadge key={code} code={code} size="xs" showDot />
                  ))}
                </div>
              ) : orderedAllowedCodes.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {orderedAllowedCodes.map((code) => (
                    <EntityBadge key={code} code={code} size="xs" showDot />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#737373]">
                  Single entity scope / assigned equipment pool only
                </p>
              )}
            </div>

            {/* 3. Account status */}
            <div className="py-3.5 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#525252]">
                Account status
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#097350]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D] shrink-0" />
                <span>Approved &amp; active</span>
              </span>
            </div>

            {/* 4. Linked employee record */}
            <div className="py-3.5 flex flex-col gap-2">
              <span className="text-xs font-medium text-[#525252]">
                Linked employee record
              </span>
              {linkedEmployee ? (
                <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md p-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#171717]">
                      {linkedEmployee.name}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#525252]">
                      {linkedEmployee.employeeId}
                    </span>
                  </div>
                  <p className="text-xs text-[#525252]">
                    {linkedEmployee.department || "General"}
                  </p>
                </div>
              ) : (
                <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md p-3 text-xs text-[#737373]">
                  No employee directory record linked to this account.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right Card — Account security & password */}
        <section
          aria-label="Account security and password"
          className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#E5E5E5]">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Account security &amp; password
            </h2>
          </div>

          <form onSubmit={handleUpdatePassword} className="p-5 flex flex-col gap-4">
            {passwordSuccess && (
              <div
                role="status"
                className="p-3 bg-[#EBF9F4] border border-[#097350]/30 rounded-md text-xs text-[#097350] flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#097350]" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {passwordError && (
              <div
                role="alert"
                className="p-3 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-xs text-[#930012] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E51227]" />
                <span>{passwordError}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-password"
                className="text-xs font-medium text-[#171717]"
              >
                New password
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="h-9 w-full px-3 rounded-md bg-white border border-[#E5E5E5] text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="confirm-password"
                className="text-xs font-medium text-[#171717]"
              >
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="h-9 w-full px-3 rounded-md bg-white border border-[#E5E5E5] text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-[#5B0017] hover:bg-[#881237] disabled:opacity-50 text-white text-[13px] font-medium transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              <span>{savingPassword ? "Updating..." : "Update password"}</span>
            </button>

            <p className="text-xs text-[#737373]">
              Password updates take effect immediately across your active sessions.
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
