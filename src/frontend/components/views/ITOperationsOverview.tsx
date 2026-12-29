"use client";

import React from "react";
import { UserRole, AssetDTO } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { UserCheck, CornerDownLeft, QrCode } from "lucide-react";
import { Icon } from "@/frontend/components/ui/Icon";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LabelList,
} from "recharts";
import { OverviewSkeleton } from "@/frontend/components/ui/Skeleton";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import {
  CHART_COLORS,
  CONDITION_COLORS,
  ChartTooltip,
  normalizeConditionMap,
} from "@/frontend/components/charts/ChartPrimitives";

interface ITOperationsOverviewProps {
  stats: any;
  loading?: boolean;
  currentRole: UserRole;
  selectedCompanyName: string;
  onAddAsset: () => void;
  onOpenImport: () => void;
  onAssignAsset: (actionType: "ASSIGN" | "TRANSFER" | "RETURN" | "REPLACEMENT", asset?: AssetDTO) => void;
  onNavigateToInventory: (filter?: {
    status?: string;
    duplicateOnly?: boolean;
    needsAttention?: boolean;
    category?: string;
  }) => void;
  onNavigateToMaintenance: () => void;
  onNavigateToStockOpname: () => void;
  onViewAssetDetails: (assetId: string) => void;
}

const ACTION_BADGE_STYLES: Record<string, string> = {
  ASSIGN: "bg-[#EEF2FC] text-[#3C61BE]",
  TRANSFER: "bg-[#F5E9EC] text-[#5A0A1B]",
  RETURN: "bg-[#EBF9F4] text-[#097350]",
  REPLACEMENT: "bg-[#FEF3C7] text-[#92400E]",
};

export default function ITOperationsOverview({
  stats,
  loading = false,
  currentRole,
  onOpenImport,
  onAssignAsset,
  onNavigateToInventory,
  onNavigateToMaintenance,
  onNavigateToStockOpname,
  onViewAssetDetails,
}: ITOperationsOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];

  if (loading) {
    return <OverviewSkeleton />;
  }

  const safeStats = stats || {
    inUse: 0,
    available: 0,
    maintenance: 0,
    missing: 0,
    missingSerials: 0,
    duplicateTags: 0,
    requiringAttention: 0,
    byCondition: {},
    recentAssignments: [],
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("id-ID", {
      month: "short",
      day: "numeric",
    });
  };

  const recentList: any[] = safeStats.recentAssignments || [];
  const assignmentsCount = recentList.filter((a) => a.actionType === "ASSIGN").length;
  const transfersCount = recentList.filter((a) => a.actionType === "TRANSFER").length;
  const returnsCount = recentList.filter((a) => a.actionType === "RETURN").length;
  const replacementsCount = recentList.filter((a) => a.actionType === "REPLACEMENT").length;

  const conditionMap = normalizeConditionMap(safeStats.byCondition);
  const poorOrDamaged = (conditionMap.POOR || 0) + (conditionMap.DAMAGED || 0);

  const conditionChartData = [
    { label: "Excellent", count: conditionMap.EXCELLENT || 0, color: CONDITION_COLORS.EXCELLENT },
    { label: "Good", count: conditionMap.GOOD || 0, color: CONDITION_COLORS.GOOD },
    { label: "Fair", count: conditionMap.FAIR || 0, color: CONDITION_COLORS.FAIR },
    { label: "Poor", count: conditionMap.POOR || 0, color: CONDITION_COLORS.POOR },
    { label: "Damaged", count: conditionMap.DAMAGED || 0, color: CONDITION_COLORS.DAMAGED },
  ];

  const handoverMixData = [
    { label: "Assign", count: assignmentsCount, color: CHART_COLORS.blue },
    { label: "Transfer", count: transfersCount, color: CHART_COLORS.burgundy },
    { label: "Return", count: returnsCount, color: CHART_COLORS.forest },
    { label: "Replacement", count: replacementsCount, color: CHART_COLORS.amber },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Quiet Workflow Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canAssignAssets && (
            <button
              type="button"
              onClick={() => onAssignAsset("ASSIGN")}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <UserCheck className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Assign device</span>
            </button>
          )}

          {permissions.canAssignAssets && (
            <button
              type="button"
              onClick={() => onAssignAsset("TRANSFER")}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Icon name="arrow-left-right" size="md" decorative className="text-[#525252]" />
              <span>Transfer custody</span>
            </button>
          )}

          {permissions.canAssignAssets && (
            <button
              type="button"
              onClick={() => onAssignAsset("RETURN")}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <CornerDownLeft className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Return to pool</span>
            </button>
          )}

          {permissions.canImportAssets && (
            <button
              type="button"
              onClick={onOpenImport}
              className="xl:hidden h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Icon name="upload" size="md" decorative className="text-[#525252]" />
              <span>Import Excel</span>
            </button>
          )}

          {permissions.canManageStockOpname && (
            <button
              type="button"
              onClick={onNavigateToStockOpname}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <QrCode className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Start stock opname</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Unified 5-Tile KPI Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigateToInventory({ status: "AVAILABLE" })}
          className="p-5 text-left hover:bg-[#F5F5F5] transition-colors duration-150 flex flex-col gap-2"
        >
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Ready to deploy</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#097350]">
            {safeStats.available}
          </dd>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToInventory({ status: "IN_USE" })}
          className="p-5 text-left hover:bg-[#F5F5F5] transition-colors duration-150 flex flex-col gap-2"
        >
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">In use</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#171717]">
            {safeStats.inUse}
          </dd>
        </button>

        <button
          type="button"
          onClick={onNavigateToMaintenance}
          className="p-5 text-left hover:bg-[#F5F5F5] transition-colors duration-150 flex flex-col gap-2"
        >
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Maintenance bench</dt>
          <dd
            className={`text-[28px] leading-[34px] font-semibold font-mono tabular-nums ${
              (safeStats.maintenance || 0) > 0 ? "text-[#B45309]" : "text-[#171717]"
            }`}
          >
            {safeStats.maintenance}
          </dd>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToInventory({ needsAttention: true })}
          className="p-5 text-left hover:bg-[#F5F5F5] transition-colors duration-150 flex flex-col gap-2"
        >
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Missing serials</dt>
          <dd
            className={`text-[28px] leading-[34px] font-semibold font-mono tabular-nums ${
              (safeStats.missingSerials || 0) > 0 ? "text-[#B45309]" : "text-[#171717]"
            }`}
          >
            {safeStats.missingSerials}
          </dd>
        </button>

        <button
          type="button"
          onClick={() => onNavigateToInventory({ duplicateOnly: true })}
          className="p-5 text-left hover:bg-[#F5F5F5] transition-colors duration-150 flex flex-col gap-2"
        >
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Duplicate tags</dt>
          <dd
            className={`text-[28px] leading-[34px] font-semibold font-mono tabular-nums ${
              (safeStats.duplicateTags || 0) > 0 ? "text-[#E51227]" : "text-[#171717]"
            }`}
          >
            {safeStats.duplicateTags}
          </dd>
        </button>
      </dl>

      {/* 3. Operational Recharts Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Fleet physical condition
            </h2>
            {poorOrDamaged > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#737373]">
                {poorOrDamaged} poor or damaged
              </span>
            )}
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={conditionChartData}
                layout="vertical"
                margin={{ top: 8, right: 36, left: 4, bottom: 4 }}
              >
                <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#737373", fontSize: 11, fontFamily: '"IBM Plex Sans", sans-serif' }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={84}
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#525252", fontSize: 13 }}
                />
                <Tooltip
                  cursor={{ fill: "#F5F5F5" }}
                  content={<ChartTooltip valueFormatter={(v) => `${v} units`} />}
                />
                <Bar
                  dataKey="count"
                  name="Assets"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  isAnimationActive={false}
                >
                  {conditionChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="right"
                    style={{
                      fill: "#171717",
                      fontSize: 13,
                      fontWeight: 600,
                      fontFamily: '"IBM Plex Sans", sans-serif',
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Recent handover mix
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#737373]">
              {recentList.length} handovers
            </span>
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={handoverMixData}
                margin={{ top: 24, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#525252", fontSize: 12, fontWeight: 500 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={36}
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#737373", fontSize: 11, fontFamily: '"IBM Plex Sans", sans-serif' }}
                />
                <Tooltip
                  cursor={{ fill: "#F5F5F5" }}
                  content={<ChartTooltip valueFormatter={(v) => `${v} events`} />}
                />
                <Bar
                  dataKey="count"
                  name="Handovers"
                  radius={[4, 4, 0, 0]}
                  barSize={40}
                  isAnimationActive={false}
                >
                  {handoverMixData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    style={{
                      fill: "#171717",
                      fontSize: 13,
                      fontWeight: 600,
                      fontFamily: '"IBM Plex Sans", sans-serif',
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4. Operational Feed Table (7) & Task Queue (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-lg border border-[#E5E5E5] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Recent handover log
            </h2>
            <button
              type="button"
              onClick={() => onNavigateToInventory({ status: "ALL" })}
              className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
            >
              View inventory
            </button>
          </div>

          {recentList.length === 0 ? (
            <p className="text-center py-10 text-xs text-[#737373]">No recent activity recorded</p>
          ) : (
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F5F5F5] border-b border-[#E5E5E5] sticky top-0 z-10">
                  <tr>
                    <th className="py-3 pl-4 pr-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Asset tag
                    </th>
                    <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Device name
                    </th>
                    <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Entity
                    </th>
                    <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Action
                    </th>
                    <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Employee
                    </th>
                    <th className="py-3 pl-2 pr-4 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {recentList.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => item.asset?.id && onViewAssetDetails(item.asset.id)}
                      className="hover:bg-[#F5F5F5] transition-colors duration-150 cursor-pointer"
                    >
                      <td className="py-3 pl-4 pr-2 text-sm font-semibold font-mono tabular-nums text-[#171717] whitespace-nowrap">
                        {item.asset?.assetTag || "—"}
                      </td>
                      <td className="py-3 px-2 text-[13px] text-[#171717] max-w-[180px] truncate">
                        {item.asset?.assetName || "—"}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <EntityBadge code={item.asset?.company?.code} size="xs" />
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                            ACTION_BADGE_STYLES[item.actionType] || "bg-[#F5F5F5] text-[#525252]"
                          }`}
                        >
                          {item.actionType}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-[13px] text-[#525252] whitespace-nowrap">
                        {item.employee ? item.employee.name : "Storage pool"}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right text-[13px] font-mono tabular-nums text-[#737373] whitespace-nowrap">
                        {formatDate(item.assignedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-lg border border-[#E5E5E5] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Operational task queue
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#737373]">
              {safeStats.requiringAttention || 0} items
            </span>
          </div>

          {(safeStats.requiringAttention || 0) === 0 ? (
            <div className="px-5 py-6 flex items-center gap-2.5 text-[13px] text-[#525252]">
              <Icon name="circle-check" size="md" decorative className="text-[#097350]" />
              <span>No pending diagnostics, duplicate tags, or audit flags.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F0F0] flex-1">
              {(safeStats.duplicateTags || 0) > 0 && (
                <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#171717] truncate">
                    Duplicate tag verification
                  </span>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#E51227]">
                      {safeStats.duplicateTags}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateToInventory({ duplicateOnly: true })}
                      className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              )}

              {(safeStats.maintenance || 0) > 0 && (
                <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#171717] truncate">
                    Hardware in maintenance bench
                  </span>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#B45309]">
                      {safeStats.maintenance}
                    </span>
                    <button
                      type="button"
                      onClick={onNavigateToMaintenance}
                      className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                    >
                      Open bench
                    </button>
                  </div>
                </div>
              )}

              {(safeStats.missingSerials || 0) > 0 && (
                <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#171717] truncate">
                    Unrecorded serial numbers
                  </span>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#B45309]">
                      {safeStats.missingSerials}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateToInventory({ needsAttention: true })}
                      className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              )}

              {(safeStats.missing || 0) > 0 && (
                <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#171717] truncate">Missing hardware</span>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#E51227]">
                      {safeStats.missing}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateToInventory({ status: "MISSING" })}
                      className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              )}

              {poorOrDamaged > 0 && (
                <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#171717] truncate">
                    Poor or damaged hardware
                  </span>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-sm font-semibold font-mono tabular-nums text-[#C2410C]">
                      {poorOrDamaged}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateToInventory({ needsAttention: true })}
                      className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                    >
                      Review
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
