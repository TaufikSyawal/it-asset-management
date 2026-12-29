"use client";

import React from "react";
import { UserRole } from "@/shared/types";
import { ROLE_METADATA } from "@/shared/permissions";
import { ShieldAlert, ArrowLeft, Lock, ShieldCheck } from "lucide-react";

interface AccessDeniedViewProps {
  requestedModule: string;
  currentRole: UserRole;
  onReturnToLanding: () => void;
}

export default function AccessDeniedView({
  requestedModule,
  currentRole,
  onReturnToLanding,
}: AccessDeniedViewProps) {
  const meta = ROLE_METADATA[currentRole] || ROLE_METADATA.EMPLOYEE;

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-lg w-full p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mb-5 shadow-inner">
          <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200 mb-3">
          <Lock className="w-3.5 h-3.5" />
          Access Denied • 403 Forbidden
        </span>

        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mb-2">
          Unauthorized Workspace
        </h2>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
          Your active account does not have sufficient administrative privileges to access the{" "}
          <strong className="text-slate-900 font-semibold">{requestedModule}</strong> module.
        </p>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 mb-6">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Your Active Persona:</span>
            <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold border ${meta.badgeClass}`}>
              {meta.label}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60">
            <span className="text-slate-500 font-medium">Security Policy:</span>
            <span className="text-slate-700 font-semibold text-[11px]">Least-Privilege RBAC</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-normal pt-1">
            Access to user management, governance settings, and multi-entity administration is strictly restricted to authorized Super Administrators.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={onReturnToLanding}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-semibold text-xs rounded-xl shadow-sm shadow-brand-500/20 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to {meta.landingTitle}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

