import { NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getSession } from "@/backend/auth";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { UserSession } from "@/shared/types";

async function canAccessCompany(userSession: UserSession, companyId: string | null): Promise<boolean> {
  if (userSession.allCompanies === true) return true;
  const scopedTokens = [
    ...(userSession.allowedCompanies || []),
    ...(userSession.companyId ? [userSession.companyId] : []),
  ].filter(Boolean);
  if (scopedTokens.length === 0) {
    return userSession.allCompanies !== false;
  }
  if (!companyId) return false;
  const companies = await prisma.company.findMany({
    where: {
      OR: [{ id: { in: scopedTokens } }, { code: { in: scopedTokens } }],
    },
    select: { id: true },
  });
  return companies.some((c) => c.id === companyId);
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const userSession = await getSession();
    const permissions = ROLE_PERMISSIONS[userSession.role];

    if (!permissions.canReconcileStockOpname) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to reconcile Stock Opname audits." },
        { status: 403 }
      );
    }

    const { id: sessionId } = params;
    const body = await request.json().catch(() => ({}));
    const {
      applyLocationUpdates = true,
      applyConditionUpdates = true,
      markUnscannedAsMissing = false,
      reconciliationNotes,
    } = body;

    const sessionScopeCheck = await prisma.stockOpnameSession.findUnique({
      where: { id: sessionId },
      select: { id: true, companyId: true },
    });

    if (!sessionScopeCheck) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (!(await canAccessCompany(userSession, sessionScopeCheck.companyId))) {
      return NextResponse.json({ error: "Forbidden: Session is outside your company scope" }, { status: 403 });
    }

    const outcome = await prisma.$transaction(
      async (tx) => {
        const session = await tx.stockOpnameSession.findUnique({
          where: { id: sessionId },
          include: {
            items: {
              include: {
                asset: true,
              },
            },
          },
        });

        if (!session) {
          return { status: 404 as const, error: "Session not found" };
        }

        if (session.status === "COMPLETED") {
          return {
            status: 409 as const,
            error: `Session ${session.sessionNumber} has already been reconciled.`,
          };
        }

        if (session.status === "CANCELLED") {
          return {
            status: 400 as const,
            error: `Cannot reconcile cancelled session ${session.sessionNumber}.`,
          };
        }

        let updatedAssetCount = 0;
        let missingMarkedCount = 0;

        for (const item of session.items) {
          const asset = item.asset;
          const changes: Record<string, { from: any; to: any }> = {};
          const assetUpdate: any = {};

          // Do not mutate out-of-scope unexpected assets (prevents cross-company mutation)
          if (item.isUnexpected) {
            await tx.stockOpnameItem.update({
              where: { id: item.id },
              data: { reconciled: true },
            });
            continue;
          }

          // 1. Process location updates
          if (
            applyLocationUpdates &&
            item.actualLocation &&
            item.actualLocation.trim().toLowerCase() !== asset.location.trim().toLowerCase()
          ) {
            changes.location = { from: asset.location, to: item.actualLocation };
            assetUpdate.location = item.actualLocation;
          }

          // 2. Process physical condition updates
          if (
            applyConditionUpdates &&
            item.actualCondition &&
            item.actualCondition !== asset.physicalCondition
          ) {
            changes.physicalCondition = { from: asset.physicalCondition, to: item.actualCondition };
            assetUpdate.physicalCondition = item.actualCondition;
          }

          // 3. Process missing unscanned assets
          if (item.verificationStatus === "PENDING" && !item.scannedAt) {
            const canMarkMissing =
              !asset.isArchived &&
              asset.status !== "DISPOSED" &&
              asset.status !== "ARCHIVED" &&
              asset.status !== "MISSING";
            if (markUnscannedAsMissing && canMarkMissing) {
              changes.status = { from: asset.status, to: "MISSING" };
              assetUpdate.status = "MISSING";
              missingMarkedCount++;
            }
            await tx.stockOpnameItem.update({
              where: { id: item.id },
              data: {
                verificationStatus: "MISSING",
                reconciled: true,
                discrepancyNotes:
                  "Asset was not scanned during the audit session; marked as MISSING.",
              },
            });
          } else {
            await tx.stockOpnameItem.update({
              where: { id: item.id },
              data: { reconciled: true },
            });
          }

          // Apply asset updates & record immutable history log
          if (Object.keys(assetUpdate).length > 0) {
            await tx.asset.update({
              where: { id: asset.id },
              data: assetUpdate,
            });

            await tx.assetHistory.create({
              data: {
                assetId: asset.id,
                action: "STOCK_OPNAME_RECONCILED",
                changes,
                notes: `Reconciled during Stock Opname session ${session.sessionNumber}. Auditor: ${session.conductedBy || userSession.name}.${reconciliationNotes ? " Notes: " + reconciliationNotes : ""}`,
                performedBy: userSession.name,
              },
            });

            updatedAssetCount++;
          }
        }

        const safeNotes =
          typeof reconciliationNotes === "string" ? reconciliationNotes.trim() : "";
        const auditClosureNote = safeNotes
          ? `${session.notes || ""}\n[Reconciled by ${userSession.name} on ${new Date().toISOString()}]: ${safeNotes}`
          : session.notes;

        await tx.stockOpnameSession.update({
          where: { id: session.id },
          data: {
            status: "COMPLETED",
            endDate: new Date(),
            reconciledAt: new Date(),
            reconciledBy: userSession.name,
            notes: auditClosureNote,
          },
        });

        return {
          status: 200 as const,
          sessionNumber: session.sessionNumber,
          updatedAssetCount,
          missingMarkedCount,
        };
      },
      { timeout: 30000, maxWait: 10000 }
    );

    if (outcome.status !== 200) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json({
      success: true,
      message: `Stock Opname session ${outcome.sessionNumber} successfully reconciled.`,
      updatedAssetCount: outcome.updatedAssetCount,
      missingMarkedCount: outcome.missingMarkedCount,
      reconciledBy: userSession.name,
    });
  } catch (err: any) {
    console.error("Error reconciling Stock Opname session:", err);
    return NextResponse.json({ error: err.message || "Failed to reconcile audit session" }, { status: 500 });
  }
}

