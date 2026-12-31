"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { AssetDTO, CompanyDTO, EmployeeDTO, UserRole, StockOpnameSessionDTO, StockOpnameItemDTO, PhysicalCondition } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import {
  getStockOpnameSessions,
  getStockOpnameSessionDetails,
  recordScan,
  deleteStockOpnameSession,
  exportStockOpnameToExcel,
  computeSessionStats,
} from "@/frontend/services/stockOpnameService";
import { findAssetByIdentifier } from "@/frontend/services/assetService";
import { parseQRScanInput } from "@/shared/qrcode";
import QRCameraScanner, { QRCameraScannerHandle } from "@/frontend/components/QRCameraScanner";
import NewStockOpnameModal from "@/frontend/components/NewStockOpnameModal";
import ReconcileModal from "@/frontend/components/ReconcileModal";
import {
  ShieldCheck,
  Printer,
  ArrowLeft,
  Download,
  MapPin,
  RefreshCw,
  AlertCircle,
  Trash2,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { useToast } from "@/frontend/components/ui/ToastProvider";
import { PendingAuditState, ConfirmedAuditState } from "@/frontend/components/stock-opname/types";
import StockOpnameAuditReviewPanel from "@/frontend/components/stock-opname/StockOpnameAuditReviewPanel";
import StockOpnameItemsTable from "@/frontend/components/stock-opname/StockOpnameItemsTable";
import StockOpnameSessionList from "@/frontend/components/stock-opname/StockOpnameSessionList";

interface StockOpnameViewProps {
  assets: AssetDTO[];
  companies: CompanyDTO[];
  employees?: EmployeeDTO[];
  currentRole: UserRole;
  currentUserName?: string;
  selectedCompanyId?: string;
  onDataMutated?: () => void;
  onViewDetails: (asset: AssetDTO) => void;
  onOpenLabelModal: (assets: AssetDTO[]) => void;
}

export default function StockOpnameView({
  assets,
  companies,
  employees = [],
  currentRole,
  currentUserName = "IT Auditor",
  selectedCompanyId,
  onDataMutated,
  onViewDetails,
  onOpenLabelModal,
}: StockOpnameViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const toast = useToast();
  const [sessionPendingDelete, setSessionPendingDelete] = useState<StockOpnameSessionDTO | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<StockOpnameSessionDTO[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const paramId = params.get("auditSession");
      if (paramId) return paramId;
      return sessionStorage.getItem("active_stock_opname_id") || null;
    }
    return null;
  });
  const [activeSession, setActiveSession] = useState<StockOpnameSessionDTO | null>(null);
  const [loadingActiveSession, setLoadingActiveSession] = useState(false);
  const [activeSessionError, setActiveSessionError] = useState<string | null>(null);

  // Synchronize activeSessionId with URL and sessionStorage for persistence across page refresh
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (activeSessionId) {
        sessionStorage.setItem("active_stock_opname_id", activeSessionId);
        const url = new URL(window.location.href);
        if (url.searchParams.get("auditSession") !== activeSessionId) {
          url.searchParams.set("auditSession", activeSessionId);
          window.history.replaceState({}, "", url.toString());
        }
      } else {
        sessionStorage.removeItem("active_stock_opname_id");
        const url = new URL(window.location.href);
        if (url.searchParams.has("auditSession")) {
          url.searchParams.delete("auditSession");
          window.history.replaceState({}, "", url.toString());
        }
      }
    }
  }, [activeSessionId]);

  // Clear ?auditSession= query param on unmount so it does not linger on other views
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (url.searchParams.has("auditSession")) {
          url.searchParams.delete("auditSession");
          window.history.replaceState({}, "", url.toString());
        }
      }
    };
  }, []);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);

  // Active Session Scan Controls
  const [currentScanLocation, setCurrentScanLocation] = useState<string>("");
  const [currentScanCondition, setCurrentScanCondition] = useState<PhysicalCondition>("GOOD");

  // Review & Confirmation Workflow State
  const scannerRef = useRef<QRCameraScannerHandle | null>(null);
  const [pendingAudit, setPendingAudit] = useState<PendingAuditState | null>(null);
  const [isScannerPaused, setIsScannerPaused] = useState(false);
  const [isConfirmingAudit, setIsConfirmingAudit] = useState(false);
  const [auditSuccessConfirmation, setAuditSuccessConfirmation] = useState<ConfirmedAuditState | null>(null);

  // Fetch all sessions
  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const companyFilter =
        selectedCompanyId && selectedCompanyId !== "ALL"
          ? selectedCompanyId
          : undefined;
      const list = await getStockOpnameSessions(companyFilter);
      setSessions(list || []);
    } catch (err) {
      console.error("Error loading Stock Opname sessions:", err);
    } finally {
      setLoadingSessions(false);
    }
  }, [selectedCompanyId]);

  // Fetch single active session detail
  const fetchActiveSession = useCallback(async (id: string) => {
    setLoadingActiveSession(true);
    setActiveSessionError(null);
    try {
      const session = await getStockOpnameSessionDetails(id);
      if (session) {
        setActiveSession(session);
        setCurrentScanLocation(
          session.locationScope && session.locationScope !== "ALL" ? session.locationScope : ""
        );
      } else {
        setActiveSession(null);
        setActiveSessionError("Could not retrieve audit session details. The session may have been removed or access restricted.");
      }
    } catch (err: any) {
      console.error("Error loading active session details:", err);
      setActiveSession(null);
      setActiveSessionError(err?.message || "Failed to load audit session details.");
    } finally {
      setLoadingActiveSession(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    setCurrentScanLocation("");
    setCurrentScanCondition("GOOD");
    setPendingAudit(null);
    setIsScannerPaused(false);
    setAuditSuccessConfirmation(null);
    if (activeSessionId) {
      fetchActiveSession(activeSessionId);
    } else {
      setActiveSession(null);
    }
  }, [activeSessionId, fetchActiveSession]);

  // Handle Scan Detection: Parses QR/Barcode/Tag, pauses decoding, and opens Review Panel (WITHOUT saving)
  const handleScanSubmit = async (scannedRaw: string, isOfflineSync?: boolean) => {
    if (!activeSessionId) return { success: false, message: "No active session selected" };

    try {
      const parsed = parseQRScanInput(scannedRaw);
      const rawTrimmed = scannedRaw.trim();
      const rawLower = rawTrimmed.toLowerCase();
      const tagToMatch = (parsed.assetTag || rawTrimmed).toLowerCase();
      const tokenToMatch = parsed.qrCodeToken ? parsed.qrCodeToken.toLowerCase() : "";

      let targetAssetId = parsed.assetId;
      let matchedAsset: AssetDTO | null = null;
      let existingItem: StockOpnameItemDTO | null = null;

      // 1. Search in active session items snapshot
      if (activeSession?.items && activeSession.items.length > 0) {
        const itemMatch = activeSession.items.find((i) => {
          const a = i.asset;
          if (!a) return false;
          return (
            (targetAssetId && a.id === targetAssetId) ||
            a.id === rawTrimmed ||
            a.assetTag.toLowerCase() === tagToMatch ||
            a.assetTag.toLowerCase() === rawLower ||
            (a.serialNumber && a.serialNumber.toLowerCase() === rawLower) ||
            (a.qrCodeToken && a.qrCodeToken.toLowerCase() === rawLower) ||
            (tokenToMatch && a.qrCodeToken && a.qrCodeToken.toLowerCase() === tokenToMatch)
          );
        });

        if (itemMatch && itemMatch.asset) {
          targetAssetId = itemMatch.asset.id;
          matchedAsset = itemMatch.asset;
          existingItem = itemMatch;
        }
      }

      // 2. Search in loaded inventory assets prop
      if (!matchedAsset) {
        const assetMatch = assets.find(
          (a) =>
            a.id === rawTrimmed ||
            a.assetTag.toLowerCase() === tagToMatch ||
            a.assetTag.toLowerCase() === rawLower ||
            (a.serialNumber && a.serialNumber.toLowerCase() === rawLower) ||
            (a.qrCodeToken && a.qrCodeToken.toLowerCase() === rawLower) ||
            (tokenToMatch && a.qrCodeToken && a.qrCodeToken.toLowerCase() === tokenToMatch)
        );
        if (assetMatch) {
          targetAssetId = assetMatch.id;
          matchedAsset = assetMatch;
        }
      }

      // 3. Remote fallback lookup via service layer if not found locally
      if (!matchedAsset) {
        const remoteAsset = await findAssetByIdentifier(rawTrimmed);
        if (remoteAsset) {
          matchedAsset = remoteAsset;
          targetAssetId = matchedAsset.id;
        }
      }

      // 4. Validate that a legitimate asset was identified
      if (!matchedAsset) {
        return {
          success: false,
          message: `Asset "${scannedRaw}" not found in inventory. Please verify tag or serial number.`,
        };
      }

      // MANDATORY UX REQUIREMENT: DO NOT SAVE AUDIT YET!
      // Immediately pause QR decoding, hide camera preview, and open the Review Panel.
      const expLocation = existingItem?.expectedLocation || matchedAsset.location || "HQ";
      const expCondition = (existingItem?.expectedCondition || matchedAsset.physicalCondition || "GOOD") as PhysicalCondition;
      const expEmpId = existingItem?.expectedEmployeeId ?? matchedAsset.assignedEmployeeId ?? null;
      const expEmpName = existingItem?.expectedEmployee?.name || matchedAsset.assignedEmployee?.name || "Unassigned";

      const initActualLocation = currentScanLocation || expLocation;
      const initActualCondition = currentScanCondition || expCondition;

      setPendingAudit({
        asset: matchedAsset,
        sessionItem: existingItem,
        isUnexpected: !existingItem,
        expectedLocation: expLocation,
        expectedCondition: expCondition,
        expectedEmployeeId: expEmpId,
        expectedEmployeeName: expEmpName,
        actualLocation: initActualLocation,
        actualCondition: initActualCondition,
        actualEmployeeId: expEmpId,
        actualNotes: "",
        rawScannedText: scannedRaw,
        hasLocationMismatch: initActualLocation.trim().toLowerCase() !== expLocation.trim().toLowerCase(),
        hasConditionMismatch: initActualCondition !== expCondition,
        hasUserMismatch: false,
      });

      setIsScannerPaused(true);
      setAuditSuccessConfirmation(null);

      return {
        success: true,
        message: `Asset ${matchedAsset.assetTag} detected. Review details and click Confirm Audit.`,
      };
    } catch (err: any) {
      return { success: false, message: err.message || "Failed to process asset scan." };
    }
  };

  // Action: Rescan (closes review panel, discards pending scan, resumes camera)
  const handleRescan = () => {
    setPendingAudit(null);
    setIsScannerPaused(false);
    scannerRef.current?.resumeScanning();
  };

  // Action: Cancel (discards pending scan, closes review panel, turns camera off)
  const handleCancelAudit = () => {
    setPendingAudit(null);
    setIsScannerPaused(false);
    scannerRef.current?.stopCamera();
  };

  // Action: Confirm Audit (records audit ONCE, stops camera, shows confirmation)
  const handleConfirmAudit = async () => {
    if (!pendingAudit || !activeSessionId || isConfirmingAudit) return;
    setIsConfirmingAudit(true);

    try {
      const res = await recordScan(activeSessionId, pendingAudit.asset.id, {
        location: pendingAudit.actualLocation || "HQ",
        condition: pendingAudit.actualCondition,
        employeeId: pendingAudit.actualEmployeeId ?? null,
        notes: pendingAudit.actualNotes ? `${pendingAudit.actualNotes} (Audited by ${currentUserName})` : `Audited by ${currentUserName}`,
      });

      if (res.error) {
        toast.error("Failed to record audit", res.error);
        setIsConfirmingAudit(false);
        return;
      }

      // Stop camera once confirmed
      scannerRef.current?.stopCamera();
      setIsScannerPaused(false);

      const optimisticStatus =
        res.result?.status ||
        (pendingAudit.isUnexpected
          ? "UNEXPECTED"
          : pendingAudit.hasUserMismatch
            ? "MISMATCH_USER"
            : pendingAudit.hasLocationMismatch
              ? "MISMATCH_LOCATION"
              : "VERIFIED");

      // Display Confirmation card with "Scan Next Asset" button
      setAuditSuccessConfirmation({
        assetTag: pendingAudit.asset.assetTag,
        assetName: pendingAudit.asset.assetName,
        status: optimisticStatus,
        location: pendingAudit.actualLocation,
        condition: pendingAudit.actualCondition,
        isUnexpected: pendingAudit.isUnexpected,
        timestamp: new Date().toLocaleTimeString(),
        message: res.isOffline ? "Audit queued in local offline storage" : "Audit verified & saved to PostgreSQL database",
      });

      if (res.isOffline) {
        // Skip remote refetch while offline; optimistically update local session items & stats
        const confirmed = pendingAudit;
        const nowIso = new Date().toISOString();
        setActiveSession((prev) => {
          if (!prev) return prev;
          const existingItems = prev.items || [];
          const foundIdx = existingItems.findIndex((i) => i.assetId === confirmed.asset.id);
          const actualEmp = confirmed.actualEmployeeId
            ? employees.find((e) => e.id === confirmed.actualEmployeeId) || null
            : null;
          let updatedItems: StockOpnameItemDTO[];
          if (foundIdx >= 0) {
            updatedItems = existingItems.map((item, idx) =>
              idx === foundIdx
                ? {
                    ...item,
                    scannedAt: nowIso,
                    scannedBy: currentUserName,
                    verificationStatus: optimisticStatus as any,
                    actualLocation: confirmed.actualLocation,
                    actualCondition: confirmed.actualCondition,
                    actualEmployeeId: confirmed.actualEmployeeId,
                    actualEmployee: actualEmp,
                    scanCount: (item.scanCount || 0) + 1,
                    notes: confirmed.actualNotes || item.notes,
                  }
                : item
            );
          } else {
            const newItem: StockOpnameItemDTO = {
              id: `offline_${Date.now()}`,
              sessionId: prev.id,
              assetId: confirmed.asset.id,
              asset: confirmed.asset,
              expectedLocation: confirmed.expectedLocation,
              expectedEmployeeId: confirmed.expectedEmployeeId,
              expectedCondition: confirmed.expectedCondition,
              scannedAt: nowIso,
              scannedBy: currentUserName,
              verificationStatus: "UNREGISTERED",
              actualLocation: confirmed.actualLocation,
              actualCondition: confirmed.actualCondition,
              actualEmployeeId: confirmed.actualEmployeeId,
              actualEmployee: actualEmp,
              isUnexpected: true,
              scanCount: 1,
              reconciled: false,
              notes: confirmed.actualNotes || undefined,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            updatedItems = [newItem, ...existingItems];
          }
          return {
            ...prev,
            items: updatedItems,
            stats: computeSessionStats(updatedItems),
          };
        });
        setPendingAudit(null);
      } else {
        setPendingAudit(null);
        fetchActiveSession(activeSessionId);
      }
    } catch (err: any) {
      toast.error(
        "Audit scan failed",
        err.message || "Could not record audit scan due to a network or database error."
      );
    } finally {
      setIsConfirmingAudit(false);
    }
  };

  // Action: Scan Next Asset (resets confirmation and opens camera)
  const handleScanNext = () => {
    setAuditSuccessConfirmation(null);
    setPendingAudit(null);
    setIsScannerPaused(false);
    scannerRef.current?.startCamera();
  };

  // Delete an in-progress session
  const handleDeleteSession = (session: StockOpnameSessionDTO, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessionPendingDelete(session);
  };

  const handleConfirmDeleteSession = async () => {
    if (!sessionPendingDelete) return;
    const session = sessionPendingDelete;
    setDeletingSession(true);

    try {
      const res = await deleteStockOpnameSession(session.id);
      if (res.success) {
        if (activeSessionId === session.id) setActiveSessionId(null);
        setSessionPendingDelete(null);
        toast.success("Audit session deleted", `${session.sessionNumber} (${session.title})`);
        fetchSessions();
      } else {
        toast.error("Failed to delete session", res.error || "Unexpected error.");
      }
    } finally {
      setDeletingSession(false);
    }
  };

  const handleExportSession = async (sessionId: string) => {
    if (!permissions.canExportAssets) return;
    const res = await exportStockOpnameToExcel(sessionId);
    if (!res.success) {
      toast.error("Export failed", res.error || "Could not load session details for export.");
    }
  };

  // -------------------------------------------------------------
  // VIEW: ACTIVE SESSION DETAIL
  // -------------------------------------------------------------
  if (activeSessionId && loadingActiveSession && !activeSession) {
    return (
      <div className="bg-white rounded-lg border border-[#E5E5E5] p-12 text-center space-y-3">
        <RefreshCw className="w-8 h-8 text-[#5B0017] animate-spin mx-auto" />
        <h3 className="text-sm font-semibold text-[#171717]">Opening Audit Session...</h3>
        <p className="text-xs text-[#737373]">Retrieving physical audit scope, snapshot items, and scan logs</p>
      </div>
    );
  }

  if (activeSessionId && !activeSession && !loadingActiveSession) {
    return (
      <div className="bg-white rounded-lg border border-rose-200 p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-[#E51227] mx-auto" />
        <h3 className="text-sm font-semibold text-[#171717]">Unable to Open Audit Session</h3>
        <p className="text-xs text-[#525252] max-w-md mx-auto">
          {activeSessionError || "The requested audit session could not be loaded or may belong to another entity."}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setActiveSessionId(null)}
            className="px-4 py-2 bg-[#5B0017] text-white rounded-md text-xs font-semibold hover:bg-[#881237] transition-colors"
          >
            Back to Audit Sessions
          </button>
          <button
            type="button"
            onClick={() => fetchActiveSession(activeSessionId)}
            className="px-4 py-2 bg-white text-[#525252] rounded-md text-xs font-medium hover:bg-[#F5F5F5] transition-colors border border-[#E5E5E5]"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  if (activeSessionId && activeSession) {
    const stats = activeSession.stats || {
      totalExpected: 0,
      scannedCount: 0,
      verifiedCount: 0,
      locationMismatchCount: 0,
      userMismatchCount: 0,
      missingCount: 0,
      unexpectedCount: 0,
      duplicateScansCount: 0,
      progressPercentage: 0,
    };

    const isCompleted = activeSession.status === "COMPLETED";
    const pendingOrMissingCount = Math.max(0, stats.totalExpected - stats.scannedCount);

    return (
      <div className="flex flex-col gap-5">
        {/* 1. Session Header Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5]">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveSessionId(null)}
              aria-label="Back to Stock Opname sessions"
              className="w-9 h-9 rounded-md border border-[#E5E5E5] bg-white hover:bg-[#F5F5F5] text-[#525252] hover:text-[#171717] flex items-center justify-center transition-colors shrink-0 mt-0.5"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-num tabular-nums text-xs font-medium px-2 py-0.5 rounded bg-[#171717] text-white">
                  {activeSession.sessionNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${
                    isCompleted
                      ? "bg-[#EBF9F4] text-[#097350]"
                      : "bg-[#EEF2FC] text-[#3C61BE]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isCompleted ? "bg-[#1BB17D]" : "bg-[#3C61BE]"
                    }`}
                  />
                  {isCompleted ? "Completed" : "In progress"}
                </span>
                {activeSession.company && (
                  <EntityBadge code={activeSession.company.code} size="xs" showDot />
                )}
              </div>
              <h2 className="text-lg leading-6 tracking-[-0.01em] font-semibold text-[#171717] mt-1.5">
                {activeSession.title}
              </h2>
              <p className="text-[13px] text-[#525252] mt-0.5">
                Auditor: <span className="font-medium text-[#171717]">{activeSession.conductedBy || currentUserName}</span> · Scope:{" "}
                {activeSession.locationScope || "All locations"} · {activeSession.categoryScope || "All categories"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const sessionAssets = (activeSession.items || []).map((i) => i.asset);
                onOpenLabelModal(sessionAssets);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#E5E5E5] text-[#171717] rounded-md text-[13px] font-medium hover:bg-[#F5F5F5] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
              <span>Print QR labels</span>
            </button>

            {permissions.canExportAssets && (
              <button
                type="button"
                onClick={() => handleExportSession(activeSession.id)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#E5E5E5] text-[#171717] rounded-md text-[13px] font-medium hover:bg-[#F5F5F5] transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#525252]" strokeWidth={1.75} />
                <span>Export Excel</span>
              </button>
            )}

            {!isCompleted && permissions.canReconcileStockOpname && (
              <button
                type="button"
                onClick={() => setIsReconcileModalOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#097350] text-white rounded-md text-[13px] font-medium hover:bg-[#075c40] transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                <span>Reconcile inventory</span>
              </button>
            )}
          </div>
        </section>

        {/* 2. Unified Progress & Discrepancy Summary Strip */}
        <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F0F0F0] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-sm font-semibold text-[#171717]">Audit completion</span>
              <span className="font-mono font-num tabular-nums text-sm font-semibold text-[#5B0017]">
                {stats.progressPercentage}%
              </span>
              <span className="font-mono font-num tabular-nums text-xs text-[#737373]">
                ({stats.scannedCount} of {stats.totalExpected} assets scanned)
              </span>
            </div>
            <div
              className="flex-1 min-w-[200px] max-w-md h-2 rounded-full bg-[#F0F0F0] overflow-hidden"
              role="progressbar"
              aria-valuenow={stats.progressPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[#5B0017] transition-all"
                style={{ width: `${Math.min(100, stats.progressPercentage)}%` }}
              />
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0]">
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">Expected</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#171717]">
                {stats.totalExpected}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">Scanned</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#3C61BE]">
                {stats.scannedCount}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">Verified</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#097350]">
                {stats.verifiedCount}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">Location diff</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#B45309]">
                {stats.locationMismatchCount}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">User diff</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#B45309]">
                {stats.userMismatchCount}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">
                {isCompleted ? "Missing" : "Pending"}
              </dt>
              <dd
                className={`mt-1 text-xl font-semibold font-mono font-num tabular-nums ${
                  isCompleted ? "text-[#E51227]" : "text-[#525252]"
                }`}
              >
                {pendingOrMissingCount}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs font-medium text-[#525252]">Unexpected</dt>
              <dd className="mt-1 text-xl font-semibold font-mono font-num tabular-nums text-[#3C61BE]">
                {stats.unexpectedCount}
              </dd>
            </div>
          </dl>
        </section>

        {/* 3. Live Scanner & Field Config Card */}
        {!isCompleted && permissions.canManageStockOpname && (
          <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
            {/* Compact Field Config Strip */}
            <div className="px-5 py-3 bg-[#F5F5F5] border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#737373] shrink-0" />
                  <label
                    htmlFor="stock-opname-scan-location"
                    className="text-xs font-medium text-[#525252] whitespace-nowrap"
                  >
                    Scan location
                  </label>
                  <input
                    id="stock-opname-scan-location"
                    type="text"
                    value={currentScanLocation}
                    onChange={(e) => setCurrentScanLocation(e.target.value)}
                    placeholder="e.g. Floor 4 Server Room"
                    className="h-8 w-52 px-2.5 text-[13px] border border-[#E5E5E5] rounded-md bg-white text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#525252] whitespace-nowrap">
                    Observed condition
                  </span>
                  <Select
                    size="compact"
                    value={currentScanCondition}
                    onValueChange={(val) => setCurrentScanCondition(val as PhysicalCondition)}
                    aria-label="Current scan condition"
                    className="min-w-[130px]"
                    options={[
                      { value: "EXCELLENT", label: "Excellent" },
                      { value: "GOOD", label: "Good" },
                      { value: "FAIR", label: "Fair" },
                      { value: "POOR", label: "Poor" },
                      { value: "DAMAGED", label: "Damaged" },
                    ]}
                  />
                </div>
              </div>

              <div className="text-xs font-mono tabular-nums text-[#525252]">
                Auditing as{" "}
                <strong className="font-medium text-[#171717]">
                  {activeSession.conductedBy || currentUserName}
                </strong>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-4">
              <StockOpnameAuditReviewPanel
                pendingAudit={pendingAudit}
                auditSuccessConfirmation={auditSuccessConfirmation}
                sessionNumber={activeSession.sessionNumber}
                auditorName={activeSession.conductedBy || currentUserName}
                employees={employees}
                isConfirming={isConfirmingAudit}
                onChangePending={setPendingAudit}
                onConfirm={handleConfirmAudit}
                onRescan={handleRescan}
                onCancel={handleCancelAudit}
                onScanNext={handleScanNext}
              />

              {/* Camera & Barcode Scanner Component */}
              <QRCameraScanner
                ref={scannerRef}
                onScan={handleScanSubmit}
                onOfflineSynced={() => fetchActiveSession(activeSession.id)}
                isPaused={isScannerPaused}
                activeSessionId={activeSession.id}
                defaultLocation={currentScanLocation}
                placeholder="Scan barcode or enter asset tag / serial number..."
              />
            </div>
          </section>
        )}

        <StockOpnameItemsTable
          sessionId={activeSession.id}
          items={activeSession.items || []}
          stats={stats}
          isCompleted={isCompleted}
          onViewDetails={onViewDetails}
        />

        {/* Reconcile Modal */}
        <ReconcileModal
          isOpen={isReconcileModalOpen}
          onClose={() => setIsReconcileModalOpen(false)}
          session={activeSession}
          onSuccess={() => {
            fetchActiveSession(activeSession.id);
            fetchSessions();
            onDataMutated?.();
          }}
        />
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW: ALL SESSIONS LISTING
  // -------------------------------------------------------------
  return (
    <>
      <StockOpnameSessionList
        sessions={sessions}
        loading={loadingSessions}
        canManage={permissions.canManageStockOpname}
        canExport={permissions.canExportAssets}
        assets={assets}
        onRefresh={fetchSessions}
        onSelectSession={setActiveSessionId}
        onOpenNewSession={() => setIsNewModalOpen(true)}
        onOpenLabelModal={onOpenLabelModal}
        onExportSession={handleExportSession}
        onDeleteSession={handleDeleteSession}
      />

      {/* New Session Modal */}
      <NewStockOpnameModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        companies={companies}
        assets={assets}
        currentUserName={currentUserName}
        defaultCompanyId={selectedCompanyId}
        onSuccess={() => {
          fetchSessions();
        }}
      />

      {/* Delete Session Confirmation */}
      {sessionPendingDelete && (
        <ConfirmActionModal
          isOpen={Boolean(sessionPendingDelete)}
          onClose={() => !deletingSession && setSessionPendingDelete(null)}
          onConfirm={handleConfirmDeleteSession}
          loading={deletingSession}
          tone="danger"
          icon={<Trash2 className="w-5 h-5" />}
          title="Delete stock opname session"
          description="This permanently removes the in-progress audit session and all recorded scan items."
          confirmLabel="Delete session"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Session</span>
            <span className="text-xs font-mono tabular-nums font-medium text-[#171717] text-right">
              {sessionPendingDelete.sessionNumber}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Title</span>
            <span className="text-[13px] font-semibold text-[#171717] text-right">
              {sessionPendingDelete.title}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Recorded scans</span>
            <span className="text-xs font-mono tabular-nums text-[#525252] text-right">
              {sessionPendingDelete.stats?.scannedCount ?? 0} / {sessionPendingDelete.stats?.totalExpected ?? 0}
            </span>
          </div>
        </ConfirmActionModal>
      )}
    </>
  );
}
