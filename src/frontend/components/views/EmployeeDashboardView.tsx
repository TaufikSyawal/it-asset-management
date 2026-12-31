"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  AssetDTO,
  AssetAssignmentDTO,
  AssignmentAction,
  EmployeeDTO,
  UserSession,
} from "@/shared/types";
import { generateAssetQRPayload, generateQRCodeDataURL } from "@/shared/qrcode";
import { getEmployeeAssignments } from "@/frontend/services/assignmentService";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import {
  Laptop,
  QrCode,
  Mail,
  X,
  Package,
  RefreshCw,
} from "lucide-react";

interface EmployeeDashboardViewProps {
  subView: "dashboard" | "assets" | "history";
  currentUser: UserSession | null;
  assets: AssetDTO[];
  employees?: EmployeeDTO[];
  onViewAssetDetails?: (asset: AssetDTO) => void;
  onNavigateToTab?: (tab: "my_dashboard" | "my_assets" | "my_asset_history") => void;
}

function getConditionPill(condition?: string | null) {
  switch (condition) {
    case "EXCELLENT":
      return { bg: "bg-[#EBF9F4] text-[#097350]", dot: "bg-[#1BB17D]", label: "Excellent" };
    case "GOOD":
      return { bg: "bg-[#EEF2FC] text-[#3C61BE]", dot: "bg-[#3C61BE]", label: "Good" };
    case "FAIR":
      return { bg: "bg-[#FEF3C7] text-[#92400E]", dot: "bg-[#B45309]", label: "Fair" };
    case "POOR":
      return { bg: "bg-[#FFEDEB] text-[#930012]", dot: "bg-[#C2410C]", label: "Poor" };
    case "DAMAGED":
      return { bg: "bg-[#FFEDEB] text-[#930012]", dot: "bg-[#E51227]", label: "Damaged" };
    default:
      return { bg: "bg-[#F5F5F5] text-[#525252]", dot: "bg-[#737373]", label: condition || "Good" };
  }
}

function getActionBadge(action: AssignmentAction | string) {
  switch (action) {
    case "ASSIGN":
      return { bg: "bg-[#EEF2FC] text-[#3C61BE]", dot: "bg-[#3C61BE]", label: "Assign" };
    case "RETURN":
      return { bg: "bg-[#EBF9F4] text-[#097350]", dot: "bg-[#1BB17D]", label: "Return" };
    case "TRANSFER":
      return { bg: "bg-[#F5E9EC] text-[#5B0017]", dot: "bg-[#5B0017]", label: "Transfer" };
    case "REPLACEMENT":
      return { bg: "bg-[#FEF3C7] text-[#92400E]", dot: "bg-[#B45309]", label: "Replacement" };
    default:
      return { bg: "bg-[#F5F5F5] text-[#525252]", dot: "bg-[#737373]", label: action };
  }
}

function formatCategoryLabel(category: string) {
  return category
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export default function EmployeeDashboardView({
  subView,
  currentUser,
  assets,
  employees = [],
  onViewAssetDetails,
  onNavigateToTab,
}: EmployeeDashboardViewProps) {
  const [selectedQrAsset, setSelectedQrAsset] = useState<AssetDTO | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [qrGenerating, setQrGenerating] = useState(false);

  const [assignments, setAssignments] = useState<AssetAssignmentDTO[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<"ALL" | AssignmentAction>("ALL");

  // Resolve linked employee record by employeeId or non-empty case-insensitive email
  const linkedEmployee = useMemo(() => {
    if (!currentUser) return undefined;
    if (currentUser.employeeId) {
      const byId = employees.find(
        (e) => e.id === currentUser.employeeId || e.employeeId === currentUser.employeeId
      );
      if (byId) return byId;
    }
    const userEmail = currentUser.email?.trim().toLowerCase();
    if (!userEmail) return undefined;
    return employees.find((e) => !!e.email && e.email.trim().toLowerCase() === userEmail);
  }, [currentUser, employees]);

  // Filter assets strictly to this employee
  const myAssets = useMemo(() => {
    if (!currentUser) return [];
    const userEmail = currentUser.email?.trim().toLowerCase();
    return assets.filter((a) => {
      if (currentUser.employeeId && a.assignedEmployeeId === currentUser.employeeId) return true;
      if (currentUser.employeeId && a.assignedEmployee?.employeeId === currentUser.employeeId) return true;
      if (currentUser.employeeId && a.assignedEmployee?.id === currentUser.employeeId) return true;
      if (linkedEmployee && (a.assignedEmployeeId === linkedEmployee.id || a.assignedEmployee?.id === linkedEmployee.id)) {
        return true;
      }
      if (userEmail && a.assignedEmployee?.email && a.assignedEmployee.email.trim().toLowerCase() === userEmail) {
        return true;
      }
      return false;
    });
  }, [assets, currentUser, linkedEmployee]);

  const primaryDevice =
    myAssets.find((a) => a.category === "LAPTOP" || a.category === "DESKTOP") || myAssets[0];

  const myAssetIdsKey = myAssets.map((a) => a.id).join(",");
  const fallbackAssetEmpId = useMemo(
    () => myAssets.find((a) => a.assignedEmployeeId)?.assignedEmployeeId || null,
    [myAssets]
  );

  // Load real custody history from asset_assignments
  useEffect(() => {
    let cancelled = false;
    const empId =
      linkedEmployee?.id ||
      currentUser?.employeeId ||
      fallbackAssetEmpId ||
      null;
    const assetIds = myAssetIdsKey ? myAssetIdsKey.split(",") : [];

    // Do not query by assetIds alone when empId is unknown to avoid leaking prior custodians' handovers
    if (!empId) {
      setAssignments([]);
      return;
    }

    setHistoryLoading(true);
    getEmployeeAssignments({ employeeId: empId, assetIds, limit: 100 })
      .then((rows) => {
        if (!cancelled) setAssignments(rows);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [linkedEmployee?.id, currentUser?.employeeId, fallbackAssetEmpId, myAssetIdsKey]);

  // Generate QR code using standard generateAssetQRPayload() with cancellation & reset
  useEffect(() => {
    if (!selectedQrAsset) {
      setQrCodeDataUrl(null);
      setQrGenerating(false);
      return;
    }

    let cancelled = false;
    setQrCodeDataUrl(null);
    setQrGenerating(true);

    const payload = generateAssetQRPayload({
      id: selectedQrAsset.id,
      assetTag: selectedQrAsset.assetTag,
      companyCode: selectedQrAsset.company?.code || "CORP",
      serialNumber: selectedQrAsset.serialNumber,
      qrCodeToken: selectedQrAsset.qrCodeToken,
    });

    generateQRCodeDataURL(payload, { width: 320, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrCodeDataUrl(url);
      })
      .catch((err) => {
        console.error("Failed to generate QR badge:", err);
      })
      .finally(() => {
        if (!cancelled) setQrGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedQrAsset]);

  // Close QR modal on Escape
  useEffect(() => {
    if (!selectedQrAsset) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedQrAsset(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedQrAsset]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === "ALL") return assignments;
    return assignments.filter((item) => item.actionType === historyFilter);
  }, [assignments, historyFilter]);

  const employeeCode = linkedEmployee?.employeeId || currentUser?.employeeId || "—";
  const employeeDept = linkedEmployee?.department || "Enterprise Team";
  const employeeEntityCode =
    linkedEmployee?.company?.code || primaryDevice?.company?.code || undefined;

  const renderHardwareTable = (showHistoryLink: boolean) => (
    <section
      aria-label="Assigned hardware list"
      className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#F0F0F0] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-2">
          <h3 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
            Assigned hardware (
            <span className="font-mono font-num tabular-nums">{myAssets.length}</span>)
          </h3>
        </div>
        {showHistoryLink && onNavigateToTab && (
          <button
            type="button"
            onClick={() => onNavigateToTab("my_asset_history")}
            className="text-[13px] font-medium text-[#5B0017] hover:text-[#881237] hover:underline whitespace-nowrap transition-colors"
          >
            View custody history
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
              <th className="px-6 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Asset tag &amp; device
              </th>
              <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Entity
              </th>
              <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Category
              </th>
              <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Model &amp; serial number
              </th>
              <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Condition
              </th>
              <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                Location
              </th>
              <th className="px-6 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F0]">
            {myAssets.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 px-6 text-center text-[#737373]">
                  <Package className="w-8 h-8 mx-auto mb-2 text-[#D4D4D4]" />
                  <p className="font-medium text-[#171717] text-xs">
                    No assets assigned to your profile
                  </p>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Contact your IT Administrator if your assigned equipment is missing.
                  </p>
                </td>
              </tr>
            ) : (
              myAssets.map((asset) => {
                const cond = getConditionPill(asset.physicalCondition);
                return (
                  <tr key={asset.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                    <td className="px-6 py-3">
                      <p className="font-mono font-num tabular-nums text-[13px] font-medium text-[#171717]">
                        {asset.assetTag}
                      </p>
                      <p className="text-xs text-[#525252]">{asset.assetName}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <EntityBadge code={asset.company?.code} size="xs" showDot />
                    </td>
                    <td className="px-4 py-3 text-[13px] text-[#525252] whitespace-nowrap">
                      {formatCategoryLabel(asset.category)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[13px] text-[#171717]">{asset.model || "—"}</p>
                      <p className="font-mono font-num tabular-nums text-xs text-[#737373]">
                        {asset.serialNumber || "Unrecorded"}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${cond.bg}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cond.dot}`} />
                        {cond.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[13px] text-[#525252] whitespace-nowrap">
                      {asset.location || "Head Office"}
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedQrAsset(asset)}
                          className="h-7 px-2.5 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-xs font-medium text-[#171717] transition-colors"
                        >
                          Show QR
                        </button>
                        {onViewAssetDetails && (
                          <button
                            type="button"
                            onClick={() => onViewAssetDetails(asset)}
                            className="h-7 px-2 rounded-md text-xs font-medium text-[#5B0017] hover:bg-[#F5E9EC] transition-colors"
                          >
                            Details
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Quiet Employee Header & Underline Sub-Navigation Strip */}
      <section
        aria-label="Employee header and sub-navigation"
        className="bg-white border border-[#E5E5E5] rounded-lg px-6 pt-5 pb-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
          <div className="min-w-0">
            <h2 className="text-xl leading-7 tracking-[-0.015em] font-semibold text-[#171717]">
              Welcome back, {currentUser?.name || "Team Member"}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#525252]">
              <span>
                Employee ID:{" "}
                <span className="font-mono font-num tabular-nums text-[#171717] font-medium">
                  {employeeCode}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{employeeDept}</span>
              {employeeEntityCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <EntityBadge code={employeeEntityCode} size="xs" showDot />
                </>
              )}
            </div>
          </div>

          {primaryDevice && (
            <button
              type="button"
              onClick={() => setSelectedQrAsset(primaryDevice)}
              className="h-9 px-3.5 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium text-[#171717] inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Show primary QR badge</span>
            </button>
          )}
        </div>

        {/* Underline Sub-Navigation Strip */}
        {onNavigateToTab && (
          <div
            className="flex items-center gap-6 border-t border-[#F0F0F0] -mx-6 px-6 overflow-x-auto"
            role="tablist"
            aria-label="Custody workspace views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subView === "dashboard"}
              onClick={() => onNavigateToTab("my_dashboard")}
              className={`py-3 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                subView === "dashboard"
                  ? "border-[#5B0017] font-medium text-[#5B0017]"
                  : "border-transparent text-[#525252] hover:text-[#171717]"
              }`}
            >
              My dashboard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === "assets"}
              onClick={() => onNavigateToTab("my_assets")}
              className={`py-3 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                subView === "assets"
                  ? "border-[#5B0017] font-medium text-[#5B0017]"
                  : "border-transparent text-[#525252] hover:text-[#171717]"
              }`}
            >
              My assets (
              <span className="font-mono font-num tabular-nums">{myAssets.length}</span>)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === "history"}
              onClick={() => onNavigateToTab("my_asset_history")}
              className={`py-3 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                subView === "history"
                  ? "border-[#5B0017] font-medium text-[#5B0017]"
                  : "border-transparent text-[#525252] hover:text-[#171717]"
              }`}
            >
              Custody history
            </button>
          </div>
        )}
      </section>

      {/* VIEW: My Dashboard */}
      {subView === "dashboard" && (
        <>
          {/* 2. Unified 3-Tile Custody KPI Strip */}
          <dl
            aria-label="Custody summary metrics"
            className="bg-white border border-[#E5E5E5] rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden"
          >
            <div className="px-6 py-4">
              <dt className="text-xs font-medium text-[#525252]">Assigned hardware</dt>
              <dd className="mt-1.5 text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#171717]">
                {myAssets.length}
              </dd>
              <p className="mt-1 text-xs text-[#737373]">
                {myAssets.length > 0 ? "Active under your custody" : "No devices currently assigned"}
              </p>
            </div>

            <div className="px-6 py-4">
              <dt className="text-xs font-medium text-[#525252]">Audit verification</dt>
              <dd className="mt-2 flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    myAssets.length > 0 ? "bg-[#1BB17D]" : "bg-[#737373]"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-lg font-semibold ${
                    myAssets.length > 0 ? "text-[#097350]" : "text-[#525252]"
                  }`}
                >
                  {myAssets.length > 0 ? "Verified" : "Pending assignment"}
                </span>
              </dd>
              <p className="mt-1.5 text-xs text-[#737373]">
                Subject to quarterly physical stock opname
              </p>
            </div>

            <div className="px-6 py-4">
              <dt className="text-xs font-medium text-[#525252]">IT helpdesk</dt>
              <dd className="mt-2 text-sm font-semibold font-mono tabular-nums text-[#171717] truncate">
                support@it-assets.internal
              </dd>
              <p className="mt-1.5 text-xs text-[#737373]">
                Mon–Fri, 08:30–17:30 WIB · Ext #4400
              </p>
            </div>
          </dl>

          {/* 3. Primary Workstation Detail Card (Full-Width) */}
          {primaryDevice ? (
            <section
              aria-label="Primary workstation"
              className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden"
            >
              <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0">
                    <Laptop className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                        {primaryDevice.assetName}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-[#F5F5F5] border border-[#E5E5E5] font-mono font-num tabular-nums text-xs font-semibold text-[#171717]">
                        {primaryDevice.assetTag}
                      </span>
                      <EntityBadge code={primaryDevice.company?.code} size="xs" showDot />
                    </div>
                    <p className="text-xs text-[#737373] mt-0.5">Primary assigned workstation</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onViewAssetDetails && (
                    <button
                      type="button"
                      onClick={() => onViewAssetDetails(primaryDevice)}
                      className="h-9 px-3 rounded-md text-[#5B0017] hover:bg-[#F5E9EC] text-[13px] font-medium transition-colors whitespace-nowrap"
                    >
                      View details
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedQrAsset(primaryDevice)}
                    className="h-9 px-3.5 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4" strokeWidth={1.75} />
                    <span>Show QR badge</span>
                  </button>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#F0F0F0] grid grid-cols-2 lg:grid-cols-4 gap-6">
                <div>
                  <p className="text-xs font-medium text-[#525252]">Model &amp; specs</p>
                  <p className="mt-1 text-[13px] font-medium text-[#171717]">
                    {primaryDevice.model || "—"}
                  </p>
                  <p className="text-xs text-[#737373] mt-0.5">
                    {[primaryDevice.cpu, primaryDevice.ram].filter(Boolean).join(" · ") ||
                      "Standard configuration"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#525252]">Serial number</p>
                  <p className="mt-1 font-mono font-num tabular-nums text-[13px] font-medium text-[#171717]">
                    {primaryDevice.serialNumber || "Recorded in Registry"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#525252]">Physical condition</p>
                  <div className="mt-1.5">
                    {(() => {
                      const cond = getConditionPill(primaryDevice.physicalCondition);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${cond.bg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${cond.dot}`} />
                          {cond.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#525252]">Assigned location</p>
                  <p className="mt-1 text-[13px] font-medium text-[#171717]">
                    {primaryDevice.location || "Head Office"}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <div className="bg-white p-8 rounded-lg border border-[#E5E5E5] text-center">
              <Package className="w-9 h-9 mx-auto text-[#D4D4D4] mb-2" />
              <p className="font-semibold text-[#171717] text-sm">No hardware currently assigned</p>
              <p className="text-xs text-[#525252] mt-1 max-w-md mx-auto">
                If you recently joined or need replacement equipment, reach out to your department lead or IT Operations.
              </p>
            </div>
          )}

          {/* 4. Assigned Hardware Table Card */}
          {renderHardwareTable(true)}

          {/* 5. Bottom 2-Column Utility Row (50/50 split) */}
          <section
            aria-label="Custody guidelines and IT support"
            className="grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 flex flex-col gap-3">
              <h3 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                Custody guidelines
              </h3>
              <ul className="flex flex-col gap-2 text-[13px] text-[#525252] list-disc pl-4">
                <li>Keep asset QR labels intact and unobstructed for periodic Stock Opname verification.</li>
                <li>Secure laptops in protective sleeves during transit between offices or remote work.</li>
                <li>Report physical damage, hardware faults, or theft to IT Operations immediately.</li>
                <li>Device handover or custody transfer requires a signed BAST document.</li>
              </ul>
            </div>

            <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                  IT hardware support
                </h3>
                <p className="mt-2 text-[13px] text-[#525252]">
                  Reach out to the IT Operations team for hardware repairs, peripheral requests, or custody transfers.
                </p>
              </div>

              <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] text-[#171717]">
                  IT Operations Bench · 3rd Floor East Wing ·{" "}
                  <span className="font-mono font-num tabular-nums">Ext #4400</span>
                </p>
                <a
                  href="mailto:support@it-assets.internal?subject=Hardware%20Support%20Request"
                  className="h-8 px-3 rounded-md bg-white border border-[#5B0017]/30 hover:bg-[#F5E9EC] text-xs font-medium text-[#5B0017] inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5 text-[#5B0017]" />
                  <span>Email IT desk</span>
                </a>
              </div>
            </div>
          </section>
        </>
      )}

      {/* VIEW: My Assets Table */}
      {subView === "assets" && renderHardwareTable(false)}

      {/* VIEW: Real Custody History from asset_assignments */}
      {subView === "history" && (
        <section
          aria-label="Custody handover history"
          className="bg-white border border-[#E5E5E5] rounded-lg overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
                Custody handover history
              </h3>
              <p className="text-xs text-[#737373] mt-0.5">
                Chronological BAST records for hardware assigned, transferred, or returned under your employee ID
              </p>
            </div>

            <div
              className="inline-flex items-center p-0.5 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5 flex-wrap"
              role="tablist"
              aria-label="Filter custody events"
            >
              {(
                [
                  { id: "ALL", label: `All (${assignments.length})` },
                  { id: "ASSIGN", label: "Assign" },
                  { id: "TRANSFER", label: "Transfer" },
                  { id: "RETURN", label: "Return" },
                  { id: "REPLACEMENT", label: "Replacement" },
                ] as const
              ).map((tab) => {
                const active = historyFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHistoryFilter(tab.id)}
                    className={`h-7 px-2.5 rounded text-xs transition-colors whitespace-nowrap ${
                      active
                        ? "bg-white border border-[#E5E5E5] font-medium text-[#5B0017]"
                        : "border border-transparent text-[#525252] hover:text-[#171717]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {historyLoading ? (
            <div className="py-12 text-center text-xs text-[#737373] flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 text-[#5B0017] animate-spin" />
              <span>Loading custody handover records...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                    <th className="px-6 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Date &amp; time
                    </th>
                    <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Action
                    </th>
                    <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Asset tag &amp; model
                    </th>
                    <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Condition at handover
                    </th>
                    <th className="px-4 py-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                      Handover BAST ref
                    </th>
                    <th className="px-6 py-2.5 text-xs font-medium text-[#525252]">
                      Notes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F0]">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-6 text-center text-xs text-[#737373]">
                        No historical custody changes recorded for this account.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((item) => {
                      const badge = getActionBadge(item.actionType);
                      const dt = new Date(item.assignedAt);
                      return (
                        <tr key={item.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                          <td className="px-6 py-3.5 whitespace-nowrap">
                            <p className="font-mono font-num tabular-nums text-[13px] text-[#171717]">
                              {dt.toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                            <p className="font-mono font-num tabular-nums text-xs text-[#737373]">
                              {dt.toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${badge.bg}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-mono font-num tabular-nums text-[13px] font-medium text-[#171717]">
                              {item.asset?.assetTag || "—"}
                            </p>
                            <p className="text-xs text-[#525252]">
                              {item.asset?.assetName || "Hardware Asset"}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-[13px] text-[#171717] whitespace-nowrap">
                            {formatCategoryLabel(item.conditionAtAction || "GOOD")}
                          </td>
                          <td className="px-4 py-3.5 font-mono font-num tabular-nums text-[13px] text-[#171717] whitespace-nowrap">
                            {item.handoverDocRef || "—"}
                          </td>
                          <td className="px-6 py-3.5 text-[13px] text-[#525252]">
                            {item.notes || "BAST custody record"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Compact 380px Asset QR Verification Badge Modal */}
      {selectedQrAsset && (
        <div
          className="fixed inset-0 z-50 bg-[#171717]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedQrAsset(null);
          }}
        >
          <div className="w-full max-w-[380px] bg-white border border-[#E5E5E5] rounded-lg shadow-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#E5E5E5] bg-white flex items-center justify-between gap-3">
              <h3
                id="qr-dialog-title"
                className="text-base font-semibold text-[#171717] truncate"
              >
                Asset QR verification badge
              </h3>
              <button
                type="button"
                onClick={() => setSelectedQrAsset(null)}
                aria-label="Close QR verification badge"
                className="w-8 h-8 rounded-md inline-flex items-center justify-center text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              <div className="p-4 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5]">
                <div className="p-3 rounded-md bg-white border border-[#E5E5E5] w-[180px] h-[180px] flex items-center justify-center">
                  {qrGenerating || !qrCodeDataUrl ? (
                    <RefreshCw className="w-6 h-6 text-[#5B0017] animate-spin" />
                  ) : (
                    <img
                      src={qrCodeDataUrl}
                      alt={`QR code for ${selectedQrAsset.assetTag}`}
                      className="w-[156px] h-[156px] object-contain"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <p className="font-mono font-num tabular-nums text-base font-semibold text-[#171717]">
                  {selectedQrAsset.assetTag}
                </p>
                <p className="text-sm font-medium text-[#171717]">
                  {selectedQrAsset.assetName}
                </p>
                <div className="mt-0.5 flex items-center justify-center gap-2 flex-wrap">
                  <EntityBadge code={selectedQrAsset.company?.code} size="xs" showDot />
                  <span className="font-mono font-num tabular-nums text-xs text-[#525252]">
                    S/N {selectedQrAsset.serialNumber || "Unrecorded"}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#525252] max-w-[280px]">
                Present this code to IT Audit during stock opname verification.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-[#F0F0F0] bg-white">
              <button
                type="button"
                onClick={() => setSelectedQrAsset(null)}
                className="w-full h-9 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium text-[#171717] inline-flex items-center justify-center transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
