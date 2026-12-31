import { NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getSession } from "@/backend/auth";
import { ROLE_PERMISSIONS, sanitizeAssetForRole } from "@/shared/permissions";
import { parseQRScanInput } from "@/shared/qrcode";
import { PhysicalCondition, UserSession } from "@/shared/types";

const VALID_CONDITIONS: PhysicalCondition[] = ["EXCELLENT", "GOOD", "FAIR", "POOR", "DAMAGED"];

function isOptionalString(val: unknown): val is string | null | undefined {
  return val === undefined || val === null || typeof val === "string";
}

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

    if (!permissions.canManageStockOpname) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const { id: sessionId } = params;
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const {
      rawInput,
      assetId: explicitAssetId,
      assetTag: explicitAssetTag,
      qrCodeToken: explicitToken,
      actualLocation,
      actualCondition,
      actualEmployeeId,
      scannedAt: clientScannedAt,
      notes,
    } = body as Record<string, unknown>;

    if (
      !isOptionalString(rawInput) ||
      !isOptionalString(explicitAssetId) ||
      !isOptionalString(explicitAssetTag) ||
      !isOptionalString(explicitToken) ||
      !isOptionalString(actualLocation) ||
      !isOptionalString(actualCondition) ||
      !isOptionalString(actualEmployeeId) ||
      !isOptionalString(clientScannedAt) ||
      !isOptionalString(notes)
    ) {
      return NextResponse.json({ error: "Invalid field type in scan payload" }, { status: 400 });
    }

    if (actualCondition && !VALID_CONDITIONS.includes(actualCondition as PhysicalCondition)) {
      return NextResponse.json({ error: "Invalid actualCondition value" }, { status: 400 });
    }

    // 1. Verify session exists and is active
    const session = await prisma.stockOpnameSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return NextResponse.json({ error: "Audit session not found" }, { status: 404 });
    }

    if (!(await canAccessCompany(userSession, session.companyId))) {
      return NextResponse.json({ error: "Forbidden: Session is outside your company scope" }, { status: 403 });
    }

    if (session.status === "COMPLETED" || session.status === "CANCELLED") {
      return NextResponse.json(
        { error: `Cannot scan into session ${session.sessionNumber} because its status is ${session.status}.` },
        { status: 400 }
      );
    }

    // 2. Parse input (from QR code, camera, barcode, or manual string)
    let parsedId = typeof explicitAssetId === "string" && explicitAssetId.trim() ? explicitAssetId.trim() : undefined;
    let parsedTag = typeof explicitAssetTag === "string" && explicitAssetTag.trim() ? explicitAssetTag.trim() : undefined;
    let parsedToken = typeof explicitToken === "string" && explicitToken.trim() ? explicitToken.trim() : undefined;
    const rawTrimmed = typeof rawInput === "string" ? rawInput.trim() : "";

    if (rawTrimmed) {
      const parsed = parseQRScanInput(rawTrimmed);
      if (parsed.assetId && !parsedId) parsedId = parsed.assetId;
      if (parsed.assetTag && !parsedTag) parsedTag = parsed.assetTag;
      if (parsed.qrCodeToken && !parsedToken) parsedToken = parsed.qrCodeToken;
    }

    if (!parsedId && !parsedToken && !parsedTag && !rawTrimmed) {
      return NextResponse.json(
        { error: "Please provide a valid QR Code payload, Asset Tag, or Asset ID." },
        { status: 400 }
      );
    }

    // 3. Deterministic target asset lookup (prefer session's companyId on duplicate tags)
    const assetInclude = {
      company: { select: { id: true, code: true, name: true } },
      assignedEmployee: {
        select: { id: true, employeeId: true, name: true, department: true },
      },
    };

    const findScopedAsset = async (whereExtra: Record<string, unknown>) => {
      if (session.companyId) {
        const scopedHit = await prisma.asset.findFirst({
          where: { ...whereExtra, companyId: session.companyId, isArchived: false },
          include: assetInclude,
        });
        if (scopedHit) return scopedHit;
      }
      return prisma.asset.findFirst({
        where: { ...whereExtra, isArchived: false },
        include: assetInclude,
      });
    };

    let asset = null;
    if (parsedId) {
      asset = await findScopedAsset({ id: parsedId });
    }
    if (!asset && parsedToken) {
      asset = await findScopedAsset({ qrCodeToken: parsedToken });
    }
    if (!asset && parsedTag) {
      asset = await findScopedAsset({ assetTag: parsedTag });
    }
    if (!asset && rawTrimmed) {
      asset =
        (await findScopedAsset({ id: rawTrimmed })) ||
        (await findScopedAsset({ serialNumber: rawTrimmed })) ||
        (await findScopedAsset({ qrCodeToken: rawTrimmed }));
    }

    if (!asset) {
      return NextResponse.json(
        {
          error: "Asset not found",
          message: `No active hardware asset found matching: ${rawTrimmed || parsedTag || parsedId}`,
          notFoundInput: rawTrimmed || parsedTag || parsedId,
        },
        { status: 404 }
      );
    }

    const hasEmployeeOverride = actualEmployeeId !== undefined;
    const normalizedEmployeeId =
      typeof actualEmployeeId === "string" && actualEmployeeId.trim() ? actualEmployeeId.trim() : null;

    if (normalizedEmployeeId) {
      const empExists = await prisma.employee.findUnique({
        where: { id: normalizedEmployeeId },
        select: { id: true },
      });
      if (!empExists) {
        return NextResponse.json({ error: "Selected employee does not exist" }, { status: 400 });
      }
    }

    let scanTimestamp = new Date();
    if (clientScannedAt) {
      const parsedDate = new Date(clientScannedAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid scannedAt timestamp" }, { status: 400 });
      }
      scanTimestamp = parsedDate;
    }

    const auditor = userSession.name || userSession.email;
    const resolvedLocation =
      typeof actualLocation === "string" && actualLocation.trim()
        ? actualLocation.trim()
        : asset.location;
    const resolvedCondition: PhysicalCondition =
      (actualCondition as PhysicalCondition | undefined) || asset.physicalCondition;

    // 4. Check if asset already exists in session items
    const existingItem = await prisma.stockOpnameItem.findUnique({
      where: {
        sessionId_assetId: {
          sessionId,
          assetId: asset.id,
        },
      },
    });

    let updatedItem;
    let isDuplicateScan = false;
    let isUnexpected = false;
    let discrepancyType: "NONE" | "DUPLICATE" | "LOCATION_MISMATCH" | "USER_MISMATCH" | "UNEXPECTED" = "NONE";
    const discrepancyNotesArr: string[] = [];

    const buildExpectedUpdateData = (item: NonNullable<typeof existingItem>) => {
      const dup = item.scanCount > 0;
      const nextCount = item.scanCount + 1;
      const notesList: string[] = [];
      let disc: "NONE" | "DUPLICATE" | "LOCATION_MISMATCH" | "USER_MISMATCH" | "UNEXPECTED" = "NONE";

      if (dup) {
        disc = "DUPLICATE";
        notesList.push(`Duplicate scan #${nextCount} recorded at ${scanTimestamp.toLocaleTimeString()}`);
      }

      const nextEmployeeId = hasEmployeeOverride ? normalizedEmployeeId : item.actualEmployeeId;
      const nextCondition = (actualCondition as PhysicalCondition | undefined) || item.actualCondition || asset.physicalCondition;

      if (item.isUnexpected) {
        notesList.push(
          `Unexpected asset: Not part of original audit scope (Belongs to ${asset.company.code}, Location '${asset.location}')`
        );
        return {
          dup,
          isUnexpectedItem: true,
          disc: "UNEXPECTED" as const,
          notesList,
          data: {
            scannedAt: scanTimestamp,
            scannedBy: auditor,
            verificationStatus: "UNREGISTERED" as const,
            actualLocation: resolvedLocation,
            actualCondition: nextCondition,
            actualEmployeeId: nextEmployeeId,
            scanCount: { increment: 1 },
            discrepancyNotes: notesList.join(". "),
            notes: notes ? (item.notes ? `${item.notes}\n${notes}` : notes) : item.notes,
          },
        };
      }

      const locationMismatch = Boolean(
        item.expectedLocation &&
        resolvedLocation &&
        item.expectedLocation.trim().toLowerCase() !== resolvedLocation.trim().toLowerCase()
      );

      const userMismatch =
        hasEmployeeOverride &&
        (item.expectedEmployeeId || null) !== normalizedEmployeeId;

      let verificationStatus: "VERIFIED" | "MISMATCH_LOCATION" | "MISMATCH_USER" = "VERIFIED";

      if (locationMismatch) {
        verificationStatus = "MISMATCH_LOCATION";
        if (disc === "NONE") disc = "LOCATION_MISMATCH";
        notesList.push(
          `Location mismatch: Expected '${item.expectedLocation}', found at '${resolvedLocation}'`
        );
      }

      if (userMismatch) {
        verificationStatus = "MISMATCH_USER";
        if (disc === "NONE") disc = "USER_MISMATCH";
        notesList.push(`Assignee mismatch: Expected different custodian than recorded`);
      }

      if (nextCondition !== item.expectedCondition) {
        notesList.push(
          `Condition changed: was '${item.expectedCondition}', now '${nextCondition}'`
        );
      }

      return {
        dup,
        isUnexpectedItem: false,
        disc,
        notesList,
        data: {
          scannedAt: scanTimestamp,
          scannedBy: auditor,
          verificationStatus,
          actualLocation: resolvedLocation,
          actualCondition: nextCondition,
          actualEmployeeId: nextEmployeeId,
          scanCount: { increment: 1 },
          discrepancyNotes: notesList.length > 0 ? notesList.join(". ") : null,
          notes: notes ? (item.notes ? `${item.notes}\n${notes}` : notes) : item.notes,
        },
      };
    };

    const itemInclude = {
      asset: {
        include: {
          company: { select: { id: true, code: true, name: true } },
          assignedEmployee: { select: { id: true, employeeId: true, name: true } },
        },
      },
    };

    if (existingItem) {
      const plan = buildExpectedUpdateData(existingItem);
      isDuplicateScan = plan.dup;
      isUnexpected = plan.isUnexpectedItem;
      discrepancyType = plan.disc;
      updatedItem = await prisma.stockOpnameItem.update({
        where: { id: existingItem.id },
        data: plan.data,
        include: itemInclude,
      });
    } else {
      isUnexpected = true;
      discrepancyType = "UNEXPECTED";
      discrepancyNotesArr.push(
        `Unexpected asset: Not part of original audit scope (Belongs to ${asset.company.code}, Location '${asset.location}')`
      );

      try {
        updatedItem = await prisma.stockOpnameItem.create({
          data: {
            sessionId,
            assetId: asset.id,
            expectedLocation: asset.location,
            expectedEmployeeId: asset.assignedEmployeeId,
            expectedCondition: asset.physicalCondition,
            actualLocation: resolvedLocation,
            actualCondition: resolvedCondition,
            actualEmployeeId: hasEmployeeOverride ? normalizedEmployeeId : asset.assignedEmployeeId,
            scannedAt: scanTimestamp,
            scannedBy: auditor,
            verificationStatus: "UNREGISTERED",
            isUnexpected: true,
            scanCount: 1,
            discrepancyNotes: discrepancyNotesArr.join(". "),
            notes: notes || undefined,
          },
          include: itemInclude,
        });
      } catch (createErr: any) {
        if (createErr?.code !== "P2002") throw createErr;
        const racedItem = await prisma.stockOpnameItem.findUnique({
          where: { sessionId_assetId: { sessionId, assetId: asset.id } },
        });
        if (!racedItem) throw createErr;
        const plan = buildExpectedUpdateData(racedItem);
        isDuplicateScan = plan.dup;
        isUnexpected = plan.isUnexpectedItem;
        discrepancyType = plan.disc;
        updatedItem = await prisma.stockOpnameItem.update({
          where: { id: racedItem.id },
          data: plan.data,
          include: itemInclude,
        });
      }
    }

    const sanitizedAsset = sanitizeAssetForRole(asset, userSession.role);
    const sanitizedItem = {
      ...updatedItem,
      asset: sanitizeAssetForRole(updatedItem.asset, userSession.role),
    };

    return NextResponse.json({
      success: true,
      message: `Scanned: ${asset.assetTag} - ${asset.assetName} [${updatedItem.verificationStatus}]`,
      item: sanitizedItem,
      asset: sanitizedAsset,
      isDuplicateScan,
      isUnexpected,
      discrepancyType,
      verificationStatus: updatedItem.verificationStatus,
      discrepancyNotes: updatedItem.discrepancyNotes,
    });
  } catch (err: any) {
    console.error("Error processing scan:", err);
    return NextResponse.json({ error: err.message || "Failed to process scan" }, { status: 500 });
  }
}

