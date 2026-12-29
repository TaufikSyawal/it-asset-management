"use client";

import React from "react";
import { ENTITY_COLOR_MAP } from "@/frontend/components/ui/EntityBadge";
export { formatCompactIDR, formatFullIDR } from "@/shared/format";

export const CHART_COLORS = {
  burgundy: "#5B0017",
  wine: "#881237",
  rose: "#C94B6D",
  blush: "#F4C2CF",
  ink: "#171717",
  slate: "#525252",
  muted: "#737373",
  stone: "#D4D4D4",
  grid: "#F0F0F0",
  forest: "#097350",
  successBright: "#1BB17D",
  teal: "#3C61BE",
  blue: "#3C61BE",
  infoBright: "#5274DB",
  navy: "#283890",
  amber: "#B45309",
  orange: "#C2410C",
  crimson: "#E51227",
};

export const CATEGORY_COLORS: Record<string, string> = {
  LAPTOP: "#5B0017",            // Deep Burgundy (primary end-user fleet)
  DESKTOP: "#881237",           // Rich Wine Burgundy (fixed workstations)
  SERVER: "#283890",            // Deep Navy (mission-critical infrastructure)
  NETWORK_EQUIPMENT: "#3C61BE", // Cobalt Blue (networking & connectivity)
  MONITOR: "#097350",           // Forest Green (displays)
  PRINTER: "#B45309",           // Warm Amber/Ochre (office print hardware)
  ACCESSORY: "#0E7490",         // Muted Slate Teal (docks, peripherals, kits)
  OTHER: "#737373",             // Neutral Slate (miscellaneous / fallback)
};

export function getCategoryColor(category?: string | null): string {
  if (!category) return CATEGORY_COLORS.OTHER;
  return CATEGORY_COLORS[category.toUpperCase()] || CATEGORY_COLORS.OTHER;
}

export const CATEGORY_PALETTE = [
  CATEGORY_COLORS.LAPTOP,
  CATEGORY_COLORS.NETWORK_EQUIPMENT,
  CATEGORY_COLORS.MONITOR,
  CATEGORY_COLORS.PRINTER,
  CATEGORY_COLORS.SERVER,
  CATEGORY_COLORS.OTHER,
];

export const CONDITION_COLORS = {
  EXCELLENT: "#097350",
  GOOD: "#1BB17D",
  FAIR: "#FECD45",
  POOR: "#C2410C",
  DAMAGED: "#E51227",
};

export const ENTITY_PALETTE = [
  "#E51227",
  "#043D7F",
  "#FECD45",
  "#097350",
  "#5A0A1B",
  "#737373",
];

export const ENTITY_COLORS: Record<string, string> = {
  GMD: ENTITY_COLOR_MAP.GMD.primary,
  GMC: ENTITY_COLOR_MAP.GMC.primary,
  TEL: ENTITY_COLOR_MAP.TEL.primary,
  RCI: ENTITY_COLOR_MAP.RCI.primary,
  Other: "#737373",
};

export function normalizeConditionMap(byCondition: any): Record<string, number> {
  const result: Record<string, number> = {
    EXCELLENT: 0,
    GOOD: 0,
    FAIR: 0,
    POOR: 0,
    DAMAGED: 0,
  };

  if (!byCondition) return result;

  if (Array.isArray(byCondition)) {
    for (const item of byCondition) {
      if (item && typeof item.condition === "string") {
        result[item.condition] = Number(item.count) || 0;
      }
    }
    return result;
  }

  if (typeof byCondition === "object") {
    for (const key of Object.keys(result)) {
      result[key] = Number(byCondition[key]) || 0;
    }
  }

  return result;
}

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: any;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  valueFormatter?: (value: number, name?: string) => string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const title = label || payload[0]?.payload?.label || payload[0]?.name || "";

  return (
    <div className="bg-white border border-[#E5E5E5] rounded-lg px-3 py-2 shadow-sm text-xs space-y-1">
      {title && <p className="font-medium text-[#171717]">{title}</p>}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => {
          const rawVal = Number(entry.value) || 0;
          const displayVal = valueFormatter
            ? valueFormatter(rawVal, entry.name)
            : String(rawVal);
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#525252]">
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color || CHART_COLORS.burgundy }}
                />
                <span>{entry.name || "Count"}</span>
              </span>
              <span className="font-mono tabular-nums font-medium text-[#171717]">
                {displayVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
