"use client";

import React, { useState, useEffect } from "react";
import { AssetDTO, CompanyDTO, EmployeeDTO, UserRole, AssetCategory, AssetStatus, PhysicalCondition, DepreciationMethod } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { createAsset, updateAsset } from "@/frontend/services/assetService";
import { X, Save, AlertCircle, ShieldAlert } from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";

const INPUT_CLS =
  "w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 disabled:bg-[#F5F5F5] disabled:text-[#737373] transition-colors";
const LABEL_CLS = "block text-xs font-medium text-[#525252] mb-1.5";

interface AssetModalProps {
  isOpen: boolean;
  onClose: () => void;
  assetToEdit?: AssetDTO | null;
  companies: CompanyDTO[];
  employees: EmployeeDTO[];
  currentRole: UserRole;
  onSuccess: () => void;
}

export default function AssetModal({
  isOpen,
  onClose,
  assetToEdit,
  companies,
  employees,
  currentRole,
  onSuccess,
}: AssetModalProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const isEditing = !!assetToEdit;
  const canEditHardware = isEditing ? permissions.canEditAssets : permissions.canCreateAssets;
  const canEditFinancials = permissions.canEditFinancials;

  const [formData, setFormData] = useState({
    assetTag: "",
    assetName: "",
    companyId: "",
    category: "LAPTOP" as AssetCategory,
    model: "",
    cpu: "",
    ram: "",
    serialNumber: "",
    macAddress: "",
    status: "AVAILABLE" as AssetStatus,
    physicalCondition: "GOOD" as PhysicalCondition,
    assignedEmployeeId: "",
    location: "Head Office",
    purchaseDate: "",
    purchaseCost: "",
    usefulLifeMonths: "36",
    depreciationMethod: "STRAIGHT_LINE" as DepreciationMethod,
    laptopCode: "",
    laptopAccount: "",
    username: "",
    notes: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (assetToEdit) {
      setFormData({
        assetTag: assetToEdit.assetTag || "",
        assetName: assetToEdit.assetName || "",
        companyId: assetToEdit.companyId || (companies[0]?.id || ""),
        category: assetToEdit.category || "LAPTOP",
        model: assetToEdit.model || "",
        cpu: assetToEdit.cpu || "",
        ram: assetToEdit.ram || "",
        serialNumber: assetToEdit.serialNumber || "",
        macAddress: assetToEdit.macAddress || "",
        status: assetToEdit.status || "AVAILABLE",
        physicalCondition: assetToEdit.physicalCondition || "GOOD",
        assignedEmployeeId: assetToEdit.assignedEmployeeId || "",
        location: assetToEdit.location || "Head Office",
        purchaseDate: assetToEdit.purchaseDate ? assetToEdit.purchaseDate.split("T")[0] : "",
        purchaseCost: assetToEdit.purchaseCost !== undefined && assetToEdit.purchaseCost !== null ? String(assetToEdit.purchaseCost) : "",
        usefulLifeMonths: assetToEdit.usefulLifeMonths ? String(assetToEdit.usefulLifeMonths) : "36",
        depreciationMethod: assetToEdit.depreciationMethod || "STRAIGHT_LINE",
        laptopCode: assetToEdit.laptopCode || "",
        laptopAccount: assetToEdit.laptopAccount || "",
        username: assetToEdit.username || "",
        notes: assetToEdit.notes || "",
      });
    } else {
      // Default new asset
      setFormData({
        assetTag: "",
        assetName: "",
        companyId: companies[0]?.id || "",
        category: "LAPTOP",
        model: "",
        cpu: "",
        ram: "",
        serialNumber: "",
        macAddress: "",
        status: "AVAILABLE",
        physicalCondition: "GOOD",
        assignedEmployeeId: "",
        location: "Head Office",
        purchaseDate: new Date().toISOString().split("T")[0],
        purchaseCost: "",
        usefulLifeMonths: "36",
        depreciationMethod: "STRAIGHT_LINE",
        laptopCode: "",
        laptopAccount: "",
        username: "",
        notes: "",
      });
    }
    setError(null);
  }, [assetToEdit, companies, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload = {
        ...formData,
        serialNumber: formData.serialNumber.trim() === "" ? null : formData.serialNumber.trim(),
        macAddress: formData.macAddress.trim() === "" ? null : formData.macAddress.trim(),
        assignedEmployeeId: formData.assignedEmployeeId === "" ? null : formData.assignedEmployeeId,
        purchaseCost: formData.purchaseCost ? parseFloat(formData.purchaseCost) : null,
        usefulLifeMonths: formData.usefulLifeMonths ? parseInt(formData.usefulLifeMonths, 10) : null,
      };

      const result = isEditing && assetToEdit
        ? await updateAsset(assetToEdit.id, payload)
        : await createAsset(payload);

      if (result.error) {
        throw new Error(result.error);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-modal-title"
    >
      <div className="bg-white rounded-lg border border-[#E5E5E5] shadow-xl w-full max-w-[760px] max-h-[calc(100vh-48px)] flex flex-col overflow-hidden">
        {/* Sticky Modal Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E5E5E5] flex items-center justify-between gap-3 shrink-0">
          <h3
            id="asset-modal-title"
            className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]"
          >
            {isEditing ? `Edit asset — ${assetToEdit.assetTag}` : "Register new IT asset"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          id="register-asset-form"
          onSubmit={handleSubmit}
          className="px-6 py-5 overflow-y-auto flex-1 flex flex-col gap-5"
        >
          {error && (
            <div className="p-3 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-[#930012] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#E51227]" />
              <span>{error}</span>
            </div>
          )}

          {!canEditHardware && canEditFinancials && (
            <div className="p-3 bg-[#EBF9F4] border border-[#1BB17D]/30 rounded-md text-[#097350] text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-[#097350]" />
              <span>
                <strong>Finance role:</strong> Hardware specifications are locked. You are
                authorized to update asset acquisition costs and depreciation parameters.
              </span>
            </div>
          )}

          {/* Section: Asset identification */}
          <section className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold text-[#171717]">Asset identification</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={LABEL_CLS}>
                  Asset tag <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEditHardware}
                  value={formData.assetTag}
                  onChange={(e) => setFormData({ ...formData, assetTag: e.target.value })}
                  placeholder="GMD-LPT-001"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>
                  Company entity <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  required
                  disabled={!canEditHardware}
                  value={formData.companyId}
                  onValueChange={(val) => setFormData({ ...formData, companyId: val })}
                  aria-label="Company Entity"
                  className="w-full"
                  options={companies.map((c) => ({ value: c.id, label: c.code }))}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>
                  Category <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  required
                  disabled={!canEditHardware}
                  value={formData.category}
                  onValueChange={(val) =>
                    setFormData({ ...formData, category: val as AssetCategory })
                  }
                  aria-label="Category"
                  className="w-full"
                  options={[
                    { value: "LAPTOP", label: "Laptop" },
                    { value: "DESKTOP", label: "Desktop" },
                    { value: "SERVER", label: "Server" },
                    { value: "MONITOR", label: "Monitor" },
                    { value: "PRINTER", label: "Printer" },
                    { value: "NETWORK_EQUIPMENT", label: "Network equipment" },
                    { value: "ACCESSORY", label: "Accessory" },
                    { value: "OTHER", label: "Other" },
                  ]}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Barcode</label>
                <input
                  type="text"
                  disabled={!canEditHardware}
                  value={formData.laptopCode}
                  onChange={(e) => setFormData({ ...formData, laptopCode: e.target.value })}
                  placeholder="GMD-DEV-04"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLS}>
                Asset name <span className="text-[#E51227]">*</span>
              </label>
              <input
                type="text"
                required
                disabled={!canEditHardware}
                value={formData.assetName}
                onChange={(e) => setFormData({ ...formData, assetName: e.target.value })}
                placeholder="ThinkPad T14 Gen 4"
                className={INPUT_CLS}
              />
            </div>
          </section>

          <div className="border-t border-[#F0F0F0]" />

          {/* Section: Hardware specifications */}
          <section className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold text-[#171717]">Hardware specifications</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>
                  Model <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEditHardware}
                  value={formData.model}
                  onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                  placeholder="21AH001NUS"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>
                  Processor (CPU) <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEditHardware}
                  value={formData.cpu}
                  onChange={(e) => setFormData({ ...formData, cpu: e.target.value })}
                  placeholder="Intel Core i7-1365U"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>
                  Memory (RAM) <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEditHardware}
                  value={formData.ram}
                  onChange={(e) => setFormData({ ...formData, ram: e.target.value })}
                  placeholder="32 GB DDR5"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Serial number</label>
                <input
                  type="text"
                  disabled={!canEditHardware}
                  value={formData.serialNumber}
                  onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                  placeholder="PF4X92K1"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>MAC address</label>
                <input
                  type="text"
                  disabled={!canEditHardware}
                  value={formData.macAddress}
                  onChange={(e) => setFormData({ ...formData, macAddress: e.target.value })}
                  placeholder="3C:52:82:11:45:90"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Physical condition</label>
                <Select
                  disabled={!canEditHardware}
                  value={formData.physicalCondition}
                  onValueChange={(val) =>
                    setFormData({ ...formData, physicalCondition: val as PhysicalCondition })
                  }
                  aria-label="Physical Condition"
                  className="w-full"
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
          </section>

          <div className="border-t border-[#F0F0F0]" />

          {/* Section: Status & assignment */}
          <section className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold text-[#171717]">Status &amp; assignment</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Operational status</label>
                <Select
                  disabled={!canEditHardware}
                  value={formData.status}
                  onValueChange={(val) => setFormData({ ...formData, status: val as AssetStatus })}
                  aria-label="Operational Status"
                  className="w-full"
                  options={[
                    { value: "AVAILABLE", label: "Available (in storage)" },
                    { value: "IN_USE", label: "In use (assigned)" },
                    { value: "MAINTENANCE", label: "Maintenance / repair" },
                    { value: "DISPOSED", label: "Disposed" },
                    { value: "ARCHIVED", label: "Archived" },
                  ]}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Assigned employee</label>
                <Select
                  disabled={!canEditHardware}
                  value={formData.assignedEmployeeId}
                  onValueChange={(empId) => {
                    setFormData({
                      ...formData,
                      assignedEmployeeId: empId,
                      status: empId
                        ? "IN_USE"
                        : formData.status === "IN_USE"
                        ? "AVAILABLE"
                        : formData.status,
                    });
                  }}
                  aria-label="Assigned Employee"
                  className="w-full"
                  options={[
                    { value: "", label: "Unassigned (storage pool)" },
                    ...employees
                      .filter((e) => e.status !== "INACTIVE" || e.id === formData.assignedEmployeeId)
                      .map((emp) => ({
                        value: emp.id,
                        label: `${emp.name} (${emp.employeeId} - ${emp.company?.code || "Entity"})`,
                      })),
                  ]}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>
                  Location <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEditHardware}
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="HQ Floor 3 - Software Lab"
                  className={INPUT_CLS}
                />
              </div>
            </div>
          </section>

          <div className="border-t border-[#F0F0F0]" />

          {/* Section: System identifiers */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-[#171717]">System identifiers</h4>
              <span className="text-[13px] text-[#737373]">No device passwords stored</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Hostname / device account</label>
                <input
                  type="text"
                  disabled={!canEditHardware}
                  value={formData.laptopAccount}
                  onChange={(e) => setFormData({ ...formData, laptopAccount: e.target.value })}
                  placeholder="GMD-WKS-02"
                  className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Domain username</label>
                <input
                  type="text"
                  disabled={!canEditHardware}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="sarah.wijaya"
                  className={INPUT_CLS}
                />
              </div>
            </div>
          </section>

          {/* Section: Valuation & depreciation */}
          {permissions.canViewFinancials && (
            <section className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-semibold text-[#171717]">
                  Valuation &amp; depreciation
                </h4>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-[#E5E5E5] text-xs font-medium text-[#525252]">
                  Finance only
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={LABEL_CLS}>Purchase date</label>
                  <input
                    type="date"
                    disabled={!canEditFinancials}
                    value={formData.purchaseDate}
                    onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                    className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                  />
                </div>

                <div>
                  <label className={LABEL_CLS}>Purchase cost (IDR)</label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 font-mono font-num text-[13px] text-[#737373] pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="number"
                      disabled={!canEditFinancials}
                      value={formData.purchaseCost}
                      onChange={(e) => setFormData({ ...formData, purchaseCost: e.target.value })}
                      placeholder="24500000"
                      className={`${INPUT_CLS} pl-9 font-mono font-num tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLS}>Useful life (months)</label>
                  <input
                    type="number"
                    min="1"
                    disabled={!canEditFinancials}
                    value={formData.usefulLifeMonths}
                    onChange={(e) =>
                      setFormData({ ...formData, usefulLifeMonths: e.target.value })
                    }
                    placeholder="36"
                    className={`${INPUT_CLS} font-mono font-num tabular-nums`}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Section: Notes */}
          <section className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-[#171717]">Notes</label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Optional remarks or included accessories"
              className="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors resize-none"
            />
          </section>
        </form>

        {/* Sticky Modal Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#E5E5E5] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[13px] text-[#737373]">
            <span className="text-[#E51227]">*</span> Required fields
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 text-[13px] font-medium text-[#171717] bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="register-asset-form"
              disabled={loading}
              className="h-9 px-4 text-[13px] font-medium text-white bg-[#5B0017] hover:bg-[#881237] rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {loading ? "Saving..." : isEditing ? "Save changes" : "Register asset"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

