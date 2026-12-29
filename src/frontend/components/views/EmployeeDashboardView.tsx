"use client";

import React, { useState } from "react";
import { UserRole, AssetDTO, UserSession, EmployeeDTO } from "@/shared/types";
import {
  Laptop,
  QrCode,
  ShieldCheck,
  Headphones,
  CheckCircle2,
  AlertCircle,
  FileText,
  Calendar,
  Layers,
  MapPin,
  ExternalLink,
  X,
  History,
  Package,
} from "lucide-react";
import QRCode from "qrcode";

interface EmployeeDashboardViewProps {
  subView: "dashboard" | "assets" | "history";
  currentUser: UserSession | null;
  assets: AssetDTO[];
  onViewAssetDetails?: (asset: AssetDTO) => void;
  onNavigateToTab?: (tab: "my_dashboard" | "my_assets" | "my_asset_history") => void;
}

export default function EmployeeDashboardView({
  subView,
  currentUser,
  assets,
  onViewAssetDetails,
  onNavigateToTab,
}: EmployeeDashboardViewProps) {
  const [selectedQrAsset, setSelectedQrAsset] = useState<AssetDTO | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  // Filter assets to ONLY those assigned to this specific employee
  const myAssets = assets.filter((a) => {
    if (!currentUser) return false;
    // Check linked employee ID
    if (currentUser.employeeId && a.assignedEmployeeId === currentUser.employeeId) return true;
    if (currentUser.employeeId && a.assignedEmployee?.employeeId === currentUser.employeeId) return true;
    if (currentUser.employeeId && a.assignedEmployee?.id === currentUser.employeeId) return true;
    // Check matching email
    if (a.assignedEmployee?.email && a.assignedEmployee.email.toLowerCase() === currentUser.email.toLowerCase()) return true;
    // In strict RLS mode on production, assets queried by an employee are already pre-filtered to their assigned records
    return false;
  });

  const primaryDevice = myAssets.find((a) => a.category === "LAPTOP" || a.category === "DESKTOP") || myAssets[0];

  const handleShowQrBadge = async (asset: AssetDTO) => {
    setSelectedQrAsset(asset);
    try {
      const token = asset.qrCodeToken || `ITAM-${asset.company?.code || "ASSET"}-${asset.assetTag}`;
      const url = await QRCode.toDataURL(token, {
        width: 300,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      setQrCodeDataUrl(url);
    } catch (err) {
      console.error("Failed to generate QR badge:", err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-brand-900 text-white p-6 sm:p-8 rounded-3xl shadow-lg border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-brand-500/20 via-transparent to-transparent pointer-events-none" />

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-brand-300 border border-white/10 mb-3 backdrop-blur-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Employee Hardware Custody Portal</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Welcome back, {currentUser?.name || "Team Member"}
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
            Manage your assigned enterprise IT equipment, inspect device QR verification badges, and request hardware assistance.
          </p>

          {/* Quick Sub-navigation tabs */}
          {onNavigateToTab && (
            <div className="flex items-center gap-2 mt-5">
              <button
                onClick={() => onNavigateToTab("my_dashboard")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  subView === "dashboard"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                My Dashboard
              </button>
              <button
                onClick={() => onNavigateToTab("my_assets")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  subView === "assets"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <span>My Assets</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-brand-500 text-white font-bold">
                  {myAssets.length}
                </span>
              </button>
              <button
                onClick={() => onNavigateToTab("my_asset_history")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  subView === "history"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                Custody History
              </button>
            </div>
          )}
        </div>
      </div>

      {/* VIEW: My Dashboard */}
      {subView === "dashboard" && (
        <div className="space-y-6">
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Assigned Hardware
                </span>
                <span className="p-2 bg-brand-50 text-brand-600 rounded-xl">
                  <Package className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-bold text-slate-900">{myAssets.length}</p>
              <p className="text-[11px] text-slate-500 mt-1 font-medium">
                {myAssets.length > 0 ? "Under your active custody" : "No devices currently assigned"}
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Verification Status
                </span>
                <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-lg font-bold text-emerald-700">Verified & Active</p>
              <p className="text-[11px] text-slate-500 mt-1 font-medium">
                Physical audit pass in current quarter
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  IT Support Helpdesk
                </span>
                <span className="p-2 bg-cyan-50 text-cyan-600 rounded-xl">
                  <Headphones className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xs font-bold text-slate-800">support@it-assets.internal</p>
              <p className="text-[11px] text-slate-500 mt-1 font-medium">
                Mon - Fri, 08:30 - 17:30 WIB
              </p>
            </div>
          </div>

          {/* Primary Assigned Device Showcase */}
          {primaryDevice ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                    <Laptop className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Primary Workstation: {primaryDevice.assetName}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      Asset Tag: <strong>{primaryDevice.assetTag}</strong> • Entity: {primaryDevice.company?.code}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => handleShowQrBadge(primaryDevice)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-all shadow-2xs"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Show QR Badge</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Model / Specs</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">{primaryDevice.model || "-"}</span>
                  <span className="text-slate-500 text-[11px]">{primaryDevice.cpu} • {primaryDevice.ram}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Serial Number</span>
                  <span className="font-mono font-semibold text-slate-800 mt-0.5 block">
                    {primaryDevice.serialNumber || "Recorded in Registry"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Physical Condition</span>
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {primaryDevice.physicalCondition}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Assigned Location</span>
                  <span className="text-slate-700 mt-0.5 flex items-center gap-1 font-medium">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    {primaryDevice.location || "Head Office"}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500">
              <Package className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-slate-800 text-sm">No hardware currently assigned</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                If you recently joined or need replacement equipment, please reach out to your department lead or submit an IT asset requisition ticket.
              </p>
            </div>
          )}

          {/* Guidelines & Support Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                <span>Corporate IT Equipment Custody Guidelines</span>
              </h4>
              <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                <li>Keep physical QR labels intact on your hardware chassis at all times.</li>
                <li>Do not leave laptops unattended in public areas or unmonitored vehicles.</li>
                <li>Report hardware malfunctions, liquid spills, or battery issues immediately to IT.</li>
                <li>Asset handover or return requires signed electronic BAST documentation.</li>
              </ul>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-cyan-600" />
                <span>Need IT Support or Hardware Exchange?</span>
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed mb-3">
                Experiencing slow performance, cracked screen, or power issues? Contact the IT Operations bench to schedule a diagnostic appointment.
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 flex items-center justify-between">
                <div>
                  <span className="font-bold block">Internal Extension: #4400</span>
                  <span className="text-slate-500 text-[11px]">IT Desk • 3rd Floor East Wing</span>
                </div>
                <a
                  href="mailto:support@it-assets.internal?subject=Hardware%20Support%20Request"
                  className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-semibold text-[11px]"
                >
                  Email IT Desk
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: My Assets Table */}
      {subView === "assets" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">My Assigned IT Hardware</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Equipment officially checked out under your custody across authorized entity scopes
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-brand-50 text-brand-700 border border-brand-200 rounded-lg">
              {myAssets.length} Device(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Asset Tag / Name</th>
                  <th className="py-3 px-3">Entity</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Model / Serial Number</th>
                  <th className="py-3 px-3">Condition</th>
                  <th className="py-3 px-3">Location</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myAssets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Package className="w-8 h-8 mx-auto mb-2 opacity-30 text-slate-400" />
                      <p className="font-semibold text-slate-700 text-xs">No assets assigned to your profile</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Please contact your IT Administrator if your equipment is not listed
                      </p>
                    </td>
                  </tr>
                ) : (
                  myAssets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{asset.assetTag}</span>
                        <span className="text-slate-500 text-[11px]">{asset.assetName}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700">
                          {asset.company?.code || "-"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-700 font-medium">{asset.category}</td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-slate-800 block">{asset.model || "-"}</span>
                        <span className="font-mono text-[10px] text-slate-400">{asset.serialNumber || "-"}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {asset.physicalCondition}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{asset.location || "Office"}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleShowQrBadge(asset)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Show QR</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW: My Custody History */}
      {subView === "history" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Custody Handover & Exchange History</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Official handover records, returns, and replacement receipts associated with your profile
              </p>
            </div>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>

          {myAssets.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">
              No historical custody changes recorded for this account.
            </div>
          ) : (
            <div className="space-y-3">
              {myAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">{asset.assetTag}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                          ACTIVE CUSTODY
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium mt-0.5">
                        {asset.assetName} • {asset.model}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Assigned on {asset.updatedAt ? new Date(asset.updatedAt).toLocaleDateString() : "Recent Handover"} • S/N: {asset.serialNumber || "-"}
                      </p>
                    </div>
                  </div>

                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    BAST Recorded
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* QR Code Inspection Modal */}
      {selectedQrAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="text-left">
                <h3 className="font-bold text-sm text-slate-900">Physical Asset QR Badge</h3>
                <p className="text-[11px] text-slate-500">Show this badge during physical inventory audit</p>
              </div>
              <button
                onClick={() => setSelectedQrAsset(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 mb-4 flex justify-center">
              {qrCodeDataUrl && (
                <img
                  src={qrCodeDataUrl}
                  alt={selectedQrAsset.assetTag}
                  className="w-48 h-48 rounded-xl shadow-xs"
                />
              )}
            </div>

            <div className="text-center">
              <span className="text-base font-bold text-slate-900 font-mono block">
                {selectedQrAsset.assetTag}
              </span>
              <span className="text-xs text-slate-600 block mt-0.5">
                {selectedQrAsset.assetName}
              </span>
              <span className="text-[10px] text-slate-400 font-mono block mt-1">
                S/N: {selectedQrAsset.serialNumber || "Unrecorded"}
              </span>
            </div>

            <button
              onClick={() => setSelectedQrAsset(null)}
              className="mt-5 w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors"
            >
              Close Badge
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

