"use client";

import React from "react";
import { UserRole } from "@/types";
import { NavView, ROLE_METADATA } from "@/lib/permissions";
import {
  LayoutDashboard,
  Cpu,
  DollarSign,
  ShieldCheck,
  Package,
  Users,
  ArrowRightLeft,
  Wrench,
  QrCode,
  BarChart3,
  History,
  Building2,
  UserCog,
  UserCheck,
  Settings,
  ChevronLeft,
  ChevronRight,
  Laptop,
  User,
  Shield,
} from "lucide-react";

export type { NavView } from "@/lib/permissions";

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

interface NavGroupItem {
  id: NavView;
  label: string;
  icon: any;
  badge?: string | null;
  badgeColor?: string;
  tooltip: string;
}

interface NavGroup {
  group: string;
  items: NavGroupItem[];
}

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

  // Compute navigation groups dynamically based on current authenticated role
  const getNavGroups = (): NavGroup[] => {
    switch (currentRole) {
      case "SUPER_ADMIN":
        return [
          {
            group: "Overview Dashboards",
            items: [
              {
                id: "management",
                label: "Management Overview",
                icon: LayoutDashboard,
                tooltip: "Executive summary, financial metrics, and high-level charts",
              },
              {
                id: "operations",
                label: "IT Operations Overview",
                icon: Cpu,
                badge: attentionCount > 0 ? `${attentionCount}` : null,
                badgeColor: "bg-amber-100 text-amber-800",
                tooltip: "Daily IT workflows, quick actions, and task queues",
              },
              {
                id: "financials",
                label: "Financial Overview",
                icon: DollarSign,
                tooltip: "Asset acquisition values, Net Book Value, and depreciation runs",
              },
              {
                id: "audit",
                label: "Audit Overview",
                icon: ShieldCheck,
                tooltip: "Physical stock audit compliance, missing items, and verification status",
              },
            ],
          },
          {
            group: "Core Asset Management",
            items: [
              {
                id: "inventory",
                label: "Asset Inventory",
                icon: Package,
                tooltip: "Full asset inventory database table, search, and filters",
              },
              {
                id: "employees",
                label: "Employees",
                icon: Users,
                tooltip: "Employee directory and custody assignments across all entities",
              },
              {
                id: "assignments",
                label: "Assignments & Transfers",
                icon: ArrowRightLeft,
                tooltip: "Historical logs of all asset handovers and returns",
              },
            ],
          },
          {
            group: "Audits & Maintenance",
            items: [
              {
                id: "maintenance",
                label: "Maintenance",
                icon: Wrench,
                badge: maintenanceCount > 0 ? `${maintenanceCount}` : null,
                badgeColor: "bg-rose-100 text-rose-800",
                tooltip: "Hardware under repair or diagnostic bench",
              },
              {
                id: "stock_opname",
                label: "Stock Opname",
                icon: QrCode,
                badge: "Active",
                badgeColor: "bg-emerald-100 text-emerald-800 text-[9px]",
                tooltip: "Mobile QR scanning and physical audit reconciliation",
              },
              {
                id: "reports",
                label: "Reports",
                icon: BarChart3,
                tooltip: "Valuation, depreciation, and inventory summary exports",
              },
              {
                id: "audit_history",
                label: "Audit History",
                icon: History,
                tooltip: "Cryptographically verifiable system audit log",
              },
            ],
          },
          {
            group: "Administration & Governance",
            items: [
              {
                id: "companies",
                label: "Company Management",
                icon: Building2,
                tooltip: "Manage corporate entities: GMD, GMC, TEL, and RCI",
              },
              {
                id: "users",
                label: "User Management",
                icon: UserCog,
                tooltip: "Administer user profiles, roles, and company access",
              },
              {
                id: "approvals",
                label: "Account Approval",
                icon: UserCheck,
                badge: pendingApprovalCount > 0 ? `${pendingApprovalCount}` : null,
                badgeColor: "bg-amber-100 text-amber-800",
                tooltip: "Review and approve pending user registrations",
              },
              {
                id: "settings",
                label: "System Settings",
                icon: Settings,
                tooltip: "Database connection diagnostics and platform settings",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account details, password security, and active sessions",
              },
            ],
          },
        ];

      case "MANAGEMENT":
        return [
          {
            group: "Executive Dashboards",
            items: [
              {
                id: "management",
                label: "Management Overview",
                icon: LayoutDashboard,
                tooltip: "Executive summary, financial metrics, and high-level charts",
              },
              {
                id: "operations",
                label: "IT Operations Overview",
                icon: Cpu,
                badge: "Read-Only",
                badgeColor: "bg-slate-700 text-slate-300 text-[9px]",
                tooltip: "Operational queues and device health (read-only)",
              },
              {
                id: "financials",
                label: "Financial Overview",
                icon: DollarSign,
                tooltip: "Multi-entity capex, Net Book Value, and write-down schedules",
              },
              {
                id: "audit",
                label: "Audit Overview",
                icon: ShieldCheck,
                tooltip: "Compliance scores and physical audit reconciliation status",
              },
            ],
          },
          {
            group: "Enterprise Repositories",
            items: [
              {
                id: "inventory",
                label: "Asset Inventory",
                icon: Package,
                tooltip: "Read-only inventory database and specifications",
              },
              {
                id: "employees",
                label: "Employee Directory",
                icon: Users,
                tooltip: "Enterprise employee directory and equipment custody",
              },
              {
                id: "assignments",
                label: "Assignment Overview",
                icon: ArrowRightLeft,
                tooltip: "Custody transfer logs and documentation",
              },
            ],
          },
          {
            group: "Operations & Compliance",
            items: [
              {
                id: "maintenance",
                label: "Maintenance Overview",
                icon: Wrench,
                tooltip: "Hardware under maintenance or diagnostic bench",
              },
              {
                id: "stock_opname",
                label: "Stock Opname Overview",
                icon: QrCode,
                tooltip: "Physical stock audit logs and reconciliation overview",
              },
              {
                id: "reports",
                label: "Reports",
                icon: BarChart3,
                tooltip: "Inventory and financial valuation reports",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account profile and security settings",
              },
            ],
          },
        ];

      case "IT_ADMIN":
        return [
          {
            group: "IT Operations",
            items: [
              {
                id: "operations",
                label: "IT Operations Overview",
                icon: Cpu,
                badge: attentionCount > 0 ? `${attentionCount}` : null,
                badgeColor: "bg-amber-100 text-amber-800",
                tooltip: "Daily IT workflows, quick actions, and task queues",
              },
            ],
          },
          {
            group: "Asset Management",
            items: [
              {
                id: "inventory",
                label: "Asset Inventory",
                icon: Package,
                tooltip: "Full hardware asset inventory and specifications",
              },
              {
                id: "employees",
                label: "Employees",
                icon: Users,
                tooltip: "Employee directory and custody assignments",
              },
              {
                id: "assignments",
                label: "Assignments & Transfers",
                icon: ArrowRightLeft,
                tooltip: "Handover devices, returns, and replacement logging",
              },
            ],
          },
          {
            group: "Field Workflows",
            items: [
              {
                id: "maintenance",
                label: "Maintenance",
                icon: Wrench,
                badge: maintenanceCount > 0 ? `${maintenanceCount}` : null,
                badgeColor: "bg-rose-100 text-rose-800",
                tooltip: "Hardware repair bench and diagnostic workflows",
              },
              {
                id: "stock_opname",
                label: "Stock Opname",
                icon: QrCode,
                badge: "Active",
                badgeColor: "bg-emerald-100 text-emerald-800 text-[9px]",
                tooltip: "Physical QR scanning and stock reconciliation",
              },
              {
                id: "reports",
                label: "Operational Reports",
                icon: BarChart3,
                tooltip: "Hardware inventory and operational reports",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account profile and security settings",
              },
            ],
          },
        ];

      case "FINANCE":
        return [
          {
            group: "Financial Management",
            items: [
              {
                id: "financials",
                label: "Financial Overview",
                icon: DollarSign,
                tooltip: "Asset acquisition values, Net Book Value, and depreciation runs",
              },
            ],
          },
          {
            group: "Asset Portfolio",
            items: [
              {
                id: "inventory",
                label: "Asset Inventory",
                icon: Package,
                tooltip: "Asset inventory with financial valuations and cost editing",
              },
              {
                id: "maintenance",
                label: "Maintenance Costs",
                icon: Wrench,
                tooltip: "Hardware maintenance and repair cost logs",
              },
              {
                id: "reports",
                label: "Financial Reports",
                icon: BarChart3,
                tooltip: "Depreciation schedules and financial Excel exports",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account profile and security settings",
              },
            ],
          },
        ];

      case "AUDITOR":
        return [
          {
            group: "Audit & Compliance",
            items: [
              {
                id: "audit",
                label: "Audit Overview",
                icon: ShieldCheck,
                tooltip: "Physical stock audit compliance, missing items, and verification status",
              },
              {
                id: "stock_opname",
                label: "Stock Opname Audit",
                icon: QrCode,
                badge: "Audit",
                badgeColor: "bg-cyan-100 text-cyan-800 text-[9px]",
                tooltip: "Audit sessions and physical inventory reconciliation",
              },
              {
                id: "audit_history",
                label: "Audit History Trail",
                icon: History,
                tooltip: "Cryptographically verifiable system audit log",
              },
              {
                id: "reports",
                label: "Audit Reports",
                icon: BarChart3,
                tooltip: "Reconciliation logs and compliance exports",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account profile and security settings",
              },
            ],
          },
        ];

      case "EMPLOYEE":
      default:
        return [
          {
            group: "My Workspace",
            items: [
              {
                id: "my_dashboard",
                label: "My Dashboard",
                icon: LayoutDashboard,
                tooltip: "Personal hardware custody summary and IT support",
              },
              {
                id: "my_assets",
                label: "My Assets",
                icon: Laptop,
                tooltip: "Hardware devices currently checked out to you",
              },
              {
                id: "my_asset_history",
                label: "Custody History",
                icon: History,
                tooltip: "Handover records, returns, and replacement receipts",
              },
            ],
          },
          {
            group: "Account",
            items: [
              {
                id: "profile",
                label: "My Profile",
                icon: User,
                tooltip: "Account profile, password change, and security",
              },
            ],
          },
        ];
    }
  };

  const navGroups = getNavGroups();

  return (
    <aside
      className={`h-full min-h-0 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 transition-all duration-300 z-30 shrink-0 select-none ${
        collapsed ? "w-18" : "w-64"
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800 bg-slate-950/60">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="h-9 w-9 rounded-xl bg-brand-600 flex items-center justify-center text-white shrink-0 shadow-sm shadow-brand-500/30">
            <Package className="w-5 h-5 stroke-[2.2]" />
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <span className="font-bold text-sm text-white tracking-tight block truncate">
                IT Asset Inventory
              </span>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-brand-400 block truncate">
                GMD • GMC • TEL • RCI
              </span>
            </div>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 min-h-0 overflow-y-auto py-4 px-2 space-y-6">
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="space-y-1">
            {!collapsed && (
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.group}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onViewChange(item.id)}
                    title={collapsed ? item.label : item.tooltip}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group relative ${
                      isActive
                        ? "bg-brand-600 text-white shadow-sm shadow-brand-600/30"
                        : "text-slate-400 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                      }`}
                    />
                    {!collapsed && (
                      <span className="flex-1 text-left truncate leading-tight">
                        {item.label}
                      </span>
                    )}
                    {!collapsed && item.badge && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase shrink-0 ${
                          item.badgeColor || "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {collapsed && item.badge && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Role Indicator Footer */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/40 text-[11px] text-slate-400">
        {!collapsed ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 overflow-hidden">
              <span className={`w-2 h-2 rounded-full ${roleMeta.dotClass} shrink-0`} />
              <span className="font-semibold text-slate-200 truncate">{roleMeta.label}</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">v1.2</span>
          </div>
        ) : (
          <div className="flex justify-center" title={`Active Persona: ${roleMeta.label}`}>
            <span className={`w-2 h-2 rounded-full ${roleMeta.dotClass}`} />
          </div>
        )}
      </div>
    </aside>
  );
}
