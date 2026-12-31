import { UserRole, AssetDTO } from "@/shared/types";

export type NavView =
  | "management"
  | "operations"
  | "financials"
  | "audit"
  | "inventory"
  | "employees"
  | "assignments"
  | "maintenance"
  | "stock_opname"
  | "reports"
  | "audit_history"
  | "companies"
  | "users"
  | "approvals"
  | "settings"
  | "my_dashboard"
  | "my_assets"
  | "my_asset_history"
  | "profile";

export interface RolePermissions {
  canViewAssets: boolean;
  canCreateAssets: boolean;
  canEditAssets: boolean;
  canArchiveAssets: boolean;
  canAssignAssets: boolean;
  canViewFinancials: boolean;
  canEditFinancials: boolean;
  canImportAssets: boolean;
  canExportAssets: boolean;
  canViewAuditLogs: boolean;
  canManageUsers: boolean;
  canManageStockOpname: boolean;
  canReconcileStockOpname: boolean;
  canManagePhotos: boolean;
  canManageCompanies: boolean;
  canAccessSettings: boolean;
  restrictedToOwnAssets: boolean;
  canViewAllEmployees: boolean;
}

export type ActionKey = keyof RolePermissions;

/**
 * Master Role Permissions Matrix (Enterprise RBAC)
 */
export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  SUPER_ADMIN: {
    canViewAssets: true,
    canCreateAssets: true,
    canEditAssets: true,
    canArchiveAssets: true,
    canAssignAssets: true,
    canViewFinancials: true,
    canEditFinancials: true,
    canImportAssets: true,
    canExportAssets: true,
    canViewAuditLogs: true,
    canManageUsers: true,
    canManageStockOpname: true,
    canReconcileStockOpname: true,
    canManagePhotos: true,
    canManageCompanies: true,
    canAccessSettings: true,
    restrictedToOwnAssets: false,
    canViewAllEmployees: true,
  },
  MANAGEMENT: {
    canViewAssets: true,
    canCreateAssets: false,
    canEditAssets: false,
    canArchiveAssets: false,
    canAssignAssets: false,
    canViewFinancials: true, // Executive portfolio & NBV oversight
    canEditFinancials: false, // Read-only financials
    canImportAssets: false,
    canExportAssets: true,
    canViewAuditLogs: true,
    canManageUsers: false,
    canManageStockOpname: false,
    canReconcileStockOpname: false,
    canManagePhotos: false,
    canManageCompanies: false,
    canAccessSettings: false,
    restrictedToOwnAssets: false,
    canViewAllEmployees: true, // Read-only employee directory
  },
  IT_ADMIN: {
    canViewAssets: true,
    canCreateAssets: true,
    canEditAssets: true,
    canArchiveAssets: true,
    canAssignAssets: true,
    canViewFinancials: false, // Strictly masked
    canEditFinancials: false,
    canImportAssets: true,
    canExportAssets: true,
    canViewAuditLogs: true,
    canManageUsers: false,
    canManageStockOpname: true,
    canReconcileStockOpname: true,
    canManagePhotos: true,
    canManageCompanies: false,
    canAccessSettings: false,
    restrictedToOwnAssets: false,
    canViewAllEmployees: true,
  },
  FINANCE: {
    canViewAssets: true,
    canCreateAssets: false,
    canEditAssets: false, // Hardware specifications are read-only
    canArchiveAssets: false,
    canAssignAssets: false,
    canViewFinancials: true,
    canEditFinancials: true, // Can update cost, useful life, depreciation
    canImportAssets: false,
    canExportAssets: true,
    canViewAuditLogs: true,
    canManageUsers: false,
    canManageStockOpname: false,
    canReconcileStockOpname: false,
    canManagePhotos: false,
    canManageCompanies: false,
    canAccessSettings: false,
    restrictedToOwnAssets: false,
    canViewAllEmployees: false,
  },
  AUDITOR: {
    canViewAssets: false, // Cannot access general Asset Inventory; audits via Stock Opname & Audit History
    canCreateAssets: false,
    canEditAssets: false,
    canArchiveAssets: false,
    canAssignAssets: false,
    canViewFinancials: false, // Strictly masked
    canEditFinancials: false,
    canImportAssets: false,
    canExportAssets: false,
    canViewAuditLogs: true,
    canManageUsers: false,
    canManageStockOpname: true, // Stock audit reconciliation
    canReconcileStockOpname: true,
    canManagePhotos: false,
    canManageCompanies: false,
    canAccessSettings: false,
    restrictedToOwnAssets: false,
    canViewAllEmployees: false,
  },
  EMPLOYEE: {
    canViewAssets: false, // Cannot view company-wide inventory
    canCreateAssets: false,
    canEditAssets: false,
    canArchiveAssets: false,
    canAssignAssets: false,
    canViewFinancials: false,
    canEditFinancials: false,
    canImportAssets: false,
    canExportAssets: false,
    canViewAuditLogs: false,
    canManageUsers: false,
    canManageStockOpname: false,
    canReconcileStockOpname: false,
    canManagePhotos: false,
    canManageCompanies: false,
    canAccessSettings: false,
    restrictedToOwnAssets: true, // Strictly restricted to own assigned equipment
    canViewAllEmployees: false,
  },
};

/**
 * Allowed Navigation Views per Role
 */
export const ROLE_ALLOWED_VIEWS: Record<UserRole, NavView[]> = {
  SUPER_ADMIN: [
    "management",
    "operations",
    "financials",
    "audit",
    "inventory",
    "employees",
    "assignments",
    "maintenance",
    "stock_opname",
    "reports",
    "audit_history",
    "companies",
    "users",
    "approvals",
    "settings",
    "profile",
  ],
  MANAGEMENT: [
    "management",
    "operations",
    "inventory",
    "employees",
    "financials",
    "assignments",
    "maintenance",
    "stock_opname",
    "audit",
    "reports",
    "profile",
  ],
  IT_ADMIN: [
    "operations",
    "inventory",
    "employees",
    "assignments",
    "maintenance",
    "stock_opname",
    "reports",
    "profile",
  ],
  FINANCE: [
    "financials",
    "inventory",
    "maintenance",
    "reports",
    "profile",
  ],
  AUDITOR: [
    "audit",
    "stock_opname",
    "audit_history",
    "reports",
    "profile",
  ],
  EMPLOYEE: [
    "my_dashboard",
    "my_assets",
    "my_asset_history",
    "profile",
  ],
};

/**
 * Role-Specific Default Landing Page
 */
export const ROLE_DEFAULT_LANDING: Record<UserRole, NavView> = {
  SUPER_ADMIN: "management",
  MANAGEMENT: "management",
  IT_ADMIN: "operations",
  FINANCE: "financials",
  AUDITOR: "audit",
  EMPLOYEE: "my_dashboard",
};

/**
 * Role Display Configurations (Badges, Colors, Titles)
 */
export const ROLE_METADATA: Record<
  UserRole,
  { label: string; badgeClass: string; dotClass: string; description: string; landingTitle: string }
> = {
  SUPER_ADMIN: {
    label: "Super Admin",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
    dotClass: "bg-purple-500",
    description: "Full administrative access: Multi-entity governance, user management, and security",
    landingTitle: "Enterprise Management Overview",
  },
  MANAGEMENT: {
    label: "Management",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500",
    description: "Executive oversight: Cross-entity portfolio KPIs, valuations, and compliance",
    landingTitle: "Executive Management Overview",
  },
  IT_ADMIN: {
    label: "IT Admin",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    description: "IT Operations: Device lifecycle, hardware specifications, assignments, and repairs",
    landingTitle: "IT Operations Overview",
  },
  FINANCE: {
    label: "Finance",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
    description: "Financial Control: Acquisition costs, Net Book Value, and depreciation runs",
    landingTitle: "Financial Overview",
  },
  AUDITOR: {
    label: "Auditor",
    badgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
    dotClass: "bg-cyan-500",
    description: "Audit & Compliance: Physical stock opnames, reconciliation, and audit logs",
    landingTitle: "Audit & Compliance Overview",
  },
  EMPLOYEE: {
    label: "Employee",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    dotClass: "bg-slate-500",
    description: "Self-Service: My assigned hardware custody and support requests",
    landingTitle: "My Dashboard",
  },
};

/**
 * Check if a view is authorized for the given role
 */
export function isViewAllowed(role: UserRole, view: NavView): boolean {
  const allowed = ROLE_ALLOWED_VIEWS[role];
  if (!allowed) return false;
  return allowed.includes(view);
}

/**
 * Get default landing view for the given role
 */
export function getDefaultLandingView(role: UserRole): NavView {
  return ROLE_DEFAULT_LANDING[role] || "my_dashboard";
}

/**
 * Check if an action is authorized for the given role
 */
export function canPerformAction(role: UserRole, action: ActionKey): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions) return false;
  return !!permissions[action];
}

/**
 * Filter and mask asset fields according to user role permissions
 */
export function sanitizeAssetForRole(asset: any, role: UserRole): AssetDTO {
  const permissions = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.EMPLOYEE;

  // Clone object
  const sanitized = { ...asset };

  // Convert Prisma Decimals to numbers
  if (sanitized.purchaseCost !== undefined && sanitized.purchaseCost !== null) {
    sanitized.purchaseCost = Number(sanitized.purchaseCost);
  }
  if (sanitized.accumulatedDepreciation !== undefined && sanitized.accumulatedDepreciation !== null) {
    sanitized.accumulatedDepreciation = Number(sanitized.accumulatedDepreciation);
  }
  if (sanitized.netBookValue !== undefined && sanitized.netBookValue !== null) {
    sanitized.netBookValue = Number(sanitized.netBookValue);
  }

  // Mask financial data if role does not have financial view permissions
  if (!permissions.canViewFinancials) {
    delete sanitized.purchaseCost;
    delete sanitized.accumulatedDepreciation;
    delete sanitized.netBookValue;
    delete sanitized.usefulLifeMonths;
    delete sanitized.depreciationMethod;
    delete sanitized.depreciationStartDate;
  }

  // Mask or strip audit history logs according to RBAC & financial permissions
  if (!permissions.canViewAuditLogs) {
    delete sanitized.historyLogs;
  } else if (!permissions.canViewFinancials && Array.isArray(sanitized.historyLogs)) {
    const financialDiffKeys = new Set([
      "purchaseCost",
      "purchase_cost",
      "accumulatedDepreciation",
      "accumulated_depreciation",
      "netBookValue",
      "net_book_value",
      "usefulLifeMonths",
      "useful_life_months",
      "depreciationMethod",
      "depreciation_method",
      "depreciationStartDate",
      "depreciation_start_date",
    ]);
    sanitized.historyLogs = sanitized.historyLogs.map((log: any) => {
      if (!log || typeof log !== "object") return log;
      if (!log.changes || typeof log.changes !== "object" || Array.isArray(log.changes)) {
        return log;
      }
      const maskedChanges: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(log.changes)) {
        if (!financialDiffKeys.has(k)) {
          maskedChanges[k] = v;
        }
      }
      return { ...log, changes: maskedChanges };
    });
  }

  // Format photos with secure relative streaming URLs
  if (Array.isArray(sanitized.photos)) {
    sanitized.photos = sanitized.photos.map((p: any) => ({
      ...p,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
      updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
      url: `/api/assets/${sanitized.id}/photos/${p.id}`,
      thumbnailUrl: `/api/assets/${sanitized.id}/photos/${p.id}?thumb=true`,
    }));
    sanitized.primaryPhoto =
      sanitized.photos.find((p: any) => p.isPrimary) || sanitized.photos[0] || null;
  } else {
    sanitized.photos = [];
    sanitized.primaryPhoto = null;
  }

  return sanitized as AssetDTO;
}
