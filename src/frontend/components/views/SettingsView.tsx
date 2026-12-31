"use client";

import React, { useState, useEffect } from "react";
import { UserRole, CompanyDTO, EmployeeDTO, UserSession } from "@/shared/types";
import { ROLE_METADATA, ROLE_PERMISSIONS } from "@/shared/permissions";
import { sortByEntityOrder } from "@/shared/format";
import {
  Database,
  ShieldCheck,
  RefreshCw,
  Terminal,
  Cloud,
  CheckCircle2,
  Minus,
} from "lucide-react";
import RoleSelector from "@/frontend/components/RoleSelector";
import UserManagement from "@/frontend/components/UserManagement";
import CompanyManagementView from "./CompanyManagementView";
import { checkDatabaseHealth, isCloudDatabaseMode } from "@/frontend/services/healthService";
import AccessDeniedView from "./AccessDeniedView";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";

interface SettingsViewProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  companies: CompanyDTO[];
  onRefreshCompanies?: () => void;
  onRefreshPendingCount?: () => void;
  onReturnToLanding?: () => void;
  employees?: EmployeeDTO[];
  currentUser?: UserSession | null;
}

const RBAC_ROLES_ORDER: UserRole[] = [
  "SUPER_ADMIN",
  "MANAGEMENT",
  "IT_ADMIN",
  "FINANCE",
  "AUDITOR",
  "EMPLOYEE",
];

const RBAC_PILL_STYLE: Record<UserRole, string> = {
  SUPER_ADMIN: "bg-[#F5E9EC] text-[#5B0017]",
  MANAGEMENT: "bg-[#EEF2FC] text-[#3C61BE]",
  IT_ADMIN: "bg-[#FEF3C7] text-[#92400E]",
  FINANCE: "bg-[#EBF9F4] text-[#097350]",
  AUDITOR: "bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5]",
  EMPLOYEE: "bg-[#F5F5F5] text-[#525252]",
};

export default function SettingsView({
  currentRole,
  onRoleChange,
  companies,
  onRefreshCompanies,
  onRefreshPendingCount,
  onReturnToLanding,
  employees = [],
  currentUser = null,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<"system" | "users" | "companies">("users");
  const [healthData, setHealthData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const isCloud = isCloudDatabaseMode();

  const checkHealth = async () => {
    setLoading(true);
    try {
      const data = await checkDatabaseHealth({ includeAssetCount: true });
      setHealthData(data);
      setLastCheckedAt(new Date());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentRole === "SUPER_ADMIN") {
      checkHealth();
    }
  }, [currentRole]);

  // Enforce Super Admin authorization check
  if (currentRole !== "SUPER_ADMIN") {
    return (
      <AccessDeniedView
        requestedModule="System Settings & Governance"
        currentRole={currentRole}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  const orderedCompanies = sortByEntityOrder(companies);
  const activeEntityCount = orderedCompanies.filter(
    (c) => c.isActive !== false && c.is_active !== false
  ).length;

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Clean Underline Settings Tabs */}
      <div className="border-b border-[#E5E5E5] flex items-center gap-6 overflow-x-auto" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "users"}
          onClick={() => setActiveTab("users")}
          className={`pb-3 -mb-px border-b-2 text-[13px] transition-colors whitespace-nowrap ${
            activeTab === "users"
              ? "border-[#5B0017] text-[#5B0017] font-medium"
              : "border-transparent text-[#525252] hover:text-[#171717]"
          }`}
        >
          User management &amp; access control
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "companies"}
          onClick={() => setActiveTab("companies")}
          className={`pb-3 -mb-px border-b-2 text-[13px] transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
            activeTab === "companies"
              ? "border-[#5B0017] text-[#5B0017] font-medium"
              : "border-transparent text-[#525252] hover:text-[#171717]"
          }`}
        >
          <span>Company entities</span>
          <span className="px-1.5 py-0.5 rounded bg-white border border-[#E5E5E5] font-mono tabular-nums text-xs text-[#525252]">
            {activeEntityCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "system"}
          onClick={() => setActiveTab("system")}
          className={`pb-3 -mb-px border-b-2 text-[13px] transition-colors whitespace-nowrap ${
            activeTab === "system"
              ? "border-[#5B0017] text-[#5B0017] font-medium"
              : "border-transparent text-[#525252] hover:text-[#171717]"
          }`}
        >
          System &amp; diagnostics
        </button>
      </div>

      {/* Tab 1: System & Diagnostics */}
      {activeTab === "system" && (
        <div className="flex flex-col gap-5">
          {/* Card 1 — Database connectivity & storage */}
          <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-[#EBF9F4] text-[#097350] flex items-center justify-center shrink-0">
                  {isCloud ? (
                    <Cloud className="w-5 h-5" strokeWidth={1.75} />
                  ) : (
                    <Database className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                    {isCloud ? "Supabase Cloud PostgreSQL" : "PostgreSQL database connectivity"}
                  </h2>
                  <p className="text-[13px] text-[#525252] truncate">
                    {isCloud
                      ? "Managed PostgreSQL 17 · Row Level Security & private asset photo storage"
                      : "Prisma ORM engine & live PostgreSQL schema on localhost"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={checkHealth}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-xs font-medium text-[#171717] transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#525252] ${loading ? "animate-spin" : ""}`} />
                <span>Test connection</span>
              </button>
            </div>

            {/* Unified 3-column inner status strip */}
            <div className="border-b border-[#F0F0F0] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#F0F0F0]">
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-[#525252]">Connection status</p>
                {healthData?.connected ? (
                  <p className="mt-1.5 inline-flex items-center gap-2 text-sm font-semibold text-[#097350]">
                    <span className="w-2 h-2 rounded-full bg-[#1BB17D] shrink-0" />
                    Active &amp; persistent
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-2 text-sm font-semibold text-[#E51227]">
                    <span className="w-2 h-2 rounded-full bg-[#E51227] shrink-0" />
                    {loading ? "Checking..." : "Disconnected"}
                  </p>
                )}
              </div>

              <div className="px-5 py-4">
                <p className="text-xs font-medium text-[#525252]">Backend engine</p>
                <p className="mt-1.5 text-sm font-semibold font-mono tabular-nums text-[#171717]">
                  {isCloud ? "Supabase PostgreSQL 17" : "PostgreSQL / Prisma"}
                </p>
              </div>

              <div className="px-5 py-4">
                <p className="text-xs font-medium text-[#525252]">Active entities</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {orderedCompanies.map((c) => (
                    <EntityBadge key={c.id} code={c.code} size="xs" showDot />
                  ))}
                  <span className="font-mono tabular-nums text-xs text-[#525252] ml-0.5">
                    ({activeEntityCount} active)
                  </span>
                </div>
              </div>
            </div>

            {/* Quiet bottom technical strip */}
            {!isCloud && healthData?.databaseUrl ? (
              <div className="px-5 py-3 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#525252]">
                <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
                  <Terminal className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                  <span className="truncate">DATABASE_URL: {healthData.databaseUrl}</span>
                </div>
                {lastCheckedAt && (
                  <span className="tabular-nums text-[#737373] shrink-0">
                    Checked {lastCheckedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
            ) : (
              <div className="px-5 py-3 bg-[#FAFAFA] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#525252]">
                <span>
                  Storage optimization{" "}
                  <strong className="font-medium text-[#171717]">Client-side WebP (max 1920px)</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Audit logging{" "}
                  <strong className="font-medium text-[#171717]">Immutable append-only history</strong>
                </span>
                {lastCheckedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Last checked{" "}
                      <strong className="font-medium text-[#171717]">
                        {lastCheckedAt.toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Card 2 — Role-based access control (RBAC) governance */}
          <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                    Role-based access control
                  </h2>
                  <p className="text-[13px] text-[#525252] truncate">
                    Database-level financial masking and entity scope enforcement
                  </p>
                </div>
              </div>

              {!isCloud && !currentUser ? (
                <RoleSelector currentRole={currentRole} onRoleChange={onRoleChange} />
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F5E9EC] text-[#5B0017] text-xs font-medium whitespace-nowrap shrink-0">
                  Enforced: {ROLE_METADATA[currentRole]?.label || currentRole}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                    <th className="py-2.5 px-5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Role
                    </th>
                    <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Inventory access
                    </th>
                    <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                      CapEx &amp; NBV visibility
                    </th>
                    <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Audit &amp; opname
                    </th>
                    <th className="py-2.5 px-5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Administration
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {RBAC_ROLES_ORDER.map((roleKey) => {
                    const perm = ROLE_PERMISSIONS[roleKey];
                    const meta = ROLE_METADATA[roleKey];

                    const inventoryLabel = perm.restrictedToOwnAssets
                      ? "Own custody only"
                      : !perm.canViewAssets
                        ? "No inventory access"
                        : perm.canCreateAssets || perm.canEditAssets
                          ? roleKey === "SUPER_ADMIN"
                            ? "All entities (Read / Write)"
                            : "Scoped entities (Read / Write)"
                          : "Scoped entities (Read)";

                    const auditLabel = perm.canReconcileStockOpname
                      ? "Full audit & reconcile"
                      : perm.canManageStockOpname
                        ? "Execute & repair"
                        : perm.canExportAssets
                          ? "Read-only reports"
                          : null;

                    const adminLabel = perm.canManageUsers
                      ? "Full system admin"
                      : null;

                    return (
                      <tr key={roleKey} className="hover:bg-[#F5F5F5]/60 transition-colors">
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${RBAC_PILL_STYLE[roleKey]}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[13px] text-[#171717] whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-[#097350] shrink-0" />
                            <span>{inventoryLabel}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[13px] whitespace-nowrap">
                          {perm.canViewFinancials ? (
                            <span className="inline-flex items-center gap-1.5 text-[#171717]">
                              <CheckCircle2 className="w-4 h-4 text-[#097350] shrink-0" />
                              <span>
                                {perm.canEditFinancials ? "Full financial access" : "Read-only valuation"}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#737373]">
                              <Minus className="w-3.5 h-3.5" />
                              <span>Masked</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-[13px] whitespace-nowrap">
                          {auditLabel ? (
                            <span className="inline-flex items-center gap-1.5 text-[#171717]">
                              <CheckCircle2 className="w-4 h-4 text-[#097350] shrink-0" />
                              <span>{auditLabel}</span>
                            </span>
                          ) : (
                            <span className="text-[#737373]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-5 text-[13px] whitespace-nowrap">
                          {adminLabel ? (
                            <span className="inline-flex items-center gap-1.5 text-[#171717]">
                              <CheckCircle2 className="w-4 h-4 text-[#097350] shrink-0" />
                              <span>{adminLabel}</span>
                            </span>
                          ) : (
                            <span className="text-[#737373]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: User Management */}
      {activeTab === "users" && (
        <UserManagement
          companies={companies}
          employees={employees}
          currentUser={currentUser}
          onRefreshMetadata={() => {
            onRefreshPendingCount?.();
            onRefreshCompanies?.();
          }}
          onReturnToLanding={onReturnToLanding}
        />
      )}

      {/* Tab 3: Company Entities */}
      {activeTab === "companies" && (
        <CompanyManagementView
          currentRole={currentRole}
          onRefreshMetadata={onRefreshCompanies}
          onReturnToLanding={onReturnToLanding}
        />
      )}
    </div>
  );
}
