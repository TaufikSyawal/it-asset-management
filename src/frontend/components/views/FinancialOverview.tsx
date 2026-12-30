"use client";

import React, { useState } from "react";
import { UserRole, AssetDTO, CompanyDTO, DashboardStats } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import AccessDeniedView from "./AccessDeniedView";
import { FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { OverviewSkeleton } from "@/frontend/components/ui/Skeleton";
import { sanitizeExcelRows, sortByEntityOrder } from "@/shared/format";
import { calculateMonthlyDepreciation } from "@/shared/depreciation";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge, getEntityColor } from "@/frontend/components/ui/EntityBadge";
import { Icon } from "@/frontend/components/ui/Icon";
import {
  CHART_COLORS,
  ChartTooltip,
  formatCompactIDR,
  formatFullIDR,
  getCategoryColor,
} from "@/frontend/components/charts/ChartPrimitives";

interface FinancialOverviewProps {
  assets: AssetDTO[];
  stats: DashboardStats | any;
  loading?: boolean;
  currentRole: UserRole;
  companies: CompanyDTO[];
  selectedCompanyName?: string;
  onNavigateToInventory?: () => void;
  onOpenImport?: () => void;
  onReturnToLanding?: () => void;
}

export default function FinancialOverview({
  assets,
  loading = false,
  currentRole,
  companies,
  selectedCompanyName = "All Entities",
  onNavigateToInventory,
  onOpenImport,
  onReturnToLanding,
}: FinancialOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [selectedEntity, setSelectedEntity] = useState<string>("ALL");

  if (!permissions.canViewFinancials) {
    return (
      <AccessDeniedView
        requestedModule="Financial Overview"
        currentRole={currentRole}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  if (loading) {
    return <OverviewSkeleton variant="with-table" />;
  }

  const filteredAssets = assets.filter((a) => {
    if (selectedEntity === "ALL") return true;
    return a.companyId === selectedEntity || a.company?.id === selectedEntity;
  });

  const totalPurchaseCost = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.purchaseCost) || 0),
    0
  );
  const totalNetBookValue = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.netBookValue) || 0),
    0
  );
  const totalDepreciation = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.accumulatedDepreciation) || 0),
    0
  );
  const monthlyDepreciation = filteredAssets.reduce(
    (sum, a) => sum + calculateMonthlyDepreciation(a),
    0
  );

  const orderedCompanies = sortByEntityOrder(companies);
  const visibleCompanies =
    selectedEntity === "ALL"
      ? orderedCompanies
      : orderedCompanies.filter((c) => c.id === selectedEntity);

  const companyValuations = visibleCompanies.map((c) => {
    const compAssets = filteredAssets.filter(
      (a) => a.companyId === c.id || a.company?.id === c.id || a.company?.code === c.code
    );
    const cost = compAssets.reduce((sum, a) => sum + (Number(a.purchaseCost) || 0), 0);
    const nbv = compAssets.reduce((sum, a) => sum + (Number(a.netBookValue) || 0), 0);
    const depr = compAssets.reduce(
      (sum, a) => sum + (Number(a.accumulatedDepreciation) || 0),
      0
    );
    const retainedPct = cost > 0 ? Math.round((nbv / cost) * 100) : 0;
    return {
      id: c.id,
      code: c.code,
      name: c.name,
      count: compAssets.length,
      cost,
      nbv,
      depr,
      retainedPct,
    };
  });

  const categoryCostMap = new Map<string, number>();
  for (const a of filteredAssets) {
    const key = a.category || "OTHER";
    categoryCostMap.set(key, (categoryCostMap.get(key) || 0) + (Number(a.purchaseCost) || 0));
  }
  const categoryChartData = Array.from(categoryCostMap.entries())
    .map(([cat, cost]) => ({
      rawCategory: cat,
      label: cat
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (m) => m.toUpperCase()),
      cost,
    }))
    .sort((a, b) => b.cost - a.cost);

  const exportFinancialLedger = () => {
    const rows = filteredAssets.map((a) => ({
      "Asset Tag": a.assetTag,
      "Asset Name": a.assetName,
      "Entity": a.company?.code || "-",
      "Category": a.category,
      "Model": a.model,
      "Serial Number": a.serialNumber || "-",
      "Status": a.status,
      "Purchase Date": a.purchaseDate || "-",
      "Purchase Cost (IDR)": a.purchaseCost || 0,
      "Useful Life (Months)": a.usefulLifeMonths || 36,
      "Depreciation Method": a.depreciationMethod || "STRAIGHT_LINE",
      "Accumulated Depreciation (IDR)": a.accumulatedDepreciation || 0,
      "Net Book Value (IDR)": a.netBookValue || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(sanitizeExcelRows(rows));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Financial Ledger");
    const filename = `IT_Asset_Financial_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const retainedPct =
    totalPurchaseCost > 0 ? ((totalNetBookValue / totalPurchaseCost) * 100).toFixed(1) : "0.0";
  const writeDownPct =
    totalPurchaseCost > 0
      ? ((totalDepreciation / totalPurchaseCost) * 100).toFixed(1)
      : "0.0";

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            size="compact"
            value={selectedEntity}
            onValueChange={setSelectedEntity}
            aria-label="Filter by entity"
            className="min-w-[200px]"
            options={[
              { value: "ALL", label: `All entities (${orderedCompanies.length})` },
              ...orderedCompanies.map((c) => ({
                value: c.id,
                label: `${c.code} - ${c.name}`,
              })),
            ]}
          />
          <span className="text-[13px] text-[#525252]">{selectedCompanyName}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {permissions.canImportAssets && onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0"
              title="Batch import inventory from Excel"
            >
              <Icon name="upload" size="compact" decorative className="text-[#525252]" />
              <span>Import Excel</span>
            </button>
          )}

          {permissions.canExportAssets && (
            <button
              type="button"
              onClick={exportFinancialLedger}
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] active:scale-[0.98] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0"
              title="Download detailed Excel financial schedule"
            >
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
              <span>Export Excel</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. 4-Column KPI Cards */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Acquisition cost (CapEx)</dt>
          <div>
            <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#171717]">
              {formatFullIDR(totalPurchaseCost)}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {filteredAssets.length} capitalized units
            </span>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Net book value (NBV)</dt>
          <div>
            <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#097350]">
              {formatFullIDR(totalNetBookValue)}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {totalPurchaseCost > 0 ? `${retainedPct}% book value retained` : "No acquisition cost"}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Accumulated depreciation</dt>
          <div>
            <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#171717]">
              {formatFullIDR(totalDepreciation)}
            </dd>
            <span className="text-[13px] text-[#737373] font-mono tabular-nums mt-1 block">
              {totalPurchaseCost > 0 ? `${writeDownPct}% cumulative write-down` : "No write-down"}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3">
          <dt className="text-sm leading-5 tracking-[-0.01em] font-semibold text-[#171717]">Monthly depreciation</dt>
          <div>
            <dd className="text-[20px] leading-[26px] tracking-[-0.01em] font-semibold font-mono tabular-nums text-[#3C61BE]">
              {formatFullIDR(monthlyDepreciation)}
            </dd>
            <span className="text-[13px] text-[#737373] mt-1 block">Straight-line run rate</span>
          </div>
        </div>
      </dl>

      {/* 3. Financial Recharts Analytics: 7 cols + 5 cols */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Valuation by entity
            </h2>
            <div className="flex items-center gap-3 text-xs font-medium text-[#525252]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[#5B0017]" />
                <span>CapEx</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[#097350]" />
                <span>NBV</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[4px] bg-[#737373]" />
                <span>Depr.</span>
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={companyValuations}
                margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="code"
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  tick={{ fill: "#171717", fontSize: 12, fontWeight: 500 }}
                />
                <YAxis
                  axisLine={{ stroke: "#E5E5E5" }}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => formatCompactIDR(Number(v) || 0)}
                  tick={{ fill: "#737373", fontSize: 12, fontFamily: '"IBM Plex Sans", sans-serif' }}
                />
                <Tooltip
                  cursor={{ fill: "#F5F5F5" }}
                  content={<ChartTooltip valueFormatter={(v) => formatFullIDR(v)} />}
                />
                <Bar
                  dataKey="cost"
                  name="CapEx"
                  fill={CHART_COLORS.burgundy}
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="nbv"
                  name="NBV"
                  fill={CHART_COLORS.forest}
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="depr"
                  name="Accum. depr."
                  fill={CHART_COLORS.muted}
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-4">
          <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            CapEx by category
          </h2>

          {categoryChartData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-[#737373]">
              No financial records in view
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid stroke="#F0F0F0" strokeDasharray="2 3" horizontal={false} />
                  <XAxis
                    type="number"
                    axisLine={{ stroke: "#E5E5E5" }}
                    tickLine={false}
                    tickFormatter={(v) => formatCompactIDR(Number(v) || 0)}
                    tick={{ fill: "#737373", fontSize: 11, fontFamily: '"IBM Plex Sans", sans-serif' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={116}
                    axisLine={{ stroke: "#E5E5E5" }}
                    tickLine={false}
                    tick={{ fill: "#525252", fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: "#F5F5F5" }}
                    content={<ChartTooltip valueFormatter={(v) => formatFullIDR(v)} />}
                  />
                  <Bar
                    dataKey="cost"
                    name="CapEx"
                    radius={[0, 4, 4, 0]}
                    barSize={16}
                    isAnimationActive={false}
                  >
                    {categoryChartData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={getCategoryColor(entry.rawCategory)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 4. 4 Separate Entity Valuation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {companyValuations.map((c) => (
          <div
            key={c.id}
            className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <EntityBadge code={c.code} size="sm" />
              <span className="text-xs font-mono tabular-nums text-[#737373]">
                {c.count} assets
              </span>
            </div>

            <div className="flex flex-col gap-1.5 text-[13px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#525252]">CapEx</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#171717]">
                  {formatFullIDR(c.cost)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#525252]">NBV</span>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#097350]">
                  {formatFullIDR(c.nbv)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#F0F0F0]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#737373]">Book value retained</span>
                <span className="font-mono tabular-nums text-[#525252]">{c.retainedPct}%</span>
              </div>
              <div className="w-full bg-[#F5F5F5] rounded-full h-1.5 overflow-hidden">
                <div
                  className="h-1.5 rounded-full"
                  style={{
                    width: `${Math.min(100, c.retainedPct)}%`,
                    backgroundColor: getEntityColor(c.code).primary,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 5. Complete Asset Depreciation Schedule */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Asset depreciation schedule
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#737373]">
              {filteredAssets.length} assets
            </span>
          </div>
          {onNavigateToInventory && (
            <button
              type="button"
              onClick={onNavigateToInventory}
              className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] transition-colors duration-150"
            >
              View inventory
            </button>
          )}
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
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
                  Category
                </th>
                <th className="py-3 px-2 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Method
                </th>
                <th className="py-3 px-2 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                  Acquisition cost
                </th>
                <th className="py-3 px-2 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                  Accumulated depr.
                </th>
                <th className="py-3 pl-2 pr-4 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                  Net book value
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-[#737373]">
                    No assets match the selected filter
                  </td>
                </tr>
              ) : (
                filteredAssets.map((a) => (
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
                    <td className="py-3 px-2 text-[13px] text-[#525252] capitalize whitespace-nowrap">
                      {a.category.toLowerCase().replace(/_/g, " ")}
                    </td>
                    <td className="py-3 px-2 text-[13px] text-[#737373] capitalize whitespace-nowrap">
                      {!a.depreciationMethod || a.depreciationMethod === "STRAIGHT_LINE"
                        ? "Straight-line"
                        : String(a.depreciationMethod).toLowerCase().replace(/_/g, " ")}
                    </td>
                    <td className="py-3 px-2 text-right text-sm font-semibold font-mono tabular-nums text-[#171717] whitespace-nowrap">
                      {formatFullIDR(a.purchaseCost)}
                    </td>
                    <td className="py-3 px-2 text-right text-sm font-semibold font-mono tabular-nums text-[#525252] whitespace-nowrap">
                      {formatFullIDR(a.accumulatedDepreciation)}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right text-sm font-semibold font-mono tabular-nums text-[#097350] whitespace-nowrap">
                      {formatFullIDR(a.netBookValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
