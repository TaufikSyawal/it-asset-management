import { NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getSession } from "@/backend/auth";
import { ROLE_PERMISSIONS } from "@/shared/permissions";

const FINANCIAL_DIFF_KEYS = new Set([
  "purchaseCost",
  "purchase_cost",
  "accumulatedDepreciation",
  "accumulated_depreciation",
  "netBookValue",
  "net_book_value",
  "usefulLifeMonths",
  "useful_life_months",
  "depreciationMethod",
  "depreciation_method",
  "depreciationStartDate",
  "depreciation_start_date",
]);

function maskChanges(changes: unknown): Record<string, unknown> | null {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    return null;
  }
  const masked: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(changes as Record<string, unknown>)) {
    if (!FINANCIAL_DIFF_KEYS.has(key)) {
      masked[key] = val;
    }
  }
  return masked;
}

export async function GET(request: Request) {
  try {
    const userSession = await getSession();
    const permissions = ROLE_PERMISSIONS[userSession.role];

    if (!permissions.canViewAuditLogs) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const rawLimit = Number(searchParams.get("limit") || "100");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(200, Math.max(1, Math.floor(rawLimit)))
      : 100;

    const where: any = {};

    if (userSession.allCompanies !== true) {
      const scopedTokens = [
        ...(userSession.allowedCompanies || []),
        ...(userSession.companyId ? [userSession.companyId] : []),
      ].filter(Boolean);

      if (scopedTokens.length > 0) {
        const allowedCompanies = await prisma.company.findMany({
          where: { OR: [{ id: { in: scopedTokens } }, { code: { in: scopedTokens } }] },
          select: { id: true },
        });
        const allowedIds = allowedCompanies.map((c) => c.id);
        if (companyId && companyId !== "ALL") {
          if (!allowedIds.includes(companyId)) {
            return NextResponse.json({ error: "Forbidden company scope" }, { status: 403 });
          }
          where.asset = { companyId };
        } else {
          where.asset = { companyId: { in: allowedIds } };
        }
      } else if (userSession.allCompanies === false) {
        return NextResponse.json({ logs: [] });
      } else if (companyId && companyId !== "ALL") {
        where.asset = { companyId };
      }
    } else if (companyId && companyId !== "ALL") {
      where.asset = { companyId };
    }

    const rows = await prisma.assetHistory.findMany({
      where,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        asset: {
          select: {
            id: true,
            assetTag: true,
            assetName: true,
            companyId: true,
            company: { select: { code: true } },
          },
        },
      },
    });

    const logs = rows.map((row) => ({
      id: row.id,
      assetId: row.assetId,
      action: row.action,
      changes: permissions.canViewFinancials ? row.changes : maskChanges(row.changes),
      notes: row.notes,
      performedBy: row.performedBy,
      createdAt: row.createdAt.toISOString(),
      asset: row.asset
        ? {
            id: row.asset.id,
            assetTag: row.asset.assetTag,
            assetName: row.asset.assetName,
            companyId: row.asset.companyId,
            companyCode: row.asset.company?.code || null,
          }
        : undefined,
    }));

    return NextResponse.json({ logs });
  } catch (err: any) {
    console.error("Error fetching audit logs:", err);
    return NextResponse.json({ error: "Failed to load audit logs" }, { status: 500 });
  }
}
