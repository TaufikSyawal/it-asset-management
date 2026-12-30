"use client";

import React from "react";
import { UserRole } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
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
  PieChart,
  Pie,
  LabelList,
} from "recharts";
import { OverviewSkeleton } from "@/frontend/components/ui/Skeleton";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { sortByEntityOrder } from "@/shared/format";
import {
  CHART_COLORS,
  CONDITION_COLORS,
  ENTITY_COLORS,
  ENTITY_PALETTE,
  ChartTooltip,
  formatFullIDR,
  getCategoryColor,
  normalizeConditionMap,
} from "@/frontend/components/charts/ChartPrimitives";

interface ManagementOverviewProps {
  stats: any;
  loading?: boolean;
  currentRole: UserRole;
  selectedCompanyName: string;
  onNavigateToInventory: (filter?: {
    status?: string;
    duplicateOnly?: boolean;
    needsAttention?: boolean;
    category?: string;
  }) => void;
  onNavigateToMaintenance: () => void;
}

export default function ManagementOverview({
  stats,
  loading = false,
  currentRole,
  onNavigateToInventory,
  onNavigateToMaintenance,
}: ManagementOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];

  if (loading) {
    return <OverviewSkeleton />;
  }

  const safeStats = stats || {
    total: 0,
    inUse: 0,
    available: 0,
    maintenance: 0,
    missing: 0,
    disposed: 0,
    duplicateTags: 0,
    missingSerials: 0,
    requiringAttention: 0,
    totalAttentionIssues: 0,
    utilizationRate: 0,
    byCompany: [],
    byCategory: [],
    byCondition: {},
    totalPurchaseCost: null,
    totalNetBookValue: null,
  };

  const total = safeStats.total || 0;
  const inUse = safeStats.inUse || 0;
  const available = safeStats.available || 0;
  const maintenance = safeStats.maintenance || 0;
  const missing = safeStats.missing || 0;
  const disposed = safeStats.disposed || 0;
  const duplicateTags = safeStats.duplicateTags || 0;
  const missingSerials = safeStats.missingSerials || 0;
  const requiringAttention = safeStats.requiringAttention || 0;
  const utilizationRate =
    safeStats.utilizationRate || (total > 0 ? Math.round((inUse / total) * 100) : 0);

  const conditionMap = normalizeConditionMap(safeStats.byCondition);
  const poorOrDamaged = (conditionMap.POOR || 0) + (conditionMap.DAMAGED || 0);

  const companyData = sortByEntityOrder(safeStats.byCompany || []).map((c: any, idx: number) => ({
    code: c.code,
    name: c.name || c.code,
    count: Number(c.count) || 0,
    percentage: Number(c.percentage) || 0,
    color: ENTITY_COLORS[c.code] || ENTITY_PALETTE[idx % ENTITY_PALETTE.length],
  }));

  const categoryChartData = [...(safeStats.byCategory || [])]
    .sort((a: any, b: any) => (b.count || 0) - (a.count || 0))
    .map((c: any) => ({
      rawCategory: c.category,
      label: String(c.category || "")
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (m) => m.toUpperCase()),
      count: Number(c.count) || 0,
      percentage: Number(c.percentage) || 0,
    }));

  const statusChartData = [
    { label: "In use", count: inUse, color: CHART_COLORS.blue, filter: "IN_USE" },
    { label: "Available", count: available, color: CHART_COLORS.forest, filter: "AVAILABLE" },
    { label: "Maintenance", count: maintenance, color: CHART_COLORS.amber, filter: "MAINTENANCE" },
    { label: "Missing", count: missing, color: CHART_COLORS.crimson, filter: "MISSING" },
    { label: "Disposed", count: disposed, color: "#A3A3A3", filter: "DISPOSED" },
  ];

  const conditionChartData = [
    { label: "Excellent", count: conditionMap.EXCELLENT || 0, color: CONDITION_COLORS.EXCELLENT },
    { label: "Good", count: conditionMap.GOOD || 0, color: CONDITION_COLORS.GOOD },
    { label: "Fair", count: conditionMap.FAIR || 0, color: CONDITION_COLORS.FAIR },
    { label: "Poor", count: conditionMap.POOR || 0, color: CONDITION_COLORS.POOR },
    { label: "Damaged", count: conditionMap.DAMAGED || 0, color: CONDITION_COLORS.DAMAGED },
  ];

  const capex = Number(safeStats.totalPurchaseCost) || 0;
  const nbv = Number(safeStats.totalNetBookValue) || 0;
  const depreciationWriteDown = Math.max(0, capex - nbv);
  const residualPct = capex > 0 ? ((nbv / capex) * 100).toFixed(1) : "0.0";
  const residualWidthPct = capex > 0 ? Math.min(100, Math.round((nbv / capex) * 100)) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Asymmetric Primary Row: Fleet Summary (7) + Capital Valuation (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          className={`${
            permissions.canViewFinancials ? "lg:col-span-7" : "lg:col-span-12"
          } bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-5`}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Fleet summary
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#EBF9F4] text-[#097350] text-xs font-mono font-medium tabular-nums shrink-0">
              {utilizationRate}% deployed
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToInventory({ status: "ALL" })}
            className="text-left group flex items-baseline gap-3 self-start"
          >
            <span className="text-[36px] leading-[42px] tracking-[-0.02em] font-semibold font-mono tabular-nums text-[#171717] group-hover:text-[#5B0017] transition-colors duration-150">
              {total}
            </span>
            <span className="text-[13px] text-[#525252]">Total tracked assets</span>
          </button>

          <dl className="pt-4 border-t border-[#F0F0F0] grid grid-cols-3 sm:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => onNavigateToInventory({ status: "IN_USE" })}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">In use</dt>
              <dd className="mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums text-[#3C61BE]">
                {inUse}
              </dd>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToInventory({ status: "AVAILABLE" })}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">Available</dt>
              <dd className="mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums text-[#097350]">
                {available}
              </dd>
            </button>

            <button
              type="button"
              onClick={onNavigateToMaintenance}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">Maintenance</dt>
              <dd
                className={`mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums ${
                  maintenance > 0 ? "text-[#B45309]" : "text-[#171717]"
                }`}
              >
                {maintenance}
              </dd>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToInventory({ status: "MISSING" })}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">Missing</dt>
              <dd
                className={`mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums ${
                  missing > 0 ? "text-[#E51227]" : "text-[#171717]"
                }`}
              >
                {missing}
              </dd>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToInventory({ status: "DISPOSED" })}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">Disposed</dt>
              <dd className="mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums text-[#737373]">
                {disposed}
              </dd>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToInventory({ needsAttention: true })}
              className="text-left hover:bg-[#F5F5F5] rounded-md p-2 -m-2 transition-colors duration-150"
            >
              <dt className="text-xs font-semibold text-[#171717]">Attention</dt>
              <dd
                className={`mt-1 text-[20px] leading-[26px] font-semibold font-mono tabular-nums ${
                  requiringAttention > 0 ? "text-[#E51227]" : "text-[#171717]"
                }`}
              >
                {requiringAttention}
              </dd>
            </button>
          </dl>
        </div>

        {permissions.canViewFinancials && (
          <div className="lg:col-span-5 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Capital valuation
            </h2>

            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-[#525252]">Acquisition cost</span>
                <span className="text-[20px] leading-[26px] font-semibold font-mono tabular-nums text-[#171717]">
                  {safeStats.totalPurchaseCost !== null ? formatFullIDR(safeStats.totalPurchaseCost) : "—"}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-[#525252]">Net book value</span>
                <span className="text-[20px] leading-[26px] font-semibold font-mono tabular-nums text-[#5B0017]">
                  {safeStats.totalNetBookValue !== null ? formatFullIDR(safeStats.totalNetBookValue) : "—"}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-[#525252]">Accumulated depreciation</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#737373]">
                  {safeStats.totalPurchaseCost !== null ? formatFullIDR(depreciationWriteDown) : "—"}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0F0F0] flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#525252]">Book value retention</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#5B0017]">
                  {capex > 0 ? `${residualPct}%` : "—"}
                </span>
              </div>
              <div className="w-full bg-[#F5F5F5] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[#5B0017] h-2 rounded-full transition-[width] duration-200"
                  style={{ width: `${residualWidthPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Primary Recharts Analytics: Hardware by Category (7) + Distribution by Entity (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Hardware by category
            </h2>
          </div>

          {categoryChartData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-[#737373]">
              No hardware registered in this scope
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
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
                    width={118}
                    axisLine={{ stroke: "#E5E5E5" }}
                    tickLine={false}
                    tick={{ fill: "#525252", fontSize: 12 }}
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
                    onClick={(data: any) => {
                      if (data?.rawCategory) {
                        onNavigateToInventory({ category: data.rawCategory });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {categoryChartData.map((entry: any, idx: number) => (
                      <Cell
                        key={idx}
                        fill={getCategoryColor(entry.rawCategory)}
                      />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="right"
                      style={{
                        fill: "#525252",
                        fontSize: 11,
                        fontWeight: 500,
                        fontFamily: '"IBM Plex Sans", sans-serif',
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            Distribution by entity
          </h2>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
            <div className="w-44 h-44 shrink-0 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={companyData.filter((c: any) => c.count > 0)}
                    dataKey="count"
                    nameKey="code"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={78}
                    paddingAngle={2}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {companyData
                      .filter((c: any) => c.count > 0)
                      .map((entry: any) => (
                        <Cell key={entry.code} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip
                    content={
                      <ChartTooltip
                        valueFormatter={(v) =>
                          `${v} (${total > 0 ? Math.round((v / total) * 100) : 0}%)`
                        }
                      />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[22px] leading-[26px] font-semibold font-mono tabular-nums text-[#171717]">
                  {total}
                </span>
                <span className="text-xs text-[#737373]">Assets</span>
              </div>
            </div>

            <div className="w-full flex-1 divide-y divide-[#F0F0F0]">
              {companyData.map((c: any) => (
                <div key={c.code} className="py-2 flex items-center justify-between text-xs">
                  <EntityBadge code={c.code} size="sm" />
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="text-sm font-semibold text-[#171717]">{c.count}</span>
                    <span className="text-xs text-[#737373] w-10 text-right">{c.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Secondary Recharts Analytics: Asset Status (6) + Physical Condition (6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            Asset status distribution
          </h2>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={statusChartData}
                margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#525252", fontSize: 12 }}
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
                  content={<ChartTooltip valueFormatter={(v) => `${v} assets`} />}
                />
                <Bar
                  dataKey="count"
                  name="Assets"
                  radius={[4, 4, 0, 0]}
                  barSize={30}
                  isAnimationActive={false}
                  onClick={(data: any) => {
                    if (data?.filter) {
                      onNavigateToInventory({ status: data.filter });
                    }
                  }}
                  className="cursor-pointer"
                >
                  {statusChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Physical condition breakdown
            </h2>
            {poorOrDamaged > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#737373]">
                {poorOrDamaged} poor or damaged
              </span>
            )}
          </div>

          <div className="h-[220px] w-full">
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
                  width={76}
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#525252", fontSize: 12 }}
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
                      fill: "#525252",
                      fontSize: 11,
                      fontWeight: 500,
                      fontFamily: '"IBM Plex Sans", sans-serif',
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4. Attention Queue */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
          <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            Attention queue
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#737373]">
            {requiringAttention} assets
          </span>
        </div>

        {requiringAttention === 0 ? (
          <div className="px-5 py-4 flex items-center gap-2.5 text-[13px] text-[#525252]">
            <Icon name="circle-check" size="md" decorative className="text-[#097350]" />
            <span>No duplicate tags, missing serial numbers, or maintenance flags in this scope.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F0F0]">
            {maintenance > 0 && (
              <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-4">
                <span className="text-sm text-[#171717]">Hardware in maintenance</span>
                <div className="flex items-center gap-6 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-[#B45309]">
                    {maintenance}
                  </span>
                  <button
                    type="button"
                    onClick={onNavigateToMaintenance}
                    className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                  >
                    View maintenance
                  </button>
                </div>
              </div>
            )}

            {duplicateTags > 0 && (
              <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-4">
                <span className="text-sm text-[#171717]">Duplicate asset tags</span>
                <div className="flex items-center gap-6 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-[#E51227]">
                    {duplicateTags}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToInventory({ duplicateOnly: true })}
                    className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                  >
                    Review duplicates
                  </button>
                </div>
              </div>
            )}

            {missingSerials > 0 && (
              <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-4">
                <span className="text-sm text-[#171717]">Missing serial numbers</span>
                <div className="flex items-center gap-6 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-[#B45309]">
                    {missingSerials}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToInventory({ needsAttention: true })}
                    className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                  >
                    Update serials
                  </button>
                </div>
              </div>
            )}

            {missing > 0 && (
              <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-4">
                <span className="text-sm text-[#171717]">Missing assets</span>
                <div className="flex items-center gap-6 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-[#E51227]">
                    {missing}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToInventory({ status: "MISSING" })}
                    className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                  >
                    Inspect missing
                  </button>
                </div>
              </div>
            )}

            {poorOrDamaged > 0 && (
              <div className="px-5 py-3 hover:bg-[#F5F5F5] transition-colors duration-150 flex items-center justify-between gap-4">
                <span className="text-sm text-[#171717]">Poor or damaged hardware</span>
                <div className="flex items-center gap-6 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-[#C2410C]">
                    {poorOrDamaged}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToInventory({ needsAttention: true })}
                    className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
                  >
                    Review condition
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
