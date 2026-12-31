"use client";

import React, { useState, useEffect } from "react";
import { UserRole } from "@/shared/types";
import { NavView, ROLE_METADATA } from "@/shared/permissions";
import {
  Cpu,
  Package,
  Users,
  Wrench,
  QrCode,
  BarChart3,
  Building2,
  UserCog,
  UserCheck,
  Laptop,
  ShieldCheck,
} from "lucide-react";
import { Icon, type RcIconName } from "@/frontend/components/ui/Icon";

export type { NavView } from "@/shared/permissions";

interface SidebarProps {
  currentRole: UserRole;
  activeView: NavView;
  onViewChange: (view: NavView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  attentionCount?: number;
  maintenanceCount?: number;
  pendingApprovalCount?: number;
}

type BadgeKey = "attention" | "maintenance" | "approvals";

interface NavMeta {
  label: string;
  icon?: any;
  rcIcon?: RcIconName;
  tooltip: string;
}

type NavSpecItem =
  | NavView
  | {
      id: NavView;
      label?: string;
      tooltip?: string;
      badgeKey?: BadgeKey;
    };

interface NavGroupSpec {
  group: string;
  items: NavSpecItem[];
}

const NAV_CATALOG: Record<NavView, NavMeta> = {
  management: {
    label: "Management Overview",
    rcIcon: "layout-dashboard",
    tooltip: "Executive summary, financial metrics, and high-level charts",
  },
  operations: {
    label: "IT Operations Overview",
    icon: Cpu,
    tooltip: "Daily IT workflows, quick actions, and task queues",
  },
  financials: {
    label: "Financial Overview",
    rcIcon: "receipt",
    tooltip: "Asset acquisition values, Net Book Value, and depreciation runs",
  },
  audit: {
    label: "Audit Overview",
    icon: ShieldCheck,
    tooltip: "Physical stock audit compliance, missing items, and verification status",
  },
  inventory: {
    label: "Asset Inventory",
    icon: Package,
    tooltip: "Full asset inventory database table, search, and filters",
  },
  employees: {
    label: "Employees",
    icon: Users,
    tooltip: "Employee directory and custody assignments across all entities",
  },
  assignments: {
    label: "Assignments & Transfers",
    rcIcon: "arrow-left-right",
    tooltip: "Historical logs of all asset handovers and returns",
  },
  maintenance: {
    label: "Maintenance",
    icon: Wrench,
    tooltip: "Hardware under repair or diagnostic bench",
  },
  stock_opname: {
    label: "Stock Opname",
    icon: QrCode,
    tooltip: "Mobile QR scanning and physical audit reconciliation",
  },
  reports: {
    label: "Reports",
    icon: BarChart3,
    tooltip: "Valuation, depreciation, and inventory summary exports",
  },
  audit_history: {
    label: "Audit History",
    rcIcon: "history",
    tooltip: "Cryptographically verifiable system audit log",
  },
  companies: {
    label: "Company Management",
    icon: Building2,
    tooltip: "Manage corporate entities: GMD, GMC, TEL, and RCI",
  },
  users: {
    label: "User Management",
    icon: UserCog,
    tooltip: "Administer user profiles, roles, and company access",
  },
  approvals: {
    label: "Account Approval",
    icon: UserCheck,
    tooltip: "Review and approve pending user registrations",
  },
  settings: {
    label: "System Settings",
    rcIcon: "settings",
    tooltip: "Database connection diagnostics and platform settings",
  },
  my_dashboard: {
    label: "My Dashboard",
    rcIcon: "layout-dashboard",
    tooltip: "Personal hardware custody summary and IT support",
  },
  my_assets: {
    label: "My Assets",
    icon: Laptop,
    tooltip: "Hardware devices currently checked out to you",
  },
  my_asset_history: {
    label: "Custody History",
    rcIcon: "history",
    tooltip: "Handover records, returns, and replacement receipts",
  },
  profile: {
    label: "My Profile",
    rcIcon: "user",
    tooltip: "Account profile and security settings",
  },
};

const ROLE_NAV_SPECS: Record<UserRole, NavGroupSpec[]> = {
  SUPER_ADMIN: [
    {
      group: "Overview dashboards",
      items: [
        "management",
        { id: "operations", badgeKey: "attention" },
        "financials",
        "audit",
      ],
    },
    {
      group: "Core asset management",
      items: ["inventory", "employees", "assignments"],
    },
    {
      group: "Audits & maintenance",
      items: [
        { id: "maintenance", badgeKey: "maintenance" },
        "stock_opname",
        "reports",
        "audit_history",
      ],
    },
    {
      group: "Administration",
      items: [
        "companies",
        "users",
        { id: "approvals", badgeKey: "approvals" },
        "settings",
      ],
    },
    { group: "Account", items: ["profile"] },
  ],
  MANAGEMENT: [
    {
      group: "Executive dashboards",
      items: [
        "management",
        { id: "operations", tooltip: "Operational queues and device health (read-only)" },
        { id: "financials", tooltip: "Multi-entity CapEx, Net Book Value, and write-down schedules" },
        { id: "audit", tooltip: "Compliance scores and physical audit reconciliation status" },
      ],
    },
    {
      group: "Enterprise repositories",
      items: [
        { id: "inventory", tooltip: "Read-only inventory database and specifications" },
        { id: "employees", label: "Employee Directory", tooltip: "Enterprise employee directory and equipment custody" },
        { id: "assignments", label: "Assignment Overview", tooltip: "Custody transfer logs and documentation" },
      ],
    },
    {
      group: "Operations & compliance",
      items: [
        { id: "maintenance", label: "Maintenance Overview", tooltip: "Hardware under maintenance or diagnostic bench" },
        { id: "stock_opname", label: "Stock Opname Overview", tooltip: "Physical stock audit logs and reconciliation overview" },
        { id: "reports", tooltip: "Inventory and financial valuation reports" },
      ],
    },
    { group: "Account", items: ["profile"] },
  ],
  IT_ADMIN: [
    {
      group: "IT operations",
      items: [{ id: "operations", badgeKey: "attention" }],
    },
    {
      group: "Asset management",
      items: [
        { id: "inventory", tooltip: "Full hardware asset inventory and specifications" },
        { id: "employees", tooltip: "Employee directory and custody assignments" },
        { id: "assignments", tooltip: "Handover devices, returns, and replacement logging" },
      ],
    },
    {
      group: "Field workflows",
      items: [
        { id: "maintenance", badgeKey: "maintenance", tooltip: "Hardware repair bench and diagnostic workflows" },
        { id: "stock_opname", tooltip: "Physical QR scanning and stock reconciliation" },
        { id: "reports", label: "Operational Reports", tooltip: "Hardware inventory and operational reports" },
      ],
    },
    { group: "Account", items: ["profile"] },
  ],
  FINANCE: [
    { group: "Financial management", items: ["financials"] },
    {
      group: "Asset portfolio",
      items: [
        { id: "inventory", tooltip: "Asset inventory with financial valuations and cost editing" },
        { id: "maintenance", label: "Maintenance Costs", tooltip: "Hardware maintenance and repair cost logs" },
        { id: "reports", label: "Financial Reports", tooltip: "Depreciation schedules and financial Excel exports" },
      ],
    },
    { group: "Account", items: ["profile"] },
  ],
  AUDITOR: [
    {
      group: "Audit & compliance",
      items: [
        "audit",
        { id: "stock_opname", label: "Stock Opname Audit", tooltip: "Audit sessions and physical inventory reconciliation" },
        { id: "audit_history", label: "Audit History Trail" },
        { id: "reports", label: "Audit Reports", tooltip: "Reconciliation logs and compliance exports" },
      ],
    },
    { group: "Account", items: ["profile"] },
  ],
  EMPLOYEE: [
    {
      group: "My workspace",
      items: ["my_dashboard", "my_assets", "my_asset_history"],
    },
    { group: "Account", items: ["profile"] },
  ],
};

export default function Sidebar({
  currentRole,
  activeView,
  onViewChange,
  collapsed,
  onToggleCollapse,
  attentionCount = 0,
  maintenanceCount = 0,
  pendingApprovalCount = 0,
}: SidebarProps) {
  const roleMeta = ROLE_METADATA[currentRole] || ROLE_METADATA.EMPLOYEE;
  const badgeCounts: Record<BadgeKey, number> = {
    attention: attentionCount,
    maintenance: maintenanceCount,
    approvals: pendingApprovalCount,
  };
  const navGroups = ROLE_NAV_SPECS[currentRole] || ROLE_NAV_SPECS.EMPLOYEE;
  const [tooltipState, setTooltipState] = useState<{
    label: string;
    badge?: string | null;
    shortcut?: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!collapsed) {
      setTooltipState(null);
    }
  }, [collapsed]);

  const showTooltip = (
    el: HTMLElement,
    label: string,
    badge?: string | null,
    shortcut?: string
  ) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setTooltipState({
      label,
      badge,
      shortcut,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideTooltip = () => setTooltipState(null);

  return (
    <aside
      className={`bg-[#F5F5F5] text-[#525252] flex flex-col border-r border-[#E5E5E5] transition-[width] duration-150 z-30 shrink-0 select-none ${
        collapsed ? "w-16" : "w-[276px]"
      }`}
    >
      {/* Brand Header */}
      <div
        className={`h-14 flex items-center border-b border-[#E5E5E5] ${
          collapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        {!collapsed && (
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-8 w-8 rounded-lg bg-[#5B0017] flex items-center justify-center text-white shrink-0">
              <Package className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <span className="font-semibold text-[14px] leading-5 text-[#171717] tracking-tight truncate">
              IT Asset Management
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          onMouseEnter={(e) => showTooltip(e.currentTarget, "Expand sidebar", null, "⌘B")}
          onMouseLeave={hideTooltip}
          onFocus={(e) => showTooltip(e.currentTarget, "Expand sidebar", null, "⌘B")}
          onBlur={hideTooltip}
          className={`${
            collapsed ? "w-9 h-9" : "w-7 h-7"
          } flex items-center justify-center rounded-md text-[#525252] hover:text-[#171717] hover:bg-white active:bg-[#EAEAEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B0017]/30 transition-colors duration-150 shrink-0`}
          title={collapsed ? undefined : "Collapse sidebar (⌘B)"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <Icon name="chevron-right" size="md" decorative />
          ) : (
            <Icon name="chevron-left" size="md" decorative />
          )}
        </button>
      </div>

      {/* Navigation Groups */}
      <div
        onScroll={hideTooltip}
        className={`flex-1 overflow-y-auto overflow-x-hidden ${
          collapsed ? "px-2 py-3 space-y-3" : "p-3 space-y-4"
        }`}
      >
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="space-y-0.5">
            {collapsed ? (
              gIdx > 0 && <div className="mx-2 my-1 border-t border-[#E5E5E5]" />
            ) : (
              <p className="px-3 py-1 text-xs font-medium text-[#525252]">
                {group.group}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((entry) => {
                const spec = typeof entry === "string" ? { id: entry } : entry;
                const meta = NAV_CATALOG[spec.id];
                const label = spec.label ?? meta.label;
                const tooltip = spec.tooltip ?? meta.tooltip;
                const count = spec.badgeKey ? badgeCounts[spec.badgeKey] : 0;
                const badge = count > 0 ? `${count}` : null;
                const LucideIcon = meta.icon;
                const isActive = activeView === spec.id;
                const iconClass = `transition-colors duration-150 ${
                  isActive ? "text-[#5B0017]" : "text-[#737373] group-hover:text-[#171717]"
                }`;

                return (
                  <button
                    type="button"
                    key={spec.id}
                    onClick={() => onViewChange(spec.id)}
                    onMouseEnter={(e) => showTooltip(e.currentTarget, label, badge)}
                    onMouseLeave={hideTooltip}
                    onFocus={(e) => showTooltip(e.currentTarget, label, badge)}
                    onBlur={hideTooltip}
                    title={collapsed ? undefined : tooltip}
                    aria-label={collapsed ? (badge ? `${label} (${badge})` : label) : undefined}
                    className={`${
                      collapsed
                        ? "w-10 h-10 mx-auto px-0 flex items-center justify-center"
                        : "w-full px-3 py-2 flex items-center gap-2.5"
                    } rounded-md text-[13px] leading-[18px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B0017]/30 group relative ${
                      isActive
                        ? "bg-[#F5E9EC] text-[#5B0017] font-medium active:bg-[#EBD5DB]"
                        : "text-[#525252] font-normal hover:text-[#171717] hover:bg-white active:bg-[#EAEAEA]"
                    }`}
                  >
                    {meta.rcIcon ? (
                      <Icon name={meta.rcIcon} size="md" decorative className={iconClass} />
                    ) : (
                      LucideIcon && (
                        <LucideIcon
                          className={`w-4 h-4 shrink-0 ${iconClass}`}
                          strokeWidth={1.75}
                        />
                      )
                    )}
                    {!collapsed && (
                      <span className="flex-1 text-left truncate leading-tight">
                        {label}
                      </span>
                    )}
                    {!collapsed && badge && (
                      <span
                        className={`font-mono tabular-nums text-xs font-medium px-1.5 py-0.5 rounded-full bg-white border border-[#E5E5E5] shrink-0 ${
                          isActive ? "text-[#5B0017]" : "text-[#525252]"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                    {collapsed && badge && (
                      <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E51227]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Role Indicator Footer */}
      <div
        className={`${
          collapsed ? "px-2" : "px-4"
        } py-3 border-t border-[#E5E5E5] text-xs text-[#525252]`}
      >
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#171717] truncate">{roleMeta.label}</span>
            <span className="text-xs text-[#737373] font-mono tabular-nums">v1.2</span>
          </div>
        ) : (
          <div className="flex justify-center" title={`Active Persona: ${roleMeta.label}`}>
            <span className="text-[11px] font-mono font-medium text-[#525252]">v1.2</span>
          </div>
        )}
      </div>

      {/* Collapsed Floating Tooltip */}
      {collapsed && tooltipState && (
        <div
          role="tooltip"
          style={{ top: tooltipState.top, left: tooltipState.left }}
          className="fixed z-50 -translate-y-1/2 pointer-events-none bg-[#171717] text-white text-xs font-medium px-2.5 py-1.5 rounded-md shadow-sm whitespace-nowrap flex items-center gap-2"
        >
          <span>{tooltipState.label}</span>
          {tooltipState.badge && (
            <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full bg-white/15 text-white">
              {tooltipState.badge}
            </span>
          )}
          {tooltipState.shortcut && (
            <kbd className="font-mono text-[10px] text-white/75 bg-white/10 px-1 py-0.5 rounded">
              {tooltipState.shortcut}
            </kbd>
          )}
        </div>
      )}
    </aside>
  );
}
