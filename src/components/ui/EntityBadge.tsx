"use client";

import React from "react";

export interface EntityColorConfig {
  primary: string;
  secondary: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dot: string;
}

export const ENTITY_COLOR_MAP: Record<string, EntityColorConfig> = {
  GMD: {
    primary: "#E51227",
    secondary: "#5A0A1B",
    badgeBg: "#F5E9EC",
    badgeText: "#5A0A1B",
    badgeBorder: "#F5E9EC",
    dot: "#E51227",
  },
  GMC: {
    primary: "#043D7F",
    secondary: "#CED7E4",
    badgeBg: "#CED7E4",
    badgeText: "#043D7F",
    badgeBorder: "#CED7E4",
    dot: "#043D7F",
  },
  TEL: {
    primary: "#FECD45",
    secondary: "#FFF175",
    badgeBg: "#FFF175",
    badgeText: "#171717",
    badgeBorder: "#FECD45",
    dot: "#FECD45",
  },
  RCI: {
    primary: "#097350",
    secondary: "#1BB17D",
    badgeBg: "#EBF9F4",
    badgeText: "#097350",
    badgeBorder: "#EBF9F4",
    dot: "#1BB17D",
  },
};

export const DEFAULT_ENTITY_COLOR: EntityColorConfig = {
  primary: "#737373",
  secondary: "#E5E5E5",
  badgeBg: "#F5F5F5",
  badgeText: "#525252",
  badgeBorder: "#E5E5E5",
  dot: "#737373",
};

export function getEntityColor(code?: string | null): EntityColorConfig {
  if (!code) return DEFAULT_ENTITY_COLOR;
  const normalized = code.trim().toUpperCase();
  return ENTITY_COLOR_MAP[normalized] || DEFAULT_ENTITY_COLOR;
}

export interface EntityBadgeProps {
  code?: string | null;
  prefix?: string;
  size?: "xs" | "sm";
  showDot?: boolean;
  className?: string;
}

export function EntityBadge({
  code,
  prefix,
  size = "sm",
  showDot = false,
  className = "",
}: EntityBadgeProps) {
  const cfg = getEntityColor(code);
  const sizeClass =
    size === "xs"
      ? "px-1.5 py-0.5 text-[11px]"
      : "px-2 py-0.5 text-xs";

  return (
    <span
      style={{
        backgroundColor: cfg.badgeBg,
        color: cfg.badgeText,
        borderColor: cfg.badgeBorder,
      }}
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium leading-4 tracking-tight shrink-0 ${sizeClass} ${className}`.trim()}
    >
      {showDot && (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: cfg.dot }}
        />
      )}
      <span>
        {prefix ? `${prefix} ` : ""}
        {code || "—"}
      </span>
    </span>
  );
}
