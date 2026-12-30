"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  AssetDTO,
  EmployeeDTO,
  AssignmentAction,
  PhysicalCondition,
} from "@/shared/types";
import { performAssignment } from "@/frontend/services/assignmentService";
import { uploadAssetPhoto } from "@/frontend/services/photoService";
import {
  X,
  UserCheck,
  ArrowRightLeft,
  CornerDownLeft,
  RefreshCw,
  AlertCircle,
  Camera,
  Image as ImageIcon,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface AssetAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: AssetDTO | null;
  allAssets?: AssetDTO[];
  initialActionType?: AssignmentAction;
  initialEmployeeId?: string;
  employees: EmployeeDTO[];
  onSuccess: () => void;
}

const ACTION_OPTIONS: Array<{
  id: AssignmentAction;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "ASSIGN", label: "Assign to employee", icon: UserCheck },
  { id: "TRANSFER", label: "Transfer custody", icon: ArrowRightLeft },
  { id: "RETURN", label: "Return to storage", icon: CornerDownLeft },
  { id: "REPLACEMENT", label: "Mark for replacement", icon: RefreshCw },
];

export default function AssetAssignModal({
  isOpen,
  onClose,
  asset,
  allAssets = [],
  initialActionType = "ASSIGN",
  initialEmployeeId,
  employees,
  onSuccess,
}: AssetAssignModalProps) {
  const toast = useToast();
  const [selectedAssetId, setSelectedAssetId] = useState<string>("");
  const [actionType, setActionType] = useState<AssignmentAction>(initialActionType);
  const [employeeId, setEmployeeId] = useState("");
  const [conditionAtAction, setConditionAtAction] = useState<PhysicalCondition>("GOOD");
  const [handoverDocRef, setHandoverDocRef] = useState("");
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActionType(initialActionType || "ASSIGN");
      if (asset) setSelectedAssetId(asset.id);
      else if (allAssets.length > 0) setSelectedAssetId(allAssets[0].id);
      else setSelectedAssetId("");
      setEmployeeId(initialEmployeeId || "");
      setConditionAtAction(asset?.physicalCondition || "GOOD");
      setHandoverDocRef("");
      setNotes("");
      setPhotoFile(null);
      setPhotoPreview(null);
      setError(null);
    }
  }, [isOpen, initialActionType, asset, allAssets, initialEmployeeId]);

  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const activeAsset =
    asset || allAssets.find((a) => a.id === selectedAssetId) || allAssets[0] || null;

  const handlePhotoSelect = (file: File | null) => {
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleRemovePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsset) {
      setError("Please select an asset to perform this action.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await performAssignment({
        assetId: activeAsset.id,
        actionType,
        employeeId: actionType === "RETURN" ? undefined : employeeId,
        condition: conditionAtAction,
        handoverDocRef: handoverDocRef.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (!result.success) {
        throw new Error(result.error || "Assignment operation failed.");
      }

      if (photoFile) {
        await uploadAssetPhoto(
          activeAsset.id,
          photoFile,
          actionType === "RETURN" ? "RETURN" : "HANDOVER",
          `Condition documented during ${actionType} (${conditionAtAction})${
            handoverDocRef ? ` Ref: ${handoverDocRef}` : ""
          }`
        );
      }

      toast.success(
        "Handover recorded",
        `${activeAsset.assetTag} updated (${actionType.toLowerCase()}).`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.message || "An error occurred while recording handover.";
      setError(msg);
      toast.error("Handover failed", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
    >
      <div className="w-full max-w-[560px] bg-white border border-[#E5E5E5] rounded-lg shadow-xl overflow-hidden my-6 flex flex-col">
        {/* 1. Compact Header */}
        <header className="px-6 py-4 border-b border-[#E5E5E5] bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2
                id="assign-modal-title"
                className="text-base font-semibold text-[#171717] truncate"
              >
                Asset handover &amp; custody
              </h2>
              <p className="text-xs font-mono tabular-nums text-[#525252] truncate mt-0.5">
                {activeAsset
                  ? `${activeAsset.assetTag} · ${activeAsset.assetName}`
                  : "Select an asset to proceed"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* 2. Target Asset & Current Custody Bar */}
        {((!asset && allAssets.length > 0) || activeAsset) && (
          <div className="px-6 py-3.5 bg-[#F5F5F5] border-b border-[#E5E5E5] flex flex-col gap-2.5">
            {!asset && allAssets.length > 0 && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-[#171717]">
                  Target asset <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  size="compact"
                  value={selectedAssetId}
                  onValueChange={setSelectedAssetId}
                  aria-label="Select Target Asset"
                  className="w-full"
                  options={allAssets.map((a) => ({
                    value: a.id,
                    label: `${a.assetTag} · ${a.assetName} (${a.company?.code || "—"} · ${
                      a.assignedEmployee ? `In use: ${a.assignedEmployee.name}` : "Storage pool"
                    })`,
                  }))}
                />
              </div>
            )}

            {activeAsset && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <p className="text-[#525252] truncate">
                  Current custody:{" "}
                  <span className="font-medium text-[#171717]">
                    {activeAsset.assignedEmployee
                      ? activeAsset.assignedEmployee.name
                      : "Unassigned (Storage pool)"}
                  </span>
                </p>
                <EntityBadge code={activeAsset.company?.code} size="xs" showDot />
              </div>
            )}
          </div>
        )}

        {/* 3. Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="p-6 flex flex-col gap-4 max-h-[68vh] overflow-y-auto">
            {error && (
              <div
                role="alert"
                className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-2.5 text-xs text-[#930012] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-[#E51227] mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Lifecycle Action Type (2x2 Grid) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#171717]">
                Lifecycle action type <span className="text-[#E51227]">*</span>
              </span>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Lifecycle action type"
              >
                {ACTION_OPTIONS.map((opt) => {
                  const IconComponent = opt.icon;
                  const selected = actionType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setActionType(opt.id)}
                      className={`h-10 px-3 rounded-md border text-[13px] flex items-center gap-2 text-left transition-colors ${
                        selected
                          ? "bg-[#F5E9EC] border-[#5B0017] text-[#5B0017] font-medium"
                          : "bg-white border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717]"
                      }`}
                    >
                      <IconComponent className="w-4 h-4 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Employee Dropdown */}
            {(actionType === "ASSIGN" || actionType === "TRANSFER") && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#171717]">
                  Target employee <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  required
                  value={employeeId}
                  onValueChange={setEmployeeId}
                  aria-label="Select Target Employee"
                  className="w-full"
                  options={[
                    { value: "", label: "— Choose an employee —" },
                    ...employees
                      .filter((e) => e.status !== "INACTIVE")
                      .map((emp) => ({
                        value: emp.id,
                        label: `${emp.name} (${emp.employeeId} · ${emp.company?.code || "—"} · ${
                          emp.department || "General"
                        })`,
                      })),
                  ]}
                />
              </div>
            )}

            {/* Two-Column Row: Physical Condition & BAST Ref */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#171717]">
                  Physical condition <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  value={conditionAtAction}
                  onValueChange={(val) => setConditionAtAction(val as PhysicalCondition)}
                  aria-label="Physical Condition at Handover"
                  className="w-full"
                  options={[
                    { value: "EXCELLENT", label: "Excellent (Like new)" },
                    { value: "GOOD", label: "Good (Normal condition)" },
                    { value: "FAIR", label: "Fair (Minor wear)" },
                    { value: "POOR", label: "Poor (Degradation)" },
                    { value: "DAMAGED", label: "Damaged / Non-operational" },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="handover-doc-ref"
                  className="text-xs font-medium text-[#171717]"
                >
                  Handover doc ref / BAST
                </label>
                <input
                  id="handover-doc-ref"
                  type="text"
                  value={handoverDocRef}
                  onChange={(e) => setHandoverDocRef(e.target.value)}
                  placeholder="BAST/IT/2026/104"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] font-mono tabular-nums text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
                />
              </div>
            </div>

            {/* Handover Notes */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="handover-notes"
                className="text-xs font-medium text-[#171717]"
              >
                Handover notes
              </label>
              <textarea
                id="handover-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Project assignment change; laptop tested and ready."
                className="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] resize-none focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            {/* Handover Condition Photo (Optional) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#171717]">
                Condition evidence photo (optional)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePhotoSelect(e.target.files?.[0] || null)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handlePhotoSelect(e.target.files?.[0] || null)}
              />

              {photoPreview ? (
                <div className="flex items-center gap-3 p-2.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-md">
                  <img
                    src={photoPreview}
                    alt="Handover preview"
                    className="w-11 h-11 rounded object-cover border border-[#E5E5E5] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-medium text-[#171717] block truncate">
                      {photoFile?.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#737373] block">
                      {photoFile
                        ? `${Math.max(1, Math.round(photoFile.size / 1024))} KB · Linked to handover history`
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    aria-label="Remove photo"
                    title="Remove photo"
                    className="w-7 h-7 inline-flex items-center justify-center text-[#737373] hover:text-[#E51227] hover:bg-[#FFEDEB] rounded transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 h-9 px-3 border border-dashed border-[#D4D4D4] hover:border-[#5B0017] rounded-md text-[13px] font-medium text-[#525252] hover:text-[#5B0017] bg-[#FAFAFA] hover:bg-[#F5E9EC]/30 flex items-center justify-center gap-2 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Attach photo file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="h-9 px-3.5 border border-[#E5E5E5] rounded-md text-[13px] font-medium text-[#171717] bg-white hover:bg-[#F5F5F5] flex items-center justify-center gap-1.5 transition-colors shrink-0"
                  >
                    <Camera className="w-4 h-4 text-[#525252]" />
                    <span>Take photo</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 4. Sticky Footer */}
          <footer className="px-6 py-4 border-t border-[#F0F0F0] bg-white flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 text-[13px] font-medium text-[#171717] bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="h-9 px-4 text-[13px] font-medium text-white bg-[#5B0017] hover:bg-[#881237] rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <UserCheck className="w-4 h-4" />
              <span>{loading ? "Recording..." : "Confirm & record handover"}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
