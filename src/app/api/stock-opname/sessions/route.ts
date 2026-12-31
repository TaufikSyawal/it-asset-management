import { NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getSession } from "@/backend/auth";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { AssetCategory, OpnameStatus, StockOpnameSessionDTO, StockOpnameSessionStats, UserSession } from "@/shared/types";

const VALID_OPNAME_STATUSES: OpnameStatus[] = ["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
const VALID_CATEGORIES: AssetCategory[] = [
  "LAPTOP",
  "DESKTOP",
  "SERVER",
  "MONITOR",
  "PRINTER",
  "NETWORK_EQUIPMENT",
  "ACCESSORY",
  "OTHER",
];

async function resolveAllowedCompanyIds(userSession: UserSession): Promise<string[] | null> {
  if (userSession.allCompanies === true) return null;
  const scopedTokens = [
    ...(userSession.allowedCompanies || []),
    ...(userSession.companyId ? [userSession.companyId] : []),
  ].filter(Boolean);
  if (scopedTokens.length === 0) {
    return userSession.allCompanies === false ? [] : null;
  }
  const companies = await prisma.company.findMany({
    where: {
      OR: [{ id: { in: scopedTokens } }, { code: { in: scopedTokens } }],
    },
    select: { id: true },
  });
  return companies.map((c) => c.id);
}

export async function GET(request: Request) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];

    if (!permissions.canViewAssets && !permissions.canViewAuditLogs && !permissions.canManageStockOpname) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const status = searchParams.get("status");

    if (status && status !== "ALL" && !VALID_OPNAME_STATUSES.includes(status as OpnameStatus)) {
      return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
    }

    const allowedIds = await resolveAllowedCompanyIds(session);

    const where: any = {};
    if (allowedIds !== null) {
      if (companyId && companyId !== "ALL") {
        if (!allowedIds.includes(companyId)) {
          return NextResponse.json({ error: "Forbidden company scope" }, { status: 403 });
        }
        where.companyId = companyId;
      } else {
        where.companyId = { in: allowedIds };
      }
    } else if (companyId && companyId !== "ALL") {
      where.companyId = companyId;
    }
    if (status && status !== "ALL") {
      where.status = status;
    }

    const sessions = await prisma.stockOpnameSession.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        company: {
          select: { id: true, code: true, name: true },
        },
        items: {
          select: {
            id: true,
            verificationStatus: true,
            scannedAt: true,
            isUnexpected: true,
            scanCount: true,
          },
        },
      },
    });

    const formattedSessions: StockOpnameSessionDTO[] = sessions.map((s) => {
      const totalExpected = s.items.filter((it) => !it.isUnexpected).length;
      const scannedCount = s.items.filter((it) => !it.isUnexpected && it.scannedAt !== null).length;
      const verifiedCount = s.items.filter((it) => !it.isUnexpected && it.verificationStatus === "VERIFIED").length;
      const locationMismatchCount = s.items.filter((it) => !it.isUnexpected && it.verificationStatus === "MISMATCH_LOCATION").length;
      const userMismatchCount = s.items.filter((it) => !it.isUnexpected && it.verificationStatus === "MISMATCH_USER").length;
      const missingCount = s.items.filter(
        (it) => !it.isUnexpected && (it.verificationStatus === "MISSING" || (s.status === "COMPLETED" && it.verificationStatus === "PENDING"))
      ).length;
      const unexpectedCount = s.items.filter((it) => it.isUnexpected).length;
      const duplicateScansCount = s.items.reduce(
        (acc, it) => acc + (it.scanCount > 1 ? it.scanCount - 1 : 0),
        0
      );

      const progressPercentage =
        totalExpected > 0 ? Math.min(100, Math.round((scannedCount / totalExpected) * 100)) : 100;

      const stats: StockOpnameSessionStats = {
        totalExpected,
        scannedCount,
        verifiedCount,
        locationMismatchCount,
        userMismatchCount,
        missingCount,
        unexpectedCount,
        duplicateScansCount,
        progressPercentage,
      };

      return {
        id: s.id,
        sessionNumber: s.sessionNumber,
        title: s.title,
        companyId: s.companyId,
        company: s.company,
        locationScope: s.locationScope,
        categoryScope: s.categoryScope,
        status: s.status as any,
        startDate: s.startDate.toISOString(),
        endDate: s.endDate?.toISOString() || null,
        conductedBy: s.conductedBy,
        reconciledAt: s.reconciledAt?.toISOString() || null,
        reconciledBy: s.reconciledBy,
        notes: s.notes,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        stats,
      };
    });

    return NextResponse.json({ sessions: formattedSessions });
  } catch (err: any) {
    console.error("Error fetching Stock Opname sessions:", err);
    return NextResponse.json({ error: err.message || "Failed to load audit sessions" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userSession = await getSession();
    const permissions = ROLE_PERMISSIONS[userSession.role];

    if (!permissions.canManageStockOpname) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to initialize Stock Opname sessions." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { title, companyId, locationScope, categoryScope, conductedBy, notes } = body || {};

    if (!title || typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ error: "Session title is required" }, { status: 400 });
    }
    if (companyId !== undefined && companyId !== null && typeof companyId !== "string") {
      return NextResponse.json({ error: "Invalid companyId" }, { status: 400 });
    }
    if (locationScope !== undefined && locationScope !== null && typeof locationScope !== "string") {
      return NextResponse.json({ error: "Invalid locationScope" }, { status: 400 });
    }
    if (categoryScope !== undefined && categoryScope !== null && typeof categoryScope !== "string") {
      return NextResponse.json({ error: "Invalid categoryScope" }, { status: 400 });
    }
    if (
      categoryScope &&
      categoryScope !== "ALL" &&
      !VALID_CATEGORIES.includes(categoryScope as AssetCategory)
    ) {
      return NextResponse.json({ error: "Invalid categoryScope value" }, { status: 400 });
    }
    if (conductedBy !== undefined && conductedBy !== null && typeof conductedBy !== "string") {
      return NextResponse.json({ error: "Invalid conductedBy" }, { status: 400 });
    }
    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return NextResponse.json({ error: "Invalid notes" }, { status: 400 });
    }

    const allowedIds = await resolveAllowedCompanyIds(userSession);
    if (allowedIds !== null) {
      if (!companyId || companyId === "ALL" || !allowedIds.includes(companyId)) {
        return NextResponse.json(
          { error: "Forbidden: You cannot initialize an audit session outside your authorized company scope." },
          { status: 403 }
        );
      }
    }

    if (companyId && companyId !== "ALL") {
      const targetCompany = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true },
      });
      if (!targetCompany) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 });
      }
    }

    // Query all matching active (non-archived, non-disposed) assets in scope for snapshot capture
    const assetWhere: any = {
      isArchived: false,
      status: { not: "DISPOSED" },
    };
    if (companyId && companyId !== "ALL") {
      assetWhere.companyId = companyId;
    }
    if (locationScope && locationScope !== "ALL") {
      assetWhere.location = locationScope;
    }
    if (categoryScope && categoryScope !== "ALL") {
      assetWhere.category = categoryScope;
    }

    const assetsInScope = await prisma.asset.findMany({
      where: assetWhere,
      select: {
        id: true,
        location: true,
        assignedEmployeeId: true,
        physicalCondition: true,
      },
    });

    const currentYear = new Date().getFullYear();
    const yearPrefix = `OPN-${currentYear}-`;

    let newSession: any = null;
    let sessionNumber = "";
    const maxRetries = 5;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const latest = await prisma.stockOpnameSession.findFirst({
        where: { sessionNumber: { startsWith: yearPrefix } },
        orderBy: { sessionNumber: "desc" },
        select: { sessionNumber: true },
      });
      const lastSeq = latest
        ? parseInt(latest.sessionNumber.slice(yearPrefix.length), 10) || 0
        : 0;
      sessionNumber = `${yearPrefix}${String(lastSeq + 1 + attempt).padStart(3, "0")}`;

      try {
        newSession = await prisma.$transaction(async (tx) => {
          const created = await tx.stockOpnameSession.create({
            data: {
              sessionNumber,
              title: title.trim(),
              companyId: companyId && companyId !== "ALL" ? companyId : null,
              locationScope: locationScope || "ALL",
              categoryScope: categoryScope || "ALL",
              conductedBy: conductedBy?.trim() || userSession.name,
              notes: notes?.trim() || null,
              status: "IN_PROGRESS",
              startDate: new Date(),
            },
            include: {
              company: { select: { id: true, code: true, name: true } },
            },
          });

          if (assetsInScope.length > 0) {
            await tx.stockOpnameItem.createMany({
              data: assetsInScope.map((asset) => ({
                sessionId: created.id,
                assetId: asset.id,
                expectedLocation: asset.location,
                expectedEmployeeId: asset.assignedEmployeeId,
                expectedCondition: asset.physicalCondition,
                verificationStatus: "PENDING",
                scanCount: 0,
                isUnexpected: false,
              })),
            });
          }

          return created;
        });
        break;
      } catch (err: any) {
        if (err?.code === "P2002" && attempt < maxRetries - 1) {
          continue;
        }
        throw err;
      }
    }

    return NextResponse.json(
      {
        session: newSession,
        expectedItemsCount: assetsInScope.length,
        message: `Stock Opname session ${sessionNumber} created with ${assetsInScope.length} expected assets in scope.`,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("Error creating Stock Opname session:", err);
    return NextResponse.json({ error: err.message || "Failed to create audit session" }, { status: 500 });
  }
}

