"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { AssetDTO, CompanyDTO, UserRole, StockOpnameSessionDTO, StockOpnameItemDTO, PhysicalCondition } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import {
  getStockOpnameSessions,
  getStockOpnameSessionDetails,
  recordScan,
  deleteStockOpnameSession,
  exportStockOpnameToExcel,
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
  currentRole: UserRole;
  currentUserName?: string;
  onViewDetails: (asset: AssetDTO) => void;
  onOpenLabelModal: (assets: AssetDTO[]) => void;
}

export default function StockOpnameView({
  assets,
  companies,
  currentRole,
  currentUserName = "IT Auditor",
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

  // Modals state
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
      const list = await getStockOpnameSessions();
      setSessions(list || []);
    } catch (err) {
      console.error("Error loading Stock Opname sessions:", err);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  // Fetch single active session detail
  const fetchActiveSession = useCallback(async (id: string) => {
    setLoadingActiveSession(true);
    setActiveSessionError(null);
    try {
      const session = await getStockOpnameSessionDetails(id);
      if (session) {
        setActiveSession(session);
        if (session.locationScope && session.locationScope !== "ALL") {
          setCurrentScanLocation((prev) => prev || session.locationScope || "");
        }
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
    if (activeSessionId) {
      fetchActiveSession(activeSessionId);
    } else {
      setActiveSession(null);
      setPendingAudit(null);
      setIsScannerPaused(false);
      setAuditSuccessConfirmation(null);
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
      const expEmpName = existingItem?.expectedEmployee?.name || matchedAsset.assignedEmployee?.name || "Unassigned";

      const initActualLocation = currentScanLocation || expLocation;
      const initActualCondition = currentScanCondition || expCondition;

      setPendingAudit({
        asset: matchedAsset,
        sessionItem: existingItem,
        isUnexpected: !existingItem,
        expectedLocation: expLocation,
        expectedCondition: expCondition,
        expectedEmployeeName: expEmpName,
        actualLocation: initActualLocation,
        actualCondition: initActualCondition,
        actualNotes: "",
        rawScannedText: scannedRaw,
        hasLocationMismatch: initActualLocation.trim().toLowerCase() !== expLocation.trim().toLowerCase(),
        hasConditionMismatch: initActualCondition !== expCondition,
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
        employeeId: pendingAudit.sessionItem?.expectedEmployeeId || pendingAudit.asset.assignedEmployeeId || null,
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

      // Display Confirmation card with "Scan Next Asset" button
      setAuditSuccessConfirmation({
        assetTag: pendingAudit.asset.assetTag,
        assetName: pendingAudit.asset.assetName,
        status: res.result?.status || (pendingAudit.hasLocationMismatch ? "MISMATCH_LOCATION" : "VERIFIED"),
        location: pendingAudit.actualLocation,
        condition: pendingAudit.actualCondition,
        isUnexpected: pendingAudit.isUnexpected,
        timestamp: new Date().toLocaleTimeString(),
        message: res.isOffline ? "Audit queued in local offline storage" : "Audit verified & saved to PostgreSQL database",
      });

      setPendingAudit(null);
      fetchActiveSession(activeSessionId);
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

    return (
      <div className="space-y-6">
        {/* Top Breadcrumb & Control Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E5E5E5]">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveSessionId(null)}
              className="p-2 rounded-md border border-[#E5E5E5] bg-white hover:bg-[#F5F5F5] text-[#525252] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-num text-xs font-semibold px-2 py-0.5 rounded bg-[#171717] text-white">
                  {activeSession.sessionNumber}
                </span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    isCompleted
                      ? "bg-[#EBF9F4] text-[#097350]"
                      : "bg-[#EEF2FC] text-[#283890]"
                  }`}
                >
                  {activeSession.status}
                </span>
                {activeSession.company && (
                  <EntityBadge code={activeSession.company.code} prefix="Entity:" size="xs" />
                )}
              </div>
              <h2 className="text-base font-semibold text-[#171717] mt-1">{activeSession.title}</h2>
              <p className="text-xs text-[#737373]">
                Auditor: <strong>{activeSession.conductedBy || currentUserName}</strong> • Scope:{" "}
                {activeSession.locationScope || "All Locations"} • {activeSession.categoryScope || "All Categories"}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const sessionAssets = (activeSession.items || []).map((i) => i.asset);
                onOpenLabelModal(sessionAssets);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E5E5] text-[#525252] rounded-md text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-[#737373]" />
              Print QR Labels
            </button>

            <button
              type="button"
              onClick={() => handleExportSession(activeSession.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E5E5E5] text-[#525252] rounded-md text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#737373]" />
              Export Excel
            </button>

            {!isCompleted && permissions.canReconcileStockOpname && (
              <button
                type="button"
                onClick={() => setIsReconcileModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#097350] text-white rounded-md text-xs font-semibold hover:bg-[#075c40] transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Reconcile Inventory
              </button>
            )}
          </div>
        </div>

        {/* Progress & Discrepancy KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          <div className="bg-white p-3 rounded-lg border border-[#E5E5E5]">
            <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
              Audit Progress
            </span>
            <div className="text-lg font-bold font-num text-[#5B0017] mt-1">
              {stats.progressPercentage}%
            </div>
            <div className="w-full bg-[#F0F0F0] rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div
                className="bg-[#5B0017] h-1.5 rounded-full transition-all"
                style={{ width: `${stats.progressPercentage}%` }}
              />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-[#E5E5E5]">
            <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
              Expected
            </span>
            <div className="text-lg font-bold font-num text-[#171717] mt-1">{stats.totalExpected}</div>
            <span className="text-[10px] text-[#737373]">Snapshot scope</span>
          </div>

          <div className="bg-white p-3 rounded-lg border border-[#E5E5E5]">
            <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
              Scanned
            </span>
            <div className="text-lg font-bold font-num text-[#3C61BE] mt-1">{stats.scannedCount}</div>
            <span className="text-[10px] text-[#737373]">Physical scans</span>
          </div>

          <div className="bg-white p-3 rounded-lg border border-[#1BB17D]/30 bg-[#EBF9F4]/40">
            <span className="text-[10px] font-semibold text-[#097350] uppercase tracking-tight block">
              Verified
            </span>
            <div className="text-lg font-bold font-num text-[#097350] mt-1">{stats.verifiedCount}</div>
            <span className="text-[10px] text-[#097350]/80">Matched 100%</span>
          </div>

          <div className="bg-white p-3 rounded-lg border border-amber-200 bg-amber-50/30">
            <span className="text-[10px] font-semibold text-amber-700 uppercase tracking-tight block">
              Location Diff
            </span>
            <div className="text-lg font-bold font-num text-amber-700 mt-1">
              {stats.locationMismatchCount}
            </div>
            <span className="text-[10px] text-amber-700/80">Room mismatch</span>
          </div>

          <div className="bg-white p-3 rounded-lg border border-amber-200 bg-amber-50/30">
            <span className="text-[10px] font-semibold text-amber-700 uppercase tracking-tight block">
              User Diff
            </span>
            <div className="text-lg font-bold font-num text-amber-700 mt-1">{stats.userMismatchCount}</div>
            <span className="text-[10px] text-amber-700/80">Custodian diff</span>
          </div>

          <div className={`p-3 rounded-lg border ${
            isCompleted ? "bg-rose-50/30 border-rose-200" : "bg-white border-[#E5E5E5]"
          }`}>
            <span className={`text-[10px] font-semibold uppercase tracking-tight block ${
              isCompleted ? "text-[#E51227]" : "text-[#737373]"
            }`}>
              {isCompleted ? "Missing" : "Pending"}
            </span>
            <div className={`text-lg font-bold font-num mt-1 ${
              isCompleted ? "text-[#E51227]" : "text-[#171717]"
            }`}>
              {stats.totalExpected - stats.scannedCount}
            </div>
            <span className="text-[10px] text-[#737373]">
              {isCompleted ? "Reconciled missing" : "Not yet scanned"}
            </span>
          </div>

          <div className="bg-white p-3 rounded-lg border border-[#3C61BE]/30 bg-[#EEF2FC]/40">
            <span className="text-[10px] font-semibold text-[#283890] uppercase tracking-tight block">
              Unexpected
            </span>
            <div className="text-lg font-bold font-num text-[#3C61BE] mt-1">{stats.unexpectedCount}</div>
            <span className="text-[10px] text-[#283890]/80">Extra found</span>
          </div>
        </div>

        {/* Live Scanner Dock & Configuration */}
        {!isCompleted && (
          <div className="space-y-3">
            {/* Auditor Field Configuration Banner */}
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#737373]" />
                  <span className="font-semibold text-[#525252]">Scan Location:</span>
                  <input
                    type="text"
                    value={currentScanLocation}
                    onChange={(e) => setCurrentScanLocation(e.target.value)}
                    placeholder="e.g. Floor 4 Server Room"
                    className="px-2.5 py-1 text-xs border border-[#E5E5E5] rounded-md bg-white focus:border-[#5B0017] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#525252]">Observed Condition:</span>
                  <Select
                    size="compact"
                    value={currentScanCondition}
                    onValueChange={(val) => setCurrentScanCondition(val as PhysicalCondition)}
                    aria-label="Current scan condition"
                    className="min-w-[125px]"
                    options={[
                      { value: "EXCELLENT", label: "EXCELLENT" },
                      { value: "GOOD", label: "GOOD" },
                      { value: "FAIR", label: "FAIR" },
                      { value: "POOR", label: "POOR" },
                      { value: "DAMAGED", label: "DAMAGED" },
                    ]}
                  />
                </div>
              </div>

              <div className="text-[11px] text-[#737373]">
                Auditing as: <strong className="text-[#171717]">{activeSession.conductedBy || currentUserName}</strong>
              </div>
            </div>

            <StockOpnameAuditReviewPanel
              pendingAudit={pendingAudit}
              auditSuccessConfirmation={auditSuccessConfirmation}
              sessionNumber={activeSession.sessionNumber}
              auditorName={activeSession.conductedBy || currentUserName}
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
              isPaused={isScannerPaused}
              activeSessionId={activeSession.id}
              defaultLocation={currentScanLocation}
              placeholder="Scan QR or enter Asset Tag (e.g. GMD-NB-001) / Serial / Asset ID..."
            />
          </div>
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
