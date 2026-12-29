"use client";

import React from "react";

export type SkeletonShape = "line" | "tile" | "round" | "label" | "short";

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  shape?: SkeletonShape;
}

const SHAPE_CLASSES: Record<SkeletonShape, string> = {
  line: "h-3 w-full",
  tile: "h-10 w-10 rounded-lg",
  round: "h-8 w-8 rounded-full",
  label: "h-3 w-24",
  short: "h-3 w-14",
};

/**
 * Shimmer skeleton primitive adapted from rc-ui/kit/Skeleton.tsx
 * using Warm Graphite surface tokens.
 */
export function Skeleton({ shape = "line", className = "", ...rest }: SkeletonProps) {
  return (
    <span
      className={`rc-skeleton ${SHAPE_CLASSES[shape]} ${className}`.trim()}
      aria-hidden="true"
      {...rest}
    />
  );
}

export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  label: string;
}

/**
 * Inline spinner adapted from rc-ui/kit/Spinner.tsx.
 */
export function Spinner({ label, className = "", ...rest }: SpinnerProps) {
  return (
    <span
      className={`rc-spinner ${className}`.trim()}
      role="status"
      aria-label={label}
      {...rest}
    />
  );
}

/**
 * Standard shimmer placeholder for Overview Dashboards while initial stats load.
 */
export function OverviewSkeleton({
  variant = "default",
}: {
  variant?: "default" | "with-table";
}) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard metrics">
      <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="space-y-2.5">
            <Skeleton shape="label" />
            <Skeleton className="h-7 w-24" />
            <Skeleton shape="short" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-lg border border-[#E5E5E5] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-40" />
            <Skeleton shape="short" />
          </div>
          <Skeleton className="h-[220px] w-full rounded-lg" />
        </div>
        <div className="lg:col-span-5 bg-white rounded-lg border border-[#E5E5E5] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton shape="short" />
          </div>
          <Skeleton className="h-[220px] w-full rounded-lg" />
        </div>
      </div>

      {variant === "with-table" && (
        <div className="bg-white rounded-lg border border-[#E5E5E5] p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
            <Skeleton className="h-4 w-44" />
            <Skeleton shape="short" />
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="grid grid-cols-12 gap-4 items-center py-1.5">
              <Skeleton className="col-span-2 h-3.5" />
              <Skeleton className="col-span-4 h-3.5" />
              <Skeleton className="col-span-3 h-3.5" />
              <Skeleton shape="short" className="col-span-3 ml-auto" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Shimmer table rows adapted from rc-ui's .skeleton-row for inventory tables.
 */
export function TableRowsSkeleton({
  rows = 6,
  columns = 8,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} aria-hidden="true">
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="py-3.5 px-3 first:pl-4 last:pr-4">
              <Skeleton
                shape={cIdx === 0 ? "label" : cIdx === columns - 1 ? "short" : "line"}
                className={cIdx === columns - 1 ? "ml-auto" : undefined}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
