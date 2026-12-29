"use client";

import React from "react";
import { UserRole, CompanyDTO, UserSession } from "@/shared/types";
import RoleSelector from "./RoleSelector";
import { Menu } from "lucide-react";
import { Icon } from "@/frontend/components/ui/Icon";
import { getEntityColor } from "@/frontend/components/ui/EntityBadge";
import { ROLE_PERMISSIONS, NavView } from "@/shared/permissions";

interface TopNavProps {
  activeView: NavView;
  companies: CompanyDTO[];
  selectedCompanyId: string;
  onCompanyChange: (companyId: string) => void;
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  onAddAsset: () => void;
  onOpenImport: () => void;
  onToggleMobileSidebar: () => void;
  authenticatedUser?: UserSession | null;
  onSignOut?: () => void;
  onNavigateToProfile?: () => void;
}

const VIEW_TITLES: Record<NavView, { title: string; subtitle: string }> = {
  management: {
    title: "Enterprise Management Overview",
    subtitle: "Executive KPI dashboard, financial valuations & multi-entity breakdown",
  },
  operations: {
    title: "IT Operations Overview",
    subtitle: "Daily workflows, device readiness, quick actions & task queues",
  },
  financials: {
    title: "Financial Overview",
    subtitle: "Asset acquisition values, Net Book Value schedules & straight-line depreciation",
  },
  audit: {
    title: "Audit & Compliance Overview",
    subtitle: "Physical hardware reconciliation, serial integrity & audit compliance status",
  },
  inventory: {
    title: "Asset Inventory",
    subtitle: "Complete repository of corporate hardware and specifications",
  },
  employees: {
    title: "Employees Directory",
    subtitle: "Employee hardware custody across GMD, GMC, TEL, and RCI entities",
  },
  assignments: {
    title: "Assignments & Transfers",
    subtitle: "Immutable chronological custody log and BAST documentation",
  },
  maintenance: {
    title: "Maintenance & Diagnostics",
    subtitle: "Devices undergoing repair, diagnostics, or battery replacements",
  },
  stock_opname: {
    title: "Stock Opname Audit",
    subtitle: "Physical hardware reconciliation & QR label scanning sessions",
  },
  reports: {
    title: "Inventory & Operational Reports",
    subtitle: "Capital expenditure summaries, book value reports, and audits",
  },
  audit_history: {
    title: "System Audit Trail",
    subtitle: "Cryptographically verifiable chronological event history",
  },
  companies: {
    title: "Company Entity Governance",
    subtitle: "Multi-tenant corporate legal entities, codes, and asset distribution",
  },
  users: {
    title: "User Management & RBAC",
    subtitle: "User access control, enterprise roles, and multi-entity permissions",
  },
  approvals: {
    title: "Account Registration Approvals",
    subtitle: "Review and approve pending user registrations with zero-trust safeguards",
  },
  settings: {
    title: "System & Governance Settings",
    subtitle: "Database connection status, RBAC policies, and configuration",
  },
  my_dashboard: {
    title: "Employee Hardware Custody",
    subtitle: "Self-service overview of your assigned company equipment and IT helpdesk",
  },
  my_assets: {
    title: "My Assigned IT Equipment",
    subtitle: "Hardware checked out under your custody with physical QR verification badges",
  },
  my_asset_history: {
    title: "My Custody History",
    subtitle: "Historical handover records, equipment returns, and replacement receipts",
  },
  profile: {
    title: "My Profile & Security",
    subtitle: "Account credentials, authorized company scope, and password management",
  },
};

export default function TopNav({
  activeView,
  companies,
  selectedCompanyId,
  onCompanyChange,
  currentRole,
  onRoleChange,
  onAddAsset,
  onOpenImport,
  onToggleMobileSidebar,
  authenticatedUser,
  onSignOut,
  onNavigateToProfile,
}: TopNavProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const pageMeta = VIEW_TITLES[activeView] || {
    title: "Asset Management",
    subtitle: "Enterprise IT Hardware Operations",
  };

  // Filter visible companies based on authenticated user company permissions
  const isEmployee = currentRole === "EMPLOYEE";
  const hasAllCompanies = authenticatedUser ? !!authenticatedUser.allCompanies : currentRole === "SUPER_ADMIN" || currentRole === "MANAGEMENT";

  const allowedCompaniesList = authenticatedUser?.allowedCompanies || [];
  const visibleCompanies = hasAllCompanies
    ? companies
    : companies.filter(
        (c) =>
          allowedCompaniesList.includes(c.id) ||
          allowedCompaniesList.includes(c.code) ||
          (authenticatedUser?.companyId && c.id === authenticatedUser.companyId)
      );

  return (
    <header className="bg-white border-b border-[#E5E5E5] sticky top-0 z-20">
      <div className="px-4 xl:px-6">
        <div className="flex items-center justify-between h-14 gap-2 xl:gap-4">
          {/* Left: Mobile Menu & Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onToggleMobileSidebar}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-md text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors duration-150"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <h1 className="font-semibold text-[15px] xl:text-[18px] leading-6 text-[#171717] tracking-[-0.01em] truncate">
              {pageMeta.title}
            </h1>
          </div>

          {/* Center: Global Company Filter Switcher (Hidden for employees or non-company-scoped users) */}
          {!isEmployee && visibleCompanies.length > 0 && (
            <div className="hidden md:flex items-center bg-[#F5F5F5] p-0.5 rounded-lg border border-[#E5E5E5] gap-0.5 shrink-0">
              {hasAllCompanies && (
                <button
                  onClick={() => onCompanyChange("ALL")}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                    selectedCompanyId === "ALL"
                      ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                      : "text-[#525252] border border-transparent hover:text-[#171717]"
                  }`}
                >
                  All entities
                </button>
              )}
              {visibleCompanies.map((comp) => (
                <button
                  key={comp.id}
                  onClick={() => onCompanyChange(comp.id)}
                  className={`h-7 px-2 rounded-md text-xs font-medium transition-colors duration-150 flex items-center gap-1.5 whitespace-nowrap ${
                    selectedCompanyId === comp.id
                      ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                      : "text-[#525252] border border-transparent hover:text-[#171717]"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: getEntityColor(comp.code).dot }}
                  />
                  <span>{comp.code}</span>
                  {comp._count?.assets !== undefined && (
                    <span className="font-mono tabular-nums text-[11px] text-[#737373]">
                      {comp._count.assets}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Right: Role Switcher & Action Buttons */}
          <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
            <RoleSelector
              currentRole={currentRole}
              onRoleChange={onRoleChange}
              authenticatedUser={authenticatedUser}
              onSignOut={onSignOut}
              onNavigateToProfile={onNavigateToProfile}
            />

            {permissions.canImportAssets && (
              <button
                onClick={onOpenImport}
                className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 text-[13px] font-medium text-[#171717] bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-md transition-colors duration-150"
                title="Batch import inventory from Excel"
              >
                <Icon name="upload" size="compact" decorative className="text-[#737373]" />
                <span>Import Excel</span>
              </button>
            )}

            {permissions.canCreateAssets && (
              <button
                onClick={onAddAsset}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-[13px] font-medium text-white bg-[#5B0017] hover:bg-[#881237] active:scale-[0.98] rounded-md transition-colors duration-150 shrink-0"
              >
                <Icon name="plus" size="compact" decorative />
                <span className="hidden sm:inline">Add asset</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
