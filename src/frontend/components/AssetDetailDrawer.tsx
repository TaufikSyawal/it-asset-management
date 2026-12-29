"use client";

import React, { useState } from "react";
import { AssetDTO, UserRole } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { getAssetById } from "@/frontend/services/assetService";
import {
  X,
  QrCode,
  FileText,
  AlertTriangle,
  Printer,
  Camera,
  ImageIcon,
  Maximize2,
} from "lucide-react";
import { generateAssetQRPayload, generateQRCodeDataURL } from "@/shared/qrcode";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import AssetPhotoGallery from "./AssetPhotoGallery";
import AssetPhotoLightboxModal from "./AssetPhotoLightboxModal";
import AssetPhotoUploadModal from "./AssetPhotoUploadModal";

interface AssetDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  asset: AssetDTO | null;
  currentRole: UserRole;
  onEdit?: () => void;
  onAssign?: () => void;
  onPrintLabel?: (asset: AssetDTO) => void;
  onAssetUpdated?: () => void;
}

function getStatusPill(status: string) {
  switch (status) {
    case "IN_USE":
      return { bg: "bg-[#EEF2FC] text-[#3C61BE]", dot: "bg-[#3C61BE]", label: "In use" };
    case "AVAILABLE":
      return { bg: "bg-[#EBF9F4] text-[#097350]", dot: "bg-[#1BB17D]", label: "Available" };
    case "MAINTENANCE":
      return { bg: "bg-[#FEF3C7] text-[#92400E]", dot: "bg-[#B45309]", label: "Maintenance" };
    case "MISSING":
      return { bg: "bg-[#FFEDEB] text-[#930012]", dot: "bg-[#E51227]", label: "Missing" };
    case "DISPOSED":
      return { bg: "bg-[#F5F5F5] text-[#525252]", dot: "bg-[#737373]", label: "Disposed" };
    case "ARCHIVED":
      return { bg: "bg-[#F5E9EC] text-[#5A0A1B]", dot: "bg-[#5B0017]", label: "Archived" };
    default:
      return { bg: "bg-[#F5F5F5] text-[#525252]", dot: "bg-[#737373]", label: status };
  }
}

function getConditionDot(condition: string) {
  switch (condition) {
    case "EXCELLENT":
      return { dot: "bg-[#1BB17D]", label: "Excellent" };
    case "GOOD":
      return { dot: "bg-[#3C61BE]", label: "Good" };
    case "FAIR":
      return { dot: "bg-[#B45309]", label: "Fair" };
    case "POOR":
      return { dot: "bg-[#E51227]", label: "Poor" };
    case "DAMAGED":
      return { dot: "bg-[#E51227]", label: "Damaged" };
    default:
      return { dot: "bg-[#737373]", label: condition };
  }
}

function formatMethod(method?: string | null) {
  switch (method) {
    case "STRAIGHT_LINE":
      return "Straight-line";
    case "REDUCING_BALANCE":
      return "Reducing balance";
    case "NONE":
      return "No depreciation";
    default:
      return method || "Straight-line";
  }
}

export default function AssetDetailDrawer({
  isOpen,
  onClose,
  asset: initialAsset,
  currentRole,
  onEdit,
  onAssign,
  onPrintLabel,
  onAssetUpdated,
}: AssetDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<"specs" | "photos" | "history" | "audit" | "qr">(
    "specs"
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [localAsset, setLocalAsset] = useState<AssetDTO | null>(initialAsset);
  const permissions = ROLE_PERMISSIONS[currentRole];

  React.useEffect(() => {
    setLocalAsset(initialAsset);
  }, [initialAsset]);

  const activeAsset = localAsset || initialAsset;

  const refreshAssetData = async () => {
    if (!activeAsset) return;
    try {
      const asset = await getAssetById(activeAsset.id);
      if (asset) {
        setLocalAsset(asset);
      }
    } catch (err) {
      console.error("Failed to refresh asset:", err);
    }
    onAssetUpdated?.();
  };

  React.useEffect(() => {
    if (!activeAsset) return;
    const payload = generateAssetQRPayload({
      id: activeAsset.id,
      assetTag: activeAsset.assetTag,
      companyCode: activeAsset.company?.code,
      serialNumber: activeAsset.serialNumber,
      qrCodeToken: activeAsset.qrCodeToken,
    });
    generateQRCodeDataURL(payload, { width: 240, margin: 1 })
      .then(setQrDataUrl)
      .catch(console.error);
  }, [activeAsset]);

  if (!isOpen || !activeAsset) return null;
  const asset = activeAsset;

  const formatCurrency = (val?: number | null) => {
    if (val === undefined || val === null) return "—";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("id-ID", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const statusPill = getStatusPill(asset.status);
  const conditionDot = getConditionDot(asset.physicalCondition);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#171717]/40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-asset-title"
    >
      <div className="w-full max-w-[560px] bg-white shadow-xl border-l border-[#E5E5E5] h-full flex flex-col">
        {/* Sticky Drawer Header */}
        <header className="px-6 pt-5 pb-0 border-b border-[#E5E5E5] bg-white shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F5E9EC] text-[#5B0017] font-mono font-num tabular-nums text-xs font-semibold">
                {asset.assetTag}
              </span>
              <EntityBadge code={asset.company?.code} size="xs" />
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${statusPill.bg}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusPill.dot}`} />
                {statusPill.label}
              </span>
              {asset.isDuplicateTag && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-[#FFEDEB] text-[#930012]">
                  <AlertTriangle className="w-3 h-3 text-[#E51227]" />
                  Duplicate tag
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-3">
            <h1
              id="drawer-asset-title"
              className="text-lg leading-6 tracking-[-0.01em] font-semibold text-[#171717]"
            >
              {asset.assetName}
            </h1>
            <p className="font-mono font-num tabular-nums text-xs text-[#737373] mt-0.5">
              {asset.model} · S/N {asset.serialNumber || "Unrecorded"}
            </p>
          </div>

          {/* Horizontal Underline Tabs */}
          <nav
            className="mt-4 flex w-full items-center justify-between gap-2 -mb-px overflow-x-auto"
            role="tablist"
            aria-label="Asset detail sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "specs"}
              onClick={() => setActiveTab("specs")}
              className={`pb-2.5 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                activeTab === "specs"
                  ? "border-[#5B0017] text-[#5B0017] font-semibold"
                  : "border-transparent text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              Specifications
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "photos"}
              onClick={() => setActiveTab("photos")}
              className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                activeTab === "photos"
                  ? "border-[#5B0017] text-[#5B0017] font-semibold"
                  : "border-transparent text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              <span>Photos</span>
              {asset.photos && asset.photos.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] font-mono font-num tabular-nums text-[11px] text-[#525252]">
                  {asset.photos.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center gap-1.5 pb-2.5 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                activeTab === "history"
                  ? "border-[#5B0017] text-[#5B0017] font-semibold"
                  : "border-transparent text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              <span>Assignment history</span>
              {asset.assignments && asset.assignments.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] font-mono font-num tabular-nums text-[11px] text-[#525252]">
                  {asset.assignments.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "audit"}
              onClick={() => setActiveTab("audit")}
              className={`pb-2.5 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                activeTab === "audit"
                  ? "border-[#5B0017] text-[#5B0017] font-semibold"
                  : "border-transparent text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              Audit trail
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "qr"}
              onClick={() => setActiveTab("qr")}
              className={`pb-2.5 border-b-2 text-[13px] whitespace-nowrap transition-colors ${
                activeTab === "qr"
                  ? "border-[#5B0017] text-[#5B0017] font-semibold"
                  : "border-transparent text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              QR code
            </button>
          </nav>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {activeTab === "specs" && (
            <div className="flex flex-col gap-5">
              {/* 1. Current Custody Card */}
              <section
                className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 flex items-center justify-between gap-3"
                aria-label="Current custody"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#525252]">Current custody</p>
                  {asset.assignedEmployee ? (
                    <>
                      <p className="text-sm font-semibold text-[#171717] mt-0.5 truncate">
                        {asset.assignedEmployee.name}
                      </p>
                      <p className="font-mono font-num tabular-nums text-xs text-[#525252] mt-0.5 truncate">
                        {asset.assignedEmployee.employeeId} ·{" "}
                        {asset.assignedEmployee.department || "General"}
                      </p>
                    </>
                  ) : (
                    <p className="text-[13px] text-[#525252] italic mt-0.5">
                      Storage pool (unassigned)
                    </p>
                  )}
                </div>

                {permissions.canAssignAssets && onAssign && !asset.isArchived && (
                  <button
                    type="button"
                    onClick={onAssign}
                    className="inline-flex items-center justify-center h-8 px-3 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-xs font-medium text-[#171717] transition-colors shrink-0 whitespace-nowrap"
                  >
                    Change custodian
                  </button>
                )}
              </section>

              {/* 2. Primary Asset Photo */}
              {asset.primaryPhoto ? (
                <section
                  className="bg-white border border-[#E5E5E5] rounded-lg p-3 flex flex-col gap-2"
                  aria-label="Primary asset photo"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[13px] font-semibold text-[#171717]">Primary photo</h2>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setIsLightboxOpen(true)}
                        className="text-xs font-medium text-[#5B0017] hover:text-[#881237] transition-colors"
                      >
                        Enlarge
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("photos")}
                        className="text-xs font-medium text-[#5B0017] hover:text-[#881237] transition-colors"
                      >
                        All photos ({asset.photos?.length || 0})
                      </button>
                    </div>
                  </div>

                  <div
                    onClick={() => setIsLightboxOpen(true)}
                    className="relative aspect-video w-full rounded-md bg-[#171717] flex items-center justify-center overflow-hidden cursor-pointer group"
                    title="Click to expand"
                  >
                    <img
                      src={asset.primaryPhoto.url}
                      alt={asset.primaryPhoto.description || asset.assetName}
                      className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded bg-white/90 text-[#171717] text-[11px] font-medium">
                      <Maximize2 className="w-3 h-3" />
                      Click to expand
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#737373] px-0.5">
                    <span className="truncate text-[#525252]">
                      {asset.primaryPhoto.description || asset.primaryPhoto.originalFilename}
                    </span>
                    <span className="font-mono font-num tabular-nums shrink-0 ml-2">
                      {asset.primaryPhoto.width} × {asset.primaryPhoto.height} px
                    </span>
                  </div>
                </section>
              ) : (
                <section className="border border-dashed border-[#E5E5E5] rounded-lg p-5 text-center bg-[#F5F5F5]/60">
                  <div className="w-9 h-9 mx-auto rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center text-[#737373] mb-2">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <p className="text-[13px] font-semibold text-[#171717]">
                    No physical photo documented
                  </p>
                  <p className="text-xs text-[#737373] mt-0.5 max-w-sm mx-auto">
                    {permissions.canManagePhotos
                      ? "Upload device photos to document physical condition and serial tags."
                      : "No physical photo has been uploaded for this asset."}
                  </p>
                  {permissions.canManagePhotos && (
                    <button
                      type="button"
                      onClick={() => setIsUploadModalOpen(true)}
                      className="mt-3 inline-flex items-center gap-1.5 h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white text-xs font-medium rounded-md transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Upload primary photo
                    </button>
                  )}
                </section>
              )}

              {/* 3. Hardware Specifications Grid */}
              <section
                className="bg-white border border-[#E5E5E5] rounded-lg p-4 flex flex-col gap-3"
                aria-label="Hardware specifications"
              >
                <h2 className="text-sm font-semibold text-[#171717]">Hardware specifications</h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Model</dt>
                    <dd className="text-[13px] text-[#171717] mt-0.5">{asset.model}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Category</dt>
                    <dd className="text-[13px] text-[#171717] mt-0.5 capitalize">
                      {asset.category.toLowerCase().replace(/_/g, " ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Processor (CPU)</dt>
                    <dd className="text-[13px] text-[#171717] mt-0.5">{asset.cpu}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Memory (RAM)</dt>
                    <dd className="text-[13px] text-[#171717] mt-0.5">{asset.ram}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Serial number</dt>
                    <dd className="font-mono font-num tabular-nums text-[13px] text-[#171717] mt-0.5">
                      {asset.serialNumber || "Unrecorded"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">MAC address</dt>
                    <dd className="font-mono font-num tabular-nums text-[13px] text-[#171717] mt-0.5">
                      {asset.macAddress || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Location</dt>
                    <dd className="text-[13px] text-[#171717] mt-0.5">{asset.location}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Physical condition</dt>
                    <dd className="mt-0.5">
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#171717]">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${conditionDot.dot}`} />
                        {conditionDot.label}
                      </span>
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 4. System Identifiers */}
              <section
                className="bg-white border border-[#E5E5E5] rounded-lg p-4 flex flex-col gap-3"
                aria-label="System identifiers"
              >
                <h2 className="text-sm font-semibold text-[#171717]">System identifiers</h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">
                      Hostname / device account
                    </dt>
                    <dd className="font-mono font-num tabular-nums text-[13px] text-[#171717] mt-0.5">
                      {asset.laptopAccount || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#525252]">Domain username</dt>
                    <dd className="font-mono text-[13px] text-[#171717] mt-0.5">
                      {asset.username || "—"}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 5. Valuation & Depreciation */}
              {permissions.canViewFinancials && (
                <section
                  className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 flex flex-col gap-3"
                  aria-label="Valuation and depreciation"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#171717]">
                      Valuation &amp; depreciation
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-[#E5E5E5] text-xs font-medium text-[#525252]">
                      Finance only
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div>
                      <dt className="text-xs font-medium text-[#525252]">Purchase cost</dt>
                      <dd className="font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] mt-0.5">
                        {formatCurrency(asset.purchaseCost)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-[#525252]">Net book value</dt>
                      <dd className="font-mono font-num tabular-nums text-[13px] font-semibold text-[#097350] mt-0.5">
                        {formatCurrency(asset.netBookValue)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-[#525252]">Purchase date</dt>
                      <dd className="font-mono font-num tabular-nums text-[13px] text-[#171717] mt-0.5">
                        {formatDate(asset.purchaseDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-[#525252]">
                        Depreciation method &amp; life
                      </dt>
                      <dd className="font-mono font-num tabular-nums text-[13px] text-[#171717] mt-0.5">
                        {formatMethod(asset.depreciationMethod)} · {asset.usefulLifeMonths || 36} mos
                      </dd>
                    </div>
                  </dl>
                </section>
              )}

              {/* 6. Notes */}
              {asset.notes && (
                <section
                  className="bg-white border border-[#E5E5E5] rounded-lg p-4 flex flex-col gap-1"
                  aria-label="Asset notes"
                >
                  <h2 className="text-sm font-semibold text-[#171717]">Notes</h2>
                  <p className="text-[13px] text-[#525252] leading-relaxed whitespace-pre-wrap">
                    {asset.notes}
                  </p>
                </section>
              )}
            </div>
          )}

          {/* Tab: Photos */}
          {activeTab === "photos" && (
            <AssetPhotoGallery
              asset={asset}
              currentRole={currentRole}
              onPhotoUpdated={refreshAssetData}
            />
          )}

          {/* Tab: Assignment History */}
          {activeTab === "history" && (
            <div className="flex flex-col gap-3">
              {asset.assignments && asset.assignments.length > 0 ? (
                <div className="bg-white border border-[#E5E5E5] rounded-lg divide-y divide-[#F0F0F0]">
                  {asset.assignments.map((item) => (
                    <div key={item.id} className="p-4 flex flex-col gap-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F5E9EC] text-[#5B0017]">
                            {item.actionType}
                          </span>
                          <span className="font-semibold text-[#171717] truncate">
                            {item.employee ? item.employee.name : "Storage pool (returned)"}
                          </span>
                        </div>
                        <span className="font-mono font-num tabular-nums text-[11px] text-[#737373] shrink-0">
                          {formatDate(item.assignedAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#525252]">
                        {item.handoverDocRef && (
                          <span className="inline-flex items-center gap-1 font-mono font-num">
                            <FileText className="w-3 h-3 text-[#737373]" />
                            {item.handoverDocRef}
                          </span>
                        )}
                        <span>Condition: {item.conditionAtAction}</span>
                        {item.performedBy && <span>Officer: {item.performedBy}</span>}
                        {item.returnedAt && (
                          <span className="text-[#B45309]">
                            Returned: {formatDate(item.returnedAt)}
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-xs text-[#525252] bg-[#F5F5F5] px-2.5 py-1.5 rounded mt-0.5">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-[#737373] text-xs bg-white border border-[#E5E5E5] rounded-lg">
                  No assignment or handover records yet.
                </div>
              )}
            </div>
          )}

          {/* Tab: Audit Trail */}
          {activeTab === "audit" && (
            <div className="flex flex-col gap-3">
              {asset.historyLogs && asset.historyLogs.length > 0 ? (
                <div className="bg-white border border-[#E5E5E5] rounded-lg divide-y divide-[#F0F0F0]">
                  {asset.historyLogs.map((log) => (
                    <div key={log.id} className="p-4 text-xs flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#171717]">{log.action}</span>
                        <span className="font-mono font-num tabular-nums text-[11px] text-[#737373]">
                          {formatDate(log.createdAt)}
                        </span>
                      </div>
                      {log.notes && <p className="text-[#525252]">{log.notes}</p>}
                      {log.performedBy && (
                        <span className="text-[11px] text-[#737373]">By: {log.performedBy}</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-[#737373] text-xs bg-white border border-[#E5E5E5] rounded-lg">
                  No additional audit logs recorded.
                </div>
              )}
            </div>
          )}

          {/* Tab: QR Code */}
          {activeTab === "qr" && (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <div className="p-4 bg-white border border-[#E5E5E5] rounded-lg">
                <div className="w-40 h-40 flex items-center justify-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR for ${asset.assetTag}`}
                      className="w-36 h-36 object-contain"
                    />
                  ) : (
                    <QrCode className="w-24 h-24 text-[#171717]" />
                  )}
                </div>
              </div>

              <div>
                <p className="font-mono font-num tabular-nums text-sm font-semibold text-[#171717]">
                  {asset.assetTag}
                </p>
                <p className="font-mono font-num tabular-nums text-xs text-[#737373] mt-0.5">
                  {asset.model} · S/N {asset.serialNumber || "Unrecorded"}
                </p>
                {asset.qrCodeToken && (
                  <code className="text-[11px] font-mono bg-[#F5F5F5] text-[#525252] px-2.5 py-1 rounded border border-[#E5E5E5] inline-block mt-2">
                    {asset.qrCodeToken}
                  </code>
                )}
              </div>

              {onPrintLabel && (
                <button
                  type="button"
                  onClick={() => onPrintLabel(asset)}
                  className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#171717] text-white rounded-md text-[13px] font-medium hover:bg-[#333333] transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Print 50×25mm / 60×40mm label
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sticky Drawer Footer */}
        <footer className="px-6 py-4 border-t border-[#E5E5E5] bg-white flex items-center justify-between gap-2 shrink-0">
          <div>
            {onPrintLabel ? (
              <button
                type="button"
                onClick={() => onPrintLabel(asset)}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md bg-white text-[#171717] border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium transition-colors whitespace-nowrap"
              >
                <QrCode className="w-4 h-4 text-[#525252]" />
                <span>Print QR label</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-white text-[#171717] border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium transition-colors"
              >
                Close
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {permissions.canAssignAssets && onAssign && !asset.isArchived && (
              <button
                type="button"
                onClick={onAssign}
                className="inline-flex items-center justify-center h-9 px-3.5 rounded-md bg-white text-[#171717] border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium transition-colors whitespace-nowrap"
              >
                Assign / Transfer
              </button>
            )}

            {(permissions.canEditAssets || permissions.canEditFinancials) &&
              onEdit &&
              !asset.isArchived && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium transition-colors whitespace-nowrap"
                >
                  Edit asset
                </button>
              )}
          </div>
        </footer>
      </div>

      {/* Lightbox Modal */}
      {isLightboxOpen && asset.primaryPhoto && (
        <AssetPhotoLightboxModal
          photo={asset.primaryPhoto}
          allPhotos={asset.photos || [asset.primaryPhoto]}
          onClose={() => setIsLightboxOpen(false)}
          assetId={asset.id}
          currentRole={currentRole}
          onPhotoUpdated={refreshAssetData}
        />
      )}

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <AssetPhotoUploadModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          assetId={asset.id}
          assetTag={asset.assetTag}
          assetName={asset.assetName}
          onSuccess={() => {
            setIsUploadModalOpen(false);
            refreshAssetData();
          }}
        />
      )}
    </div>
  );
}
