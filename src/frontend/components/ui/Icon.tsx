"use client";

import React, { createElement } from "react";

export type IconTag = "circle" | "line" | "path" | "polyline" | "rect";

export interface IconNode {
  readonly tag: IconTag;
  readonly attrs: Readonly<Record<string, string>>;
}

export type RcIconName =
  | "arrow-left-right"
  | "calendar"
  | "check"
  | "chevron-down"
  | "chevron-left"
  | "chevron-right"
  | "chevron-up"
  | "circle-alert"
  | "circle-check"
  | "clock"
  | "copy"
  | "download"
  | "eye"
  | "funnel"
  | "history"
  | "info"
  | "layout-dashboard"
  | "lock"
  | "log-out"
  | "map-pin"
  | "minus"
  | "pencil"
  | "plus"
  | "receipt"
  | "refresh-cw"
  | "search"
  | "settings"
  | "tag"
  | "trash-2"
  | "triangle-alert"
  | "upload"
  | "user"
  | "x";

/**
 * Icon path definitions adapted verbatim from rc-ui/kit/icons.generated.ts.
 */
export const RC_ICON_PATHS: Readonly<Record<RcIconName, readonly IconNode[]>> = {
  "arrow-left-right": [
    { tag: "path", attrs: { d: "M8 3 4 7l4 4" } },
    { tag: "path", attrs: { d: "M4 7h16" } },
    { tag: "path", attrs: { d: "m16 21 4-4-4-4" } },
    { tag: "path", attrs: { d: "M20 17H4" } },
  ],
  calendar: [
    { tag: "path", attrs: { d: "M8 2v3" } },
    { tag: "path", attrs: { d: "M16 2v3" } },
    { tag: "rect", attrs: { x: "3", y: "3", width: "18", height: "18", rx: "2" } },
    { tag: "path", attrs: { d: "M3 9h18" } },
  ],
  check: [{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }],
  "chevron-down": [{ tag: "path", attrs: { d: "m6 9 6 6 6-6" } }],
  "chevron-left": [{ tag: "path", attrs: { d: "m15 18-6-6 6-6" } }],
  "chevron-right": [{ tag: "path", attrs: { d: "m9 18 6-6-6-6" } }],
  "chevron-up": [{ tag: "path", attrs: { d: "m18 15-6-6-6 6" } }],
  "circle-alert": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "line", attrs: { x1: "12", x2: "12", y1: "8", y2: "12" } },
    { tag: "line", attrs: { x1: "12", x2: "12.01", y1: "16", y2: "16" } },
  ],
  "circle-check": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "m16 9-5.5 5.5L8 12" } },
  ],
  clock: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "M12 6v6l4 2" } },
  ],
  copy: [
    { tag: "rect", attrs: { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" } },
    { tag: "path", attrs: { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" } },
  ],
  download: [
    { tag: "path", attrs: { d: "M12 15V3" } },
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
    { tag: "path", attrs: { d: "m7 10 5 5 5-5" } },
  ],
  eye: [
    {
      tag: "path",
      attrs: {
        d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
      },
    },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } },
  ],
  funnel: [
    {
      tag: "path",
      attrs: {
        d: "M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z",
      },
    },
  ],
  history: [
    { tag: "path", attrs: { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" } },
    { tag: "path", attrs: { d: "M3 3v5h5" } },
    { tag: "path", attrs: { d: "M12 7v5l4 2" } },
  ],
  info: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "M12 16v-4" } },
    { tag: "path", attrs: { d: "M12 8h.01" } },
  ],
  "layout-dashboard": [
    { tag: "rect", attrs: { width: "7", height: "9", x: "3", y: "3", rx: "1" } },
    { tag: "rect", attrs: { width: "7", height: "5", x: "14", y: "3", rx: "1" } },
    { tag: "rect", attrs: { width: "7", height: "9", x: "14", y: "12", rx: "1" } },
    { tag: "rect", attrs: { width: "7", height: "5", x: "3", y: "16", rx: "1" } },
  ],
  lock: [
    { tag: "rect", attrs: { width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2" } },
    { tag: "path", attrs: { d: "M7 11V7a5 5 0 0 1 10 0v4" } },
  ],
  "log-out": [
    { tag: "path", attrs: { d: "m16 17 5-5-5-5" } },
    { tag: "path", attrs: { d: "M21 12H9" } },
    { tag: "path", attrs: { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" } },
  ],
  "map-pin": [
    { tag: "path", attrs: { d: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" } },
    { tag: "circle", attrs: { cx: "12", cy: "10", r: "3" } },
  ],
  minus: [{ tag: "path", attrs: { d: "M5 12h14" } }],
  pencil: [
    {
      tag: "path",
      attrs: {
        d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      },
    },
    { tag: "path", attrs: { d: "m15 5 4 4" } },
  ],
  plus: [
    { tag: "path", attrs: { d: "M5 12h14" } },
    { tag: "path", attrs: { d: "M12 5v14" } },
  ],
  receipt: [
    { tag: "path", attrs: { d: "M12 17V7" } },
    { tag: "path", attrs: { d: "M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8" } },
    {
      tag: "path",
      attrs: {
        d: "M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z",
      },
    },
  ],
  "refresh-cw": [
    { tag: "path", attrs: { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" } },
    { tag: "path", attrs: { d: "M21 3v5h-5" } },
    { tag: "path", attrs: { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" } },
    { tag: "path", attrs: { d: "M8 16H3v5" } },
  ],
  search: [
    { tag: "path", attrs: { d: "m21 21-4.34-4.34" } },
    { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" } },
  ],
  settings: [
    {
      tag: "path",
      attrs: {
        d: "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915",
      },
    },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } },
  ],
  tag: [
    {
      tag: "path",
      attrs: {
        d: "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z",
      },
    },
    { tag: "circle", attrs: { cx: "7.5", cy: "7.5", r: "1" } },
  ],
  "trash-2": [
    { tag: "path", attrs: { d: "M10 11v6" } },
    { tag: "path", attrs: { d: "M14 11v6" } },
    { tag: "path", attrs: { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" } },
    { tag: "path", attrs: { d: "M3 6h18" } },
    { tag: "path", attrs: { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" } },
  ],
  "triangle-alert": [
    {
      tag: "path",
      attrs: { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" },
    },
    { tag: "path", attrs: { d: "M12 9v4" } },
    { tag: "path", attrs: { d: "M12 17h.01" } },
  ],
  upload: [
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
    { tag: "polyline", attrs: { points: "17 8 12 3 7 8" } },
    { tag: "line", attrs: { x1: "12", x2: "12", y1: "3", y2: "15" } },
  ],
  user: [
    { tag: "path", attrs: { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" } },
    { tag: "circle", attrs: { cx: "12", cy: "7", r: "4" } },
  ],
  x: [
    { tag: "path", attrs: { d: "M18 6 6 18" } },
    { tag: "path", attrs: { d: "m6 6 12 12" } },
  ],
};

export type IconSize = "xs" | "sm" | "compact" | "md" | "lg";

const SIZE_SPECS: Record<IconSize, { size: number; strokeWidth: number }> = {
  xs: { size: 11, strokeWidth: 2 },
  sm: { size: 13, strokeWidth: 2 },
  compact: { size: 14, strokeWidth: 1.85 },
  md: { size: 16, strokeWidth: 1.75 },
  lg: { size: 20, strokeWidth: 1.6 },
};

type BaseIconProps = {
  name: RcIconName;
  size?: IconSize;
  className?: string;
};

export type IconProps =
  | (BaseIconProps & { label: string; decorative?: false })
  | (BaseIconProps & { label?: never; decorative: true });

/**
 * Icon component adapted from rc-ui/kit/Icon.tsx with size-to-stroke pairing
 * and explicit accessibility contract.
 */
export function Icon(props: IconProps): React.ReactElement {
  const { name, size = "md", className = "" } = props;
  const spec = SIZE_SPECS[size];
  const nodes = RC_ICON_PATHS[name];
  const a11y =
    "decorative" in props && props.decorative
      ? ({ "aria-hidden": true, focusable: false } as const)
      : ({ role: "img", "aria-label": props.label } as const);

  return (
    <svg
      width={spec.size}
      height={spec.size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={spec.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`.trim()}
      {...a11y}
    >
      {nodes.map((node, i) => createElement(node.tag, { key: i, ...node.attrs }))}
    </svg>
  );
}
