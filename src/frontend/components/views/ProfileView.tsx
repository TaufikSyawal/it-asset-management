"use client";

import React, { useState } from "react";
import { UserRole, UserSession, CompanyDTO, EmployeeDTO } from "@/shared/types";
import { ROLE_METADATA } from "@/shared/permissions";
import { updateCurrentPassword } from "@/frontend/services/authService";
import {
  User,
  Mail,
  Shield,
  Building2,
  KeyRound,
  Lock,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Clock,
  IdCard,
} from "lucide-react";

interface ProfileViewProps {
  currentUser: UserSession | null;
  companies: CompanyDTO[];
  employees: EmployeeDTO[];
  onSignOut?: () => void;
}

export default function ProfileView({
  currentUser,
  companies,
  employees,
  onSignOut,
}: ProfileViewProps) {
  const roleMeta = currentUser?.role ? ROLE_METADATA[currentUser.role] : ROLE_METADATA.EMPLOYEE;

  // Change password form state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Find linked employee record if any
  const linkedEmployee = currentUser?.employeeId
    ? employees.find((e) => e.id === currentUser.employeeId || e.employeeId === currentUser.employeeId)
    : employees.find((e) => e.email?.toLowerCase() === currentUser?.email.toLowerCase());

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
        throw new Error(res.error || "Failed to update password. Please try again.");
      }
      setPasswordSuccess("Password updated successfully! Please keep your new credentials secure.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      console.error("Failed to update password:", err);
      setPasswordError(err.message || "Failed to update password. Please try again.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Profile Header */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-2xl shadow-md shadow-slate-900/10">
            {currentUser?.name?.charAt(0).toUpperCase() || "U"}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                {currentUser?.name || "User Profile"}
              </h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentUser?.email || "No email recorded"}</span>
            </p>
          </div>
        </div>

        {onSignOut && (
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 border border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-rose-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4 text-rose-500" />
            <span>Sign Out</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Account & Company Scope Card */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building2 className="w-4 h-4 text-brand-600" />
            <span>Authorized Corporate Scope</span>
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px] font-medium">Enterprise Role</span>
              <div className="mt-1 flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded text-xs font-bold border ${roleMeta.badgeClass}`}>
                  {roleMeta.label}
                </span>
                <span className="text-[11px] text-slate-500">{roleMeta.description}</span>
              </div>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px] font-medium">Company Access Permissions</span>
              <div className="mt-1">
                {currentUser?.allCompanies ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Unrestricted Access (GMD, GMC, TEL, RCI)
                  </span>
                ) : currentUser?.allowedCompanies && currentUser.allowedCompanies.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {currentUser.allowedCompanies.map((code) => (
                      <span
                        key={code}
                        className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 font-bold text-xs"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-500 italic text-[11px]">
                    Single Entity Scope / Assigned Equipment Pool Only
                  </span>
                )}
              </div>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px] font-medium">Approval Status</span>
              <span className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approved & Active Account
              </span>
            </div>

            {linkedEmployee && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Linked Employee Record</span>
                <div className="mt-1 p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
                  <p className="font-bold text-slate-800 text-xs">{linkedEmployee.name}</p>
                  <p className="text-[11px] text-slate-500">
                    ID: <strong>{linkedEmployee.employeeId}</strong> • Dept: {linkedEmployee.department || "General"}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Change Password & Security Card */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-3 border-b border-slate-100">
            <Lock className="w-4 h-4 text-emerald-600" />
            <span>Account Security & Password</span>
          </h3>

          {passwordSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type new password"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-2xs transition-all flex items-center justify-center gap-2 mt-2"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{savingPassword ? "Updating..." : "Update Password"}</span>
            </button>
          </form>

          <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-2">
            Password updates take effect immediately on your active session across all devices.
          </p>
        </div>
      </div>
    </div>
  );
}

