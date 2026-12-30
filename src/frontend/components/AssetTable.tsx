"use client";

import React from "react";
import { AssetDTO, UserRole, CompanyDTO } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import {
  Search,
  Eye,
  Edit2,
  Trash2,
  UserCheck,
  AlertCircle,
  RefreshCw,
  Laptop,
  Monitor,
  Server,
  Printer,
  Wifi,
  Package,
  ChevronLeft,
  ChevronRight,
  QrCode,
} from "lucide-react";
import { TableRowsSkeleton } from "@/frontend/components/ui/Skeleton";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { Icon } from "@/frontend/components/ui/Icon";

interface AssetTableProps {
  assets: AssetDTO[];
  totalAssets: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  search: string;
  onSearchChange: (search: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (category: string) => void;
  duplicateOnly: boolean;
  onDuplicateOnlyChange: (duplicateOnly: boolean) => void;
  needsAttention?: boolean;
  onNeedsAttentionChange?: (needsAttention: boolean) => void;
  currentRole: UserRole;
  companies: CompanyDTO[];
  onViewDetails: (asset: AssetDTO) => void;
  onEditAsset: (asset: AssetDTO) => void;
  onAssignAsset: (asset: AssetDTO) => void;
  onArchiveAsset: (asset: AssetDTO) => void;
  onPrintLabel?: (asset: AssetDTO) => void;
  onPrintBatchLabels?: (assets: AssetDTO[]) => void;
  onAddAsset?: () => void;
  onOpenImport?: () => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export default function AssetTable({
  assets,
  totalAssets,
  currentPage,
  totalPages,
  onPageChange,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  duplicateOnly,
  onDuplicateOnlyChange,
  needsAttention = false,
  onNeedsAttentionChange,
  currentRole,
  onViewDetails,
  onEditAsset,
  onAssignAsset,
  onArchiveAsset,
  onPrintLabel,
  onPrintBatchLabels,
  onAddAsset,
  onOpenImport,
  loading = false,
  error = null,
  onRetry,
}: AssetTableProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "LAPTOP":
        return <Laptop className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
      case "DESKTOP":
        return <Monitor className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
      case "SERVER":
        return <Server className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
      case "PRINTER":
        return <Printer className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
      case "NETWORK_EQUIPMENT":
        return <Wifi className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
      default:
        return <Package className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "IN_USE":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-[#EEF2FC] text-[#3C61BE]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3C61BE]" />
            In use
          </span>
        );
      case "AVAILABLE":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-[#EBF9F4] text-[#097350]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D]" />
            Available
          </span>
        );
      case "MAINTENANCE":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#92400E]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" />
            Maintenance
          </span>
        );
      case "MISSING":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-[#FFEDEB] text-[#930012]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E51227]" />
            Missing
          </span>
        );
      case "DISPOSED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F5F5F5] text-[#525252]">
            Disposed
          </span>
        );
      case "ARCHIVED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F5E9EC] text-[#5A0A1B]">
            Archived
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F5F5F5] text-[#525252]">
            {status}
          </span>
        );
    }
  };

  const getConditionBadge = (condition: string) => {
    switch (condition) {
      case "EXCELLENT":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#171717]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D]" />
            Excellent
          </span>
        );
      case "GOOD":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#171717]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3C61BE]" />
            Good
          </span>
        );
      case "FAIR":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#171717]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" />
            Fair
          </span>
        );
      case "POOR":
      case "DAMAGED":
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#E51227] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E51227]" />
            {condition === "POOR" ? "Poor" : "Damaged"}
          </span>
        );
      default:
        return <span className="text-xs text-[#525252]">{condition}</span>;
    }
  };

  const formatCurrency = (val?: number | null) => {
    if (val === undefined || val === null) return "—";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const colCount = permissions.canViewFinancials ? 9 : 8;

  return (
    <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden flex flex-col">
      {/* Zone 1: Filter & Action Toolbar */}
      <div className="px-4 py-3 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-[260px] xl:w-[320px]">
          <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tag, device, model, serial, or employee..."
            className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="compact"
            value={statusFilter}
            onValueChange={onStatusFilterChange}
            aria-label="Filter by status"
            className="min-w-[130px]"
            options={[
              { value: "ALL", label: "All statuses" },
              { value: "IN_USE", label: "In use" },
              { value: "AVAILABLE", label: "Available" },
              { value: "MAINTENANCE", label: "Maintenance" },
              { value: "MISSING", label: "Missing" },
              { value: "DISPOSED", label: "Disposed" },
              { value: "ARCHIVED", label: "Archived" },
            ]}
          />

          <Select
            size="compact"
            value={categoryFilter}
            onValueChange={onCategoryFilterChange}
            aria-label="Filter by category"
            className="min-w-[140px]"
            options={[
              { value: "ALL", label: "All categories" },
              { value: "LAPTOP", label: "Laptops" },
              { value: "DESKTOP", label: "Desktops" },
              { value: "SERVER", label: "Servers" },
              { value: "MONITOR", label: "Monitors" },
              { value: "PRINTER", label: "Printers" },
              { value: "NETWORK_EQUIPMENT", label: "Networking" },
              { value: "ACCESSORY", label: "Accessories" },
              { value: "OTHER", label: "Other" },
            ]}
          />

          {onNeedsAttentionChange && (
            <button
              type="button"
              onClick={() => onNeedsAttentionChange(!needsAttention)}
              aria-pressed={needsAttention}
              className={`h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                needsAttention
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#B45309]/40"
                  : "bg-white text-[#525252] border-[#E5E5E5] hover:bg-[#F5F5F5]"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" />
              <span>Needs attention</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onDuplicateOnlyChange(!duplicateOnly)}
            aria-pressed={duplicateOnly}
            className={`h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              duplicateOnly
                ? "bg-[#FFEDEB] text-[#930012] border-[#E51227]/40"
                : "bg-white text-[#525252] border-[#E5E5E5] hover:bg-[#F5F5F5]"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#E51227]" />
            <span>Duplicate tags</span>
          </button>

          {onPrintBatchLabels && (
            <button
              type="button"
              onClick={() => onPrintBatchLabels(assets)}
              className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 border border-[#E5E5E5] bg-white text-[#171717] hover:bg-[#F5F5F5] transition-colors whitespace-nowrap"
              title="Print QR labels for all assets on this page"
            >
              <QrCode className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Print QR labels</span>
            </button>
          )}

          {permissions.canImportAssets && onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 border border-[#E5E5E5] bg-white text-[#171717] hover:bg-[#F5F5F5] transition-colors whitespace-nowrap"
              title="Batch import inventory from Excel"
            >
              <Icon name="upload" size="compact" decorative className="text-[#525252]" />
              <span>Import Excel</span>
            </button>
          )}

          {permissions.canCreateAssets && onAddAsset && (
            <button
              type="button"
              onClick={onAddAsset}
              className="h-8 px-3 rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 bg-[#5B0017] hover:bg-[#881237] text-white transition-colors whitespace-nowrap"
            >
              <Icon name="plus" size="compact" decorative />
              <span>Add asset</span>
            </button>
          )}
        </div>
      </div>

      {/* Zone 2: Dense Scannable Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
              <th className="py-2.5 pl-3.5 pr-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Asset tag
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Device &amp; specs
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Entity
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Serial number
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Status
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Condition
              </th>
              <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Assigned to
              </th>
              {permissions.canViewFinancials && (
                <th className="py-2.5 px-2.5 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                  Acquisition (IDR)
                </th>
              )}
              <th className="py-2.5 pl-2.5 pr-3.5 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F0]">
            {loading ? (
              <TableRowsSkeleton rows={8} columns={colCount} />
            ) : error ? (
              <tr>
                <td colSpan={colCount} className="py-12 text-center text-[#525252]">
                  <div className="max-w-md mx-auto p-4 text-center">
                    <AlertCircle className="w-8 h-8 mx-auto text-[#E51227] mb-2" />
                    <p className="text-sm font-semibold text-[#171717]">
                      Unable to load inventory records
                    </p>
                    <p className="text-xs text-[#930012] mt-1 mb-3">{error}</p>
                    {onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="h-8 px-3.5 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry connection</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : assets.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="py-12 text-center text-[#737373]">
                  <Package className="w-9 h-9 mx-auto text-[#D4D4D4] stroke-1" />
                  <p className="mt-2 text-sm font-semibold text-[#171717]">No assets found</p>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Try adjusting your search criteria, company filter, or add a new asset.
                  </p>
                </td>
              </tr>
            ) : (
              assets.map((asset) => (
                <tr
                  key={asset.id}
                  className={`transition-colors ${
                    asset.isDuplicateTag
                      ? "bg-[#FFEDEB]/35 hover:bg-[#FFEDEB]/55"
                      : "hover:bg-[#F5F5F5]/70"
                  }`}
                >
                  <td className="py-3 pl-3.5 pr-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-num tabular-nums text-xs font-semibold text-[#171717]">
                        {asset.assetTag}
                      </span>
                      {asset.isDuplicateTag && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FFEDEB] text-[#930012]"
                          title="Duplicate asset tag flagged for review"
                        >
                          Duplicate
                        </span>
                      )}
                    </div>
                    {asset.laptopCode && (
                      <span className="text-[11px] font-mono font-num text-[#737373] block mt-0.5">
                        {asset.laptopCode}
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-2.5">
                    <div className="flex items-center gap-2 min-w-[165px]">
                      {asset.primaryPhoto?.thumbnailUrl ? (
                        <button
                          type="button"
                          onClick={() => onViewDetails(asset)}
                          className="shrink-0 rounded-md overflow-hidden border border-[#E5E5E5] hover:border-[#5B0017] transition-colors"
                          title="View details and photos"
                        >
                          <img
                            src={asset.primaryPhoto.thumbnailUrl}
                            alt={asset.assetName}
                            className="w-8 h-8 object-cover"
                            loading="lazy"
                          />
                        </button>
                      ) : (
                        <div className="w-8 h-8 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-center shrink-0">
                          {getCategoryIcon(asset.category)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewDetails(asset)}
                          className="text-xs font-semibold text-[#171717] hover:text-[#5B0017] transition-colors text-left block truncate max-w-[195px] 2xl:max-w-[280px]"
                        >
                          {asset.assetName}
                        </button>
                        <span className="text-[11px] text-[#737373] block truncate max-w-[195px] 2xl:max-w-[280px]">
                          {asset.model} · {asset.cpu} · {asset.ram}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    <EntityBadge code={asset.company?.code} size="xs" />
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    {asset.serialNumber ? (
                      <span className="font-mono font-num tabular-nums text-xs text-[#525252] block">
                        {asset.serialNumber}
                      </span>
                    ) : (
                      <span className="text-[11px] italic text-[#737373] px-1.5 py-0.5 bg-[#F5F5F5] rounded">
                        Unrecorded S/N
                      </span>
                    )}
                    {asset.macAddress && (
                      <span className="font-mono font-num tabular-nums text-[11px] text-[#737373] block mt-0.5">
                        MAC: {asset.macAddress}
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">{getStatusBadge(asset.status)}</td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    {getConditionBadge(asset.physicalCondition)}
                  </td>

                  <td className="py-3 px-2.5 max-w-[140px] 2xl:max-w-[200px]">
                    {asset.assignedEmployee ? (
                      <div>
                        <span className="text-xs font-medium text-[#171717] block truncate">
                          {asset.assignedEmployee.name}
                        </span>
                        <span className="text-[11px] text-[#737373] block truncate">
                          {asset.location}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-xs text-[#525252] block">Storage pool</span>
                        <span className="text-[11px] text-[#737373] block truncate">
                          {asset.location}
                        </span>
                      </div>
                    )}
                  </td>

                  {permissions.canViewFinancials && (
                    <td className="py-3 px-2.5 text-right whitespace-nowrap">
                      <span className="font-mono font-num tabular-nums text-xs font-medium text-[#171717] block">
                        {formatCurrency(asset.purchaseCost)}
                      </span>
                      {asset.netBookValue !== undefined && (
                        <span className="font-mono font-num tabular-nums text-[11px] text-[#737373] block">
                          NBV: {formatCurrency(asset.netBookValue)}
                        </span>
                      )}
                    </td>
                  )}

                  <td className="py-3 pl-2.5 pr-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() => onViewDetails(asset)}
                        className="w-6 h-6 inline-flex items-center justify-center rounded text-[#525252] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                        title="View full specifications & timeline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {onPrintLabel && (
                        <button
                          type="button"
                          onClick={() => onPrintLabel(asset)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded text-[#525252] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                          title="Print QR label"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {permissions.canAssignAssets && !asset.isArchived && (
                        <button
                          type="button"
                          onClick={() => onAssignAsset(asset)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded text-[#525252] hover:text-[#097350] hover:bg-[#EBF9F4] transition-colors"
                          title="Assign, return, or transfer asset"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {(permissions.canEditAssets || permissions.canEditFinancials) && (
                        <button
                          type="button"
                          onClick={() => onEditAsset(asset)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded text-[#525252] hover:text-[#5B0017] hover:bg-[#F5E9EC] transition-colors"
                          title="Edit asset details"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {permissions.canArchiveAssets && !asset.isArchived && (
                        <button
                          type="button"
                          onClick={() => onArchiveAsset(asset)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded text-[#737373] hover:text-[#E51227] hover:bg-[#FFEDEB] transition-colors"
                          title="Archive asset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Zone 3: Pagination Footer */}
      <div className="px-4 py-3 border-t border-[#E5E5E5] bg-white flex items-center justify-between text-xs text-[#525252]">
        <div className="font-mono font-num tabular-nums">
          Showing <span className="font-semibold text-[#171717]">{assets.length}</span> of{" "}
          <span className="font-semibold text-[#171717]">{totalAssets}</span> assets
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1 || loading}
            className="w-8 h-8 inline-flex items-center justify-center bg-white border border-[#E5E5E5] rounded-md text-[#171717] hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono font-num tabular-nums font-medium text-[#171717] px-1">
            Page {currentPage} of {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages || loading}
            className="w-8 h-8 inline-flex items-center justify-center bg-white border border-[#E5E5E5] rounded-md text-[#171717] hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
