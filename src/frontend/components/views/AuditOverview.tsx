"use client";

import React from "react";
import { UserRole, AssetDTO, CompanyDTO, DashboardStats } from "@/shared/types";
import { ROLE_PERMISSIONS, isViewAllowed } from "@/shared/permissions";
import AccessDeniedView from "./AccessDeniedView";
import { QrCode } from "lucide-react";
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
import { CHART_COLORS, ChartTooltip } from "@/frontend/components/charts/ChartPrimitives";
import { computeAuditIntegrityScore, computeEntityVerificationRate } from "@/shared/audit";
import { sortByEntityOrder } from "@/shared/format";

interface AuditOverviewProps {
  assets: AssetDTO[];
  stats: DashboardStats | any;
  loading?: boolean;
  currentRole: UserRole;
  companies: CompanyDTO[];
  onNavigateToStockOpname: () => void;
  onNavigateToAuditHistory?: () => void;
  onReturnToLanding?: () => void;
}

function getFindingPillStyle(flag: string): string {
  switch (flag) {
    case "Duplicate tag":
    case "Missing":
    case "DAMAGED":
      return "bg-[#FFEDEB] text-[#930012]";
    case "Missing S/N":
    case "POOR":
      return "bg-[#FEF3C7] text-[#92400E]";
    case "Maintenance":
      return "bg-[#EEF2FC] text-[#3C61BE]";
    default:
      return "bg-[#F5F5F5] text-[#525252]";
  }
}

export default function AuditOverview({
  assets,
  stats,
  loading = false,
  currentRole,
  companies,
  onNavigateToStockOpname,
  onNavigateToAuditHistory,
  onReturnToLanding,
}: AuditOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];

  if (!isViewAllowed(currentRole, "audit")) {
    return (
      <AccessDeniedView
        requestedModule="Audit & Compliance Overview"
        currentRole={currentRole}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  if (loading) {
    return <OverviewSkeleton variant="with-table" />;
  }

  const totalAssets = assets.length > 0 ? assets.length : stats?.totalAssets || stats?.total || 0;
  const missingSerials = assets.filter((a) => !a.serialNumber).length;
  const verifiedSerialsTotal = Math.max(0, totalAssets - missingSerials);
  const verifiedPct = totalAssets > 0 ? ((verifiedSerialsTotal / totalAssets) * 100).toFixed(1) : "0.0";
  const missingPct = totalAssets > 0 ? ((missingSerials / totalAssets) * 100).toFixed(1) : "0.0";

  const duplicateTags = assets.filter((a) => a.isDuplicateTag).length;
  const inMaintenance = assets.filter((a) => a.status === "MAINTENANCE").length;
  const missingAssets = assets.filter((a) => a.status === "MISSING").length;
  const missingOrDisposed = assets.filter(
    (a) => a.status === "MISSING" || a.status === "DISPOSED"
  ).length;
  const poorOrDamaged = assets.filter(
    (a) => a.physicalCondition === "POOR" || a.physicalCondition === "DAMAGED"
  ).length;

  const integrityScore = computeAuditIntegrityScore({
    totalAssets,
    missingSerials,
    duplicateTags,
    missingAssets,
  });

  const orderedCompanies = sortByEntityOrder(companies);
  const entityAuditData = orderedCompanies.map((comp) => {
    const compAssets = assets.filter(
      (a) => a.companyId === comp.id || a.company?.id === comp.id
    );
    const compMissingSerials = compAssets.filter((a) => !a.serialNumber).length;
    const compDuplicates = compAssets.filter((a) => a.isDuplicateTag).length;
    const verifiedSerials = Math.max(0, compAssets.length - compMissingSerials);
    const compScore = computeEntityVerificationRate(compAssets.length, verifiedSerials);

    return {
      id: comp.id,
      code: comp.code,
      name: comp.name,
      total: compAssets.length,
      verifiedSerials,
      missingSerials: compMissingSerials,
      duplicates: compDuplicates,
      score: compScore,
    };
  });

  const findingsChartData = [
    { label: "Missing serials", count: missingSerials, color: CHART_COLORS.amber },
    { label: "Poor or damaged", count: poorOrDamaged, color: CHART_COLORS.orange },
    { label: "In maintenance", count: inMaintenance, color: CHART_COLORS.blue },
    { label: "Missing / disposed", count: missingOrDisposed, color: CHART_COLORS.crimson },
    { label: "Duplicate tags", count: duplicateTags, color: CHART_COLORS.crimson },
  ];

  const totalFindings =
    missingSerials + poorOrDamaged + inMaintenance + missingOrDisposed + duplicateTags;

  const flaggedAssets = assets.filter(
    (a) =>
      !a.serialNumber ||
      a.isDuplicateTag ||
      a.status === "MAINTENANCE" ||
      a.status === "MISSING" ||
      a.status === "DISPOSED" ||
      a.physicalCondition === "POOR" ||
      a.physicalCondition === "DAMAGED"
  );

  const getAssetFlags = (a: AssetDTO): string[] => {
    const flags: string[] = [];
    if (!a.serialNumber) flags.push("Missing S/N");
    if (a.isDuplicateTag) flags.push("Duplicate tag");
    if (a.status === "MAINTENANCE") flags.push("Maintenance");
    if (a.status === "MISSING") flags.push("Missing");
    if (a.status === "DISPOSED") flags.push("Disposed");
    if (a.physicalCondition === "POOR" || a.physicalCondition === "DAMAGED") {
      flags.push(a.physicalCondition);
    }
    return flags;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-[#525252]">
          {totalAssets} assets scoped across {companies.length} entities
        </span>

        <div className="flex items-center gap-2">
          {onNavigateToAuditHistory && isViewAllowed(currentRole, "audit_history") && (
            <button
              type="button"
              onClick={onNavigateToAuditHistory}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <Icon name="history" size="compact" decorative className="text-[#525252]" />
              <span>Audit history</span>
            </button>
          )}

          {permissions.canManageStockOpname && (
            <button
              type="button"
              onClick={onNavigateToStockOpname}
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] active:scale-[0.98] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <QrCode className="w-4 h-4" strokeWidth={1.75} />
              <span>Start stock opname</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. 4-Column Compliance KPI Cards */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Data integrity score</dt>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#171717]">
                {integrityScore !== null ? `${integrityScore}%` : "—"}
              </dd>
              <span className="text-xs text-[#737373] font-mono tabular-nums">Target 98%</span>
            </div>
            <div className="w-full bg-[#F5F5F5] rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-[#5B0017] h-1.5 rounded-full"
                style={{ width: `${integrityScore ?? 0}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Verified serials</dt>
          <div>
            <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#097350]">
              {verifiedSerialsTotal}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {verifiedPct}% of {totalAssets} assets matched
            </span>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Missing serials</dt>
          <div>
            <dd
              className={`text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums ${
                missingSerials > 0 ? "text-[#B45309]" : "text-[#171717]"
              }`}
            >
              {missingSerials}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {missingPct}% awaiting physical scan
            </span>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Duplicate asset tags</dt>
          <div>
            <dd
              className={`text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums ${
                duplicateTags > 0 ? "text-[#E51227]" : "text-[#171717]"
              }`}
            >
              {duplicateTags}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {flaggedAssets.length} total flagged assets
            </span>
          </div>
        </div>
      </dl>

      {/* 3. Audit Recharts Analytics: 6 cols + 6 cols */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Serial verification by entity
            </h2>
            <div className="flex items-center gap-3 text-xs font-medium text-[#525252]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[#097350]" />
                <span>Verified</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[#D97706]" />
                <span>Missing</span>
              </span>
            </div>
          </div>

          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={entityAuditData}
                barGap={6}
                margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="code"
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#171717", fontSize: 12, fontWeight: 500 }}
                />
                <YAxis
                  allowDecimals={false}
                  width={36}
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#737373", fontSize: 12, fontFamily: '"IBM Plex Sans", sans-serif' }}
                />
                <Tooltip
                  cursor={{ fill: "#F5F5F5" }}
                  content={<ChartTooltip valueFormatter={(v) => `${v} assets`} />}
                />
                <Bar
                  dataKey="verifiedSerials"
                  name="Verified S/N"
                  fill={CHART_COLORS.forest}
                  radius={[4, 4, 0, 0]}
                  barSize={24}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="missingSerials"
                  name="Missing S/N"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                  barSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Audit findings breakdown
            </h2>
            {totalFindings === 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#EBF9F4] text-[#097350] text-xs font-medium">
                Clear
              </span>
            ) : (
              <span className="text-xs font-mono tabular-nums text-[#737373]">
                {totalFindings} findings
              </span>
            )}
          </div>

          {totalFindings === 0 ? (
            <div className="min-h-[210px] rounded-lg border border-[#F0F0F0] bg-[#F5F5F5]/60 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#EBF9F4] text-[#097350] flex items-center justify-center shrink-0">
                  <Icon name="circle-check" size="lg" decorative />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#171717]">All audit checks passed</p>
                  <p className="text-xs text-[#525252] mt-1 leading-relaxed">
                    {totalAssets > 0
                      ? `All ${totalAssets} assets across ${companies.length} entities have verified serials, unique tags, and healthy status.`
                      : "No open discrepancies in the current scope."}
                  </p>
                </div>
              </div>

              <div className="pt-3.5 border-t border-[#E5E5E5] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
                {[
                  "Serial numbers",
                  "Unique asset tags",
                  "Hardware condition",
                  "Maintenance bench",
                  "Custody status",
                ].map((check) => (
                  <div key={check} className="flex items-center gap-1.5 text-xs text-[#525252]">
                    <Icon name="check" size="xs" decorative className="text-[#097350]" />
                    <span>{check}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={findingsChartData}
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
                    width={126}
                    axisLine={{ stroke: "#E5E5E5" }}
                    tickLine={false}
                    tick={{ fill: "#525252", fontSize: 13 }}
                  />
                  <Tooltip
                    cursor={{ fill: "#F5F5F5" }}
                    content={<ChartTooltip valueFormatter={(v) => `${v} items`} />}
                  />
                  <Bar
                    dataKey="count"
                    name="Findings"
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                    isAnimationActive={false}
                  >
                    {findingsChartData.map((entry, idx) => (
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
          )}
        </div>
      </div>

      {/* 4. 4 Separate Entity Verification Cards (clean, no redundant progress bar) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {entityAuditData.map((comp) => (
          <div
            key={comp.id}
            className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <EntityBadge code={comp.code} size="sm" />
              {comp.score !== null ? (
                <span className="text-sm font-semibold font-mono tabular-nums text-[#097350]">
                  {comp.score}% verified
                </span>
              ) : (
                <span className="text-xs font-medium text-[#737373]">No assets</span>
              )}
            </div>

            <div className="flex flex-col gap-1 text-[13px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#525252]">Missing serials</span>
                <span
                  className={`font-semibold font-mono tabular-nums ${
                    comp.missingSerials > 0 ? "text-[#B45309]" : "text-[#737373]"
                  }`}
                >
                  {comp.missingSerials}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#525252]">Duplicate tags</span>
                <span
                  className={`font-semibold font-mono tabular-nums ${
                    comp.duplicates > 0 ? "text-[#E51227]" : "text-[#737373]"
                  }`}
                >
                  {comp.duplicates}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 5. Flagged Assets Watchlist Table */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
          <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            Flagged assets watchlist
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#737373]">
            {flaggedAssets.length} flagged assets
          </span>
        </div>

        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#F5F5F5] border-b border-[#E5E5E5] sticky top-0 z-10">
              <tr>
                <th className="py-3 pl-4 pr-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Asset tag
                </th>
                <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Device
                </th>
                <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Entity
                </th>
                <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Serial number
                </th>
                <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Condition
                </th>
                <th className="py-3 pl-2 pr-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Findings
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {flaggedAssets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[#737373]">
                    No flagged assets in current view
                  </td>
                </tr>
              ) : (
                flaggedAssets.map((a) => {
                  const flags = getAssetFlags(a);
                  return (
                    <tr key={a.id} className="hover:bg-[#F5F5F5] transition-colors duration-150">
                      <td className="py-3 pl-4 pr-2 text-sm font-semibold font-mono tabular-nums text-[#171717] whitespace-nowrap">
                        {a.assetTag}
                      </td>
                      <td className="py-3 px-2 text-[13px] text-[#171717] max-w-[220px] truncate">
                        {a.assetName}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <EntityBadge code={a.company?.code} size="xs" />
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        {a.serialNumber ? (
                          <span className="text-[13px] font-semibold font-mono tabular-nums text-[#525252]">
                            {a.serialNumber}
                          </span>
                        ) : (
                          <span className="text-[13px] text-[#B45309]">Not recorded</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-[13px] text-[#525252] whitespace-nowrap">
                        {a.physicalCondition}
                      </td>
                      <td className="py-3 pl-2 pr-4">
                        <div className="flex flex-wrap gap-1.5">
                          {flags.map((flag) => (
                            <span
                              key={flag}
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getFindingPillStyle(
                                flag
                              )}`}
                            >
                              {flag}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
