"use client";

import React, { useState } from "react";
import { UserRole, UserSession } from "@/shared/types";
import { Shield } from "lucide-react";
import { Icon } from "@/frontend/components/ui/Icon";
import { isSupabaseConfigured } from "@/frontend/lib/supabase";

interface RoleOption {
  role: UserRole;
  label: string;
  desc: string;
  badgeClass: string;
}

const ROLES: RoleOption[] = [
  {
    role: "SUPER_ADMIN",
    label: "Super Admin",
    desc: "Full permissions: Financials, operations, archive, user management",
    badgeClass: "bg-[#FDF2F5] text-[#5B0017] border-[#F4C2CF]",
  },
  {
    role: "MANAGEMENT",
    label: "Management",
    desc: "Executive oversight: Portfolio KPIs, financial valuations, multi-entity reports",
    badgeClass: "bg-[#EEF2FC] text-[#283890] border-[#C9D6F7]",
  },
  {
    role: "IT_ADMIN",
    label: "IT Admin",
    desc: "Operational: Add, edit, assign, archive, import (Financials masked)",
    badgeClass: "bg-[#EEF2FC] text-[#3C61BE] border-[#C9D6F7]",
  },
  {
    role: "FINANCE",
    label: "Finance",
    desc: "Financial view & edit (Purchase Cost, Depreciation, NBV)",
    badgeClass: "bg-[#EBF9F4] text-[#097350] border-[#B6EBD7]",
  },
  {
    role: "AUDITOR",
    label: "Auditor",
    desc: "Read-only audit: Stock opname reconciliation, asset logs (Financials masked)",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    role: "EMPLOYEE",
    label: "Employee",
    desc: "Self-service: View own assigned device only",
    badgeClass: "bg-[#F5F5F5] text-[#525252] border-[#E5E5E5]",
  },
];

export default function RoleSelector({
  currentRole,
  onRoleChange,
  authenticatedUser,
  onSignOut,
  onNavigateToProfile,
}: {
  currentRole: UserRole;
  onRoleChange: (newRole: UserRole) => void;
  authenticatedUser?: UserSession | null;
  onSignOut?: () => void;
  onNavigateToProfile?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const activeOption = ROLES.find((r) => r.role === currentRole) || ROLES[0];

  const handleSelect = async (role: UserRole) => {
    setIsOpen(false);
    if (isSupabaseConfigured()) return;
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        console.error("Failed to switch role:", res.status);
        return;
      }
      onRoleChange(role);
    } catch (err) {
      console.error("Failed to switch role:", err);
    }
  };

  // If user is authenticated in production via Supabase Auth
  if (authenticatedUser) {
    return (
      <div className="relative">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="h-8 flex items-center gap-2 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-lg px-2.5 text-xs text-[#171717] transition-colors duration-150"
        >
          <div className="w-5 h-5 rounded-full bg-[#5B0017] text-white flex items-center justify-center font-medium text-[10px]">
            {(authenticatedUser.name || authenticatedUser.email || "U").charAt(0).toUpperCase()}
          </div>
          <div className="text-left hidden sm:block">
            <p className="font-medium text-[#171717] leading-tight truncate max-w-[120px]">
              {authenticatedUser.name}
            </p>
          </div>
          <Icon name="chevron-down" size="xs" decorative className="text-[#737373]" />
        </button>

        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <div className="absolute right-0 mt-1.5 w-64 bg-white/95 backdrop-blur-md rounded-xl shadow-[0_8px_28px_rgba(0,0,0,0.12)] border border-[#E5E5E5] p-1 z-50 rc-menu-pop">
              <div className="px-2.5 py-2 border-b border-[#E5E5E5] mb-1">
                <p className="text-xs font-medium text-[#171717]">{authenticatedUser.name}</p>
                <p className="text-[11px] text-[#737373] truncate">{authenticatedUser.email}</p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${activeOption.badgeClass}`}>
                    {activeOption.label}
                  </span>
                  {authenticatedUser.allCompanies ? (
                    <span className="text-[11px] font-mono text-[#525252] bg-[#F5F5F5] border border-[#E5E5E5] px-1.5 py-0.5 rounded">All entities</span>
                  ) : (
                    <span className="text-[11px] font-mono text-[#525252] bg-[#F5F5F5] border border-[#E5E5E5] px-1.5 py-0.5 rounded">
                      {authenticatedUser.allowedCompanies?.join(", ") || "Single entity"}
                    </span>
                  )}
                </div>
              </div>

              <div>
                {onNavigateToProfile && (
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      onNavigateToProfile();
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F5F5F5] rounded-lg flex items-center gap-2 transition-colors mb-0.5"
                  >
                    <Icon name="user" size="compact" decorative className="text-[#737373]" />
                    <span>My Profile & Security</span>
                  </button>
                )}
                {onSignOut && (
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-[#E51227] hover:bg-[#FEF2F3] rounded-lg flex items-center gap-2 transition-colors"
                  >
                    <Icon name="log-out" size="compact" decorative className="text-[#E51227]" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (isSupabaseConfigured()) {
    return null;
  }

  // Development simulation mode
  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="h-8 flex items-center gap-2 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-lg px-2.5 text-xs text-[#171717] transition-colors duration-150"
        title="Switch active user role for testing permissions"
      >
        <Shield className="w-3.5 h-3.5 text-[#737373]" strokeWidth={1.75} />
        <span className="text-[#737373]">Role</span>
        <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${activeOption.badgeClass}`}>
          {activeOption.label}
        </span>
        <Icon name="chevron-down" size="xs" decorative className="text-[#737373]" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-1.5 w-72 bg-white/95 backdrop-blur-md rounded-xl shadow-[0_8px_28px_rgba(0,0,0,0.12)] border border-[#E5E5E5] p-1 z-50 rc-menu-pop">
            <div className="px-2.5 py-2 border-b border-[#E5E5E5] mb-1">
              <p className="text-xs font-medium text-[#171717]">Switch RBAC role</p>
              <p className="text-[11px] text-[#737373] mt-0.5">
                Simulate permission rules for different personas
              </p>
            </div>
            <div className="space-y-0.5">
              {ROLES.map((item) => {
                const isSelected = item.role === currentRole;
                return (
                  <button
                    key={item.role}
                    onClick={() => handleSelect(item.role)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-start gap-2.5 transition-colors duration-100 ${
                      isSelected ? "bg-[#881237]/[0.08]" : "hover:bg-[#F5F5F5]"
                    }`}
                  >
                    <div className="mt-0.5">
                      {isSelected ? (
                        <Icon name="check" size="xs" decorative className="text-[#5B0017]" />
                      ) : (
                        <div className="w-3 h-3 rounded-full border border-[#D4D4D4]" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${isSelected ? "text-[#5B0017]" : "text-[#171717]"}`}>
                          {item.label}
                        </span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${item.badgeClass}`}>
                          {item.role}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#737373] mt-0.5 leading-snug">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
