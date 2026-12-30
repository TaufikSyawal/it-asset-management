"use client";

import React from "react";
import AssetTable from "@/frontend/components/AssetTable";
import { AssetDTO, UserRole, CompanyDTO } from "@/shared/types";

interface AssetInventoryViewProps {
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

export default function AssetInventoryView(props: AssetInventoryViewProps) {
  return (
    <div className="flex flex-col gap-5">
      <AssetTable {...props} />
    </div>
  );
}
