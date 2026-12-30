import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS, sanitizeAssetForRole } from "@/lib/permissions";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];

    if (!permissions.canViewAssets && !permissions.restrictedToOwnAssets) {
      return NextResponse.json({ error: "Forbidden: You do not have permission to view assets." }, { status: 403 });
    }

    const asset = await prisma.asset.findUnique({
      where: { id: params.id },
      include: {
        company: true,
        assignedEmployee: {
          include: { company: true },
        },
        assignments: {
          orderBy: { assignedAt: "desc" },
          include: { employee: true },
        },
        photos: {
          orderBy: { createdAt: "desc" },
        },
        historyLogs: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    if (permissions.restrictedToOwnAssets && asset.assignedEmployeeId !== session.employeeId) {
      return NextResponse.json({ error: "Access denied to this asset" }, { status: 403 });
    }

    return NextResponse.json({
      asset: sanitizeAssetForRole(asset, session.role),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Error retrieving asset", details: error.message },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];

    if (!permissions.canEditAssets && !permissions.canEditFinancials) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to edit assets." },
        { status: 403 }
      );
    }

    const currentAsset = await prisma.asset.findUnique({
      where: { id: params.id },
    });

    if (!currentAsset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    const body = await request.json();
    const updateData: any = {};
    const changes: Record<string, { from: any; to: any }> = {};

    // Fields that IT_ADMIN & SUPER_ADMIN can edit
    if (permissions.canEditAssets) {
      const allowedGeneralFields = [
        "assetTag",
        "companyId",
        "status",
        "assignedEmployeeId",
        "assetName",
        "category",
        "model",
        "cpu",
        "ram",
        "serialNumber",
        "macAddress",
        "physicalCondition",
        "location",
        "laptopCode",
        "laptopAccount",
        "username",
        "notes",
      ];

      for (const field of allowedGeneralFields) {
        if (body[field] !== undefined && body[field] !== (currentAsset as any)[field]) {
          changes[field] = { from: (currentAsset as any)[field], to: body[field] };
          updateData[field] = body[field];
        }
      }

      if (body.status !== undefined) {
        const shouldBeArchived = body.status === "ARCHIVED";
        if (shouldBeArchived !== currentAsset.isArchived) {
          changes.isArchived = { from: currentAsset.isArchived, to: shouldBeArchived };
          updateData.isArchived = shouldBeArchived;
        }
      }
    }

    // Financial fields (Restricted to FINANCE and SUPER_ADMIN)
    if (permissions.canEditFinancials) {
      const allowedFinanceFields = [
        "purchaseDate",
        "purchaseCost",
        "usefulLifeMonths",
        "depreciationMethod",
        "netBookValue",
        "accumulatedDepreciation",
      ];

      for (const field of allowedFinanceFields) {
        if (body[field] !== undefined) {
          if (field === "purchaseDate") {
            const value = body[field] ? new Date(body[field]) : null;
            if (value instanceof Date && Number.isNaN(value.getTime())) {
              return NextResponse.json({ error: "Invalid purchase date." }, { status: 400 });
            }
            const currentValue = currentAsset.purchaseDate;
            const changed =
              (value instanceof Date ? value.toISOString().slice(0, 10) : null) !==
              (currentValue?.toISOString?.().slice(0, 10) ?? null);
            if (changed) {
              changes[field] = { from: currentValue, to: value };
              updateData[field] = value;
            }
          } else if (field === "depreciationMethod") {
            const validMethods = ["STRAIGHT_LINE", "REDUCING_BALANCE", "NONE"];
            if (body[field] === null || body[field] === "") {
              continue;
            }
            if (typeof body[field] !== "string" || !validMethods.includes(body[field])) {
              return NextResponse.json({ error: "Invalid depreciation method." }, { status: 400 });
            }
            if (body[field] !== currentAsset.depreciationMethod) {
              changes[field] = { from: currentAsset.depreciationMethod, to: body[field] };
              updateData[field] = body[field];
            }
          } else {
            const value =
              body[field] !== null && body[field] !== "" ? Number(body[field]) : null;
            if (value !== null && Number.isNaN(value)) {
              return NextResponse.json({ error: `Invalid ${field}.` }, { status: 400 });
            }
            const currentValue = (currentAsset as any)[field];
            const currentNum =
              currentValue !== null && currentValue !== undefined ? Number(currentValue) : null;
            if (value !== currentNum) {
              changes[field] = { from: currentValue, to: value };
              updateData[field] = value;
            }
          }
        }
      }
    }

    // If no changes
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({
        asset: sanitizeAssetForRole(currentAsset, session.role),
        message: "No fields modified",
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.asset.update({
        where: { id: params.id },
        data: updateData,
        include: {
          company: true,
          assignedEmployee: true,
          photos: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      // Immutable history log recording exact field diff
      await tx.assetHistory.create({
        data: {
          assetId: params.id,
          action: "UPDATED",
          performedBy: session.name,
          changes,
          notes: `Updated by ${session.name} (${session.role})`,
        },
      });

      return result;
    });

    return NextResponse.json({
      asset: sanitizeAssetForRole(updated, session.role),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to update asset", details: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];

    if (!permissions.canArchiveAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to archive assets." },
        { status: 403 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id: params.id },
    });

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    // Soft archive preserving historical integrity
    await prisma.$transaction(async (tx) => {
      await tx.asset.update({
        where: { id: params.id },
        data: {
          isArchived: true,
          status: "ARCHIVED",
        },
      });

      await tx.assetHistory.create({
        data: {
          assetId: params.id,
          action: "ARCHIVED",
          performedBy: session.name,
          notes: `Asset archived by ${session.name}. Retained in database for audit compliance.`,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: `Asset ${asset.assetTag} successfully archived.`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to archive asset", details: error.message },
      { status: 500 }
    );
  }
}

