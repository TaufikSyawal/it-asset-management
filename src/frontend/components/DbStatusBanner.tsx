"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { checkDatabaseHealth, type DatabaseHealthStatus } from "@/frontend/services/healthService";

export default function DbStatusBanner(_props: { onRefresh?: () => void }) {
  const [health, setHealth] = useState<DatabaseHealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    checkDatabaseHealth()
      .then((result) => {
        if (active) setHealth(result);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Hide top bar when database is healthy (details remain available in System Settings)
  if (loading || health?.connected || dismissed) return null;

  // Supabase paused notification
  if (health?.type === "supabase" && health.isPaused) {
    return (
      <div className="bg-amber-50 border-b border-amber-300 px-4 py-3 text-amber-900">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-xs text-amber-950">
                Supabase Free Project Paused (Official 7-Day Inactivity Rule)
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                Supabase free projects automatically pause after 7 days of inactivity. Simply click &ldquo;Restore Project&rdquo; in your Supabase dashboard to resume immediately at zero cost.
              </p>
            </div>
          </div>
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shrink-0"
          >
            <span>Open Supabase Dashboard</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  }

  // Missing configuration or connection failure
  return (
    <div className="bg-amber-50 border-b border-amber-300 px-4 py-2 text-amber-900 text-xs">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-medium text-amber-950">Backend Connectivity Notice:</span>
          <span className="text-amber-800 text-[11px]">{health?.error || "Awaiting database connection."}</span>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 px-2 py-0.5 rounded border border-amber-300 hover:bg-amber-100"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
