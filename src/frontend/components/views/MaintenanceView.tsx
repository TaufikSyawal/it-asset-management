"use client";

import React, { useState } from "react";
import { AssetDTO, UserRole } from "@/shared/types";
import {
  CheckCircle2,
  Eye,
  Search,
  Plus,
  CornerDownLeft,
  LayoutGrid,
  Table as TableIcon,
} from "lucide-react";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";

interface MaintenanceViewProps {
  assets: AssetDTO[];
  currentRole: UserRole;
  onViewDetails: (asset: AssetDTO) => void;
  onAssignAsset: (asset: AssetDTO) => void;
  onSendToMaintenance: () => void;
  onRefresh: () => void;
}

function getConditionPill(condition: string) {
  switch (condition) {
    case "DAMAGED":
      return { bg: "bg-[#FFEDEB] text-[#930012]", dot: "bg-[#E51227]", label: "Damaged" };
    case "POOR":
      return { bg: "bg-[#FFEDEB] text-[#930012]", dot: "bg-[#C2410C]", label: "Poor" };
    case "FAIR":
      return { bg: "bg-[#FEF3C7] text-[#92400E]", dot: "bg-[#B45309]", label: "Fair" };
    case "GOOD":
      return { bg: "bg-[#EEF2FC] text-[#3C61BE]", dot: "bg-[#3C61BE]", label: "Good" };
    case "EXCELLENT":
      return { bg: "bg-[#EBF9F4] text-[#097350]", dot: "bg-[#1BB17D]", label: "Excellent" };
    default:
      return { bg: "bg-[#F5F5F5] text-[#525252]", dot: "bg-[#737373]", label: condition };
  }
}

export default function MaintenanceView({
  assets,
  currentRole,
  onViewDetails,
  onAssignAsset,
  onSendToMaintenance,
}: MaintenanceViewProps) {
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");
  const permissions = ROLE_PERMISSIONS[currentRole];

  const allBenchAssets = assets.filter((a) => a.status === "MAINTENANCE");

  const entityCodes = Array.from(
    new Set(allBenchAssets.map((a) => a.company?.code).filter((c): c is string => Boolean(c)))
  ).sort();

  const poorCount = allBenchAssets.filter((a) => a.physicalCondition === "POOR").length;
  const damagedCount = allBenchAssets.filter((a) => a.physicalCondition === "DAMAGED").length;
  const fairOrBetterCount = allBenchAssets.filter(
    (a) =>
      a.physicalCondition === "FAIR" ||
      a.physicalCondition === "GOOD" ||
      a.physicalCondition === "EXCELLENT"
  ).length;

  const maintenanceAssets = allBenchAssets.filter((a) => {
    if (entityFilter !== "ALL" && a.company?.code !== entityFilter) return false;
    if (conditionFilter !== "ALL" && a.physicalCondition !== conditionFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (a.assetTag || "").toLowerCase().includes(q) ||
      (a.assetName || "").toLowerCase().includes(q) ||
      (a.notes || "").toLowerCase().includes(q) ||
      (a.model || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Unified 4-Tile KPI Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">On repair bench</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#B45309]">
            {allBenchAssets.length}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Poor condition</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#C2410C]">
            {poorCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Damaged hardware</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#E51227]">
            {damagedCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Fair / routine service</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#097350]">
            {fairOrBetterCount}
          </dd>
        </div>
      </dl>

      {/* 2. Clean Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-[280px]">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search repair bench by tag, device, model, or notes..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
            />
          </div>

          <Select
            size="compact"
            value={entityFilter}
            onValueChange={setEntityFilter}
            aria-label="Filter by entity"
            className="min-w-[130px]"
            options={[
              { value: "ALL", label: "All entities" },
              ...entityCodes.map((code) => ({ value: code, label: code })),
            ]}
          />

          <Select
            size="compact"
            value={conditionFilter}
            onValueChange={setConditionFilter}
            aria-label="Filter by condition"
            className="min-w-[140px]"
            options={[
              { value: "ALL", label: "All conditions" },
              { value: "FAIR", label: "Fair" },
              { value: "POOR", label: "Poor" },
              { value: "DAMAGED", label: "Damaged" },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-mono font-num tabular-nums text-[#525252]">
            {maintenanceAssets.length} {maintenanceAssets.length === 1 ? "device" : "devices"} on
            bench
          </span>

          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5">
            <button
              type="button"
              onClick={() => setViewMode("GRID")}
              aria-pressed={viewMode === "GRID"}
              className={`h-7 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === "GRID"
                  ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                  : "text-[#525252] hover:text-[#171717]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABLE")}
              aria-pressed={viewMode === "TABLE"}
              className={`h-7 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === "TABLE"
                  ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                  : "text-[#525252] hover:text-[#171717]"
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>

          {permissions.canAssignAssets && (
            <button
              type="button"
              onClick={onSendToMaintenance}
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Send device to repair</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Maintenance Bench Content */}
      {maintenanceAssets.length === 0 ? (
        <div className="bg-white rounded-lg border border-[#E5E5E5] p-12 text-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-[#097350] mx-auto stroke-1" />
          <h3 className="text-sm font-semibold text-[#171717]">No assets under maintenance</h3>
          <p className="text-xs text-[#737373]">
            {search || entityFilter !== "ALL" || conditionFilter !== "ALL"
              ? "No maintenance records match your active filters."
              : "All registered hardware is currently deployed in custody or available in storage."}
          </p>
        </div>
      ) : viewMode === "TABLE" ? (
        <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252]">Asset tag</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Device</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Entity</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Condition</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">
                    Diagnostic &amp; repair notes
                  </th>
                  <th className="py-2.5 pl-3 pr-4 text-right text-xs font-medium text-[#525252]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {maintenanceAssets.map((asset) => {
                  const cond = getConditionPill(asset.physicalCondition);
                  return (
                    <tr key={asset.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                      <td className="py-3 pl-4 pr-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#F5E9EC] text-[#5B0017] font-mono font-num tabular-nums text-xs font-medium">
                          {asset.assetTag}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[13px] font-semibold text-[#171717]">
                          {asset.assetName}
                        </div>
                        <div className="text-xs text-[#737373]">
                          {asset.model} · {asset.category.toLowerCase().replace(/_/g, " ")} ·{" "}
                          {asset.location}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <EntityBadge code={asset.company?.code} size="xs" />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${cond.bg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cond.dot}`} />
                          {cond.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#525252] max-w-md">
                        {asset.notes || "Device sent for routine inspection and servicing."}
                      </td>
                      <td className="py-3 pl-3 pr-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onViewDetails(asset)}
                            className="text-xs font-medium text-[#525252] hover:text-[#171717]"
                          >
                            Inspect
                          </button>
                          {permissions.canAssignAssets && (
                            <button
                              type="button"
                              onClick={() => onAssignAsset(asset)}
                              className="h-8 px-3 rounded-md bg-[#097350] hover:bg-[#075c40] text-white text-xs font-medium transition-colors"
                            >
                              Clear &amp; return
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {maintenanceAssets.map((asset) => {
            const cond = getConditionPill(asset.physicalCondition);
            return (
              <article
                key={asset.id}
                className="bg-white p-5 rounded-lg border border-[#E5E5E5] hover:border-[#D4D4D4] transition-colors flex flex-col justify-between gap-4 h-full"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-[#F5E9EC] text-[#5B0017] font-mono font-num tabular-nums text-xs font-medium shrink-0">
                        {asset.assetTag}
                      </span>
                      <EntityBadge code={asset.company?.code} size="xs" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${cond.bg}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cond.dot}`} />
                      {cond.label}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[15px] leading-[22px] font-semibold text-[#171717] truncate">
                      {asset.assetName}
                    </h3>
                    <p className="text-xs text-[#737373] mt-0.5 truncate capitalize">
                      {asset.model} · {asset.category.toLowerCase().replace(/_/g, " ")} ·{" "}
                      {asset.location}
                    </p>
                  </div>

                  <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md p-3 flex flex-col gap-1">
                    <span className="text-xs font-medium text-[#525252]">
                      Diagnostic &amp; repair notes
                    </span>
                    <p className="text-[13px] text-[#171717] leading-snug line-clamp-2">
                      {asset.notes || "Device sent for routine inspection and servicing."}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[#F0F0F0] pt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onViewDetails(asset)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] hover:text-[#171717] transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect</span>
                  </button>

                  {permissions.canAssignAssets && (
                    <button
                      type="button"
                      onClick={() => onAssignAsset(asset)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#097350] hover:bg-[#075c40] text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      <span>Clear &amp; return</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
