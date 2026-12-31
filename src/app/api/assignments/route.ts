import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { AssignmentAction, UserSession } from "@/types";

const VALID_ACTIONS: AssignmentAction[] = ["ASSIGN", "RETURN", "TRANSFER", "REPLACEMENT"];

function getAllowedCompanyIds(session: UserSession): string[] | null {
  if (session.allCompanies) return null;
  if (Array.isArray(session.allowedCompanies) && session.allowedCompanies.length > 0) {
    return session.allowedCompanies;
  }
  if (session.companyId) return [session.companyId];
  return [];
}

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.role || !ROLE_PERMISSIONS[session.role]) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const permissions = ROLE_PERMISSIONS[session.role];
    if (!permissions.canViewAssets && !permissions.restrictedToOwnAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to view assignments." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const assetId = searchParams.get("assetId")?.trim();
    const companyId = searchParams.get("companyId")?.trim();
    const actionType = searchParams.get("actionType")?.trim();
    const limitParam = parseInt(searchParams.get("limit") || "50", 10);
    const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(200, limitParam)) : 50;

    const where: any = {};
    if (assetId) where.assetId = assetId;
    if (actionType && VALID_ACTIONS.includes(actionType as AssignmentAction)) {
      where.actionType = actionType;
    }

    if (permissions.restrictedToOwnAssets) {
      if (!session.employeeId) {
        return NextResponse.json({ assignments: [] });
      }
      where.employeeId = session.employeeId;
    } else {
      const allowedCompanyIds = getAllowedCompanyIds(session);
      if (allowedCompanyIds !== null) {
        if (companyId && companyId !== "ALL") {
          if (!allowedCompanyIds.includes(companyId)) {
            return NextResponse.json(
              { error: "Forbidden: You do not have access to this company." },
              { status: 403 }
            );
          }
          where.asset = { companyId };
        } else {
          where.asset = { companyId: { in: allowedCompanyIds } };
        }
      } else if (companyId && companyId !== "ALL") {
        where.asset = { companyId };
      }
    }

    const assignments = await prisma.assetAssignment.findMany({
      where,
      take: limit,
      orderBy: { assignedAt: "desc" },
      include: {
        asset: {
          select: {
            id: true,
            assetTag: true,
            assetName: true,
            category: true,
            companyId: true,
            company: { select: { id: true, code: true, name: true } },
          },
        },
        employee: {
          select: { id: true, employeeId: true, name: true, department: true },
        },
      },
    });

    return NextResponse.json({ assignments });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Database error retrieving assignments", details: error.message },
      { status: 503 }
    );
  }
}
