import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS, sanitizeAssetForRole } from "@/lib/permissions";
import { getAllowedCompanyIds } from "@/lib/companyScope";
import { lockAssetSerial } from "@/lib/assetSerialLock";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];
    const allowedCompanyIds = getAllowedCompanyIds(session);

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

    if (!permissions.restrictedToOwnAssets && allowedCompanyIds !== null && !allowedCompanyIds.includes(asset.companyId)) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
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
    const allowedCompanyIds = getAllowedCompanyIds(session);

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
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(currentAsset.companyId)) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
    }

    const body = await request.json();
    const updateData: any = {};
    const changes: Record<string, { from: any; to: any }> = {};

    const validStatuses = ["AVAILABLE", "IN_USE", "MAINTENANCE", "DISPOSED", "ARCHIVED", "MISSING"];
    const validCategories = ["LAPTOP", "DESKTOP", "SERVER", "MONITOR", "PRINTER", "NETWORK_EQUIPMENT", "ACCESSORY", "OTHER"];
    const validConditions = ["EXCELLENT", "GOOD", "FAIR", "POOR", "DAMAGED"];
    if (body.status !== undefined && !validStatuses.includes(body.status)) {
      return NextResponse.json({ error: "Invalid asset status." }, { status: 400 });
    }
    if (body.category !== undefined && !validCategories.includes(body.category)) {
      return NextResponse.json({ error: "Invalid asset category." }, { status: 400 });
    }
    if (body.physicalCondition !== undefined && !validConditions.includes(body.physicalCondition)) {
      return NextResponse.json({ error: "Invalid physical condition." }, { status: 400 });
    }
    if (body.assignedEmployeeId !== undefined && body.assignedEmployeeId !== null && typeof body.assignedEmployeeId !== "string") {
      return NextResponse.json({ error: "Invalid assigned employee." }, { status: 400 });
    }
    if (body.companyId !== undefined && (typeof body.companyId !== "string" || !body.companyId.trim())) {
      return NextResponse.json({ error: "Invalid company." }, { status: 400 });
    }
    const textFields = ["assetTag", "assetName", "model", "cpu", "ram", "serialNumber", "macAddress", "location", "laptopCode", "laptopAccount", "username", "notes"];
    if (textFields.some((field) => body[field] !== undefined && body[field] !== null && typeof body[field] !== "string")) {
      return NextResponse.json({ error: "Asset text fields must be strings." }, { status: 400 });
    }
    if (body.purchaseDate !== undefined && body.purchaseDate !== null && body.purchaseDate !== "" && typeof body.purchaseDate !== "string") {
      return NextResponse.json({ error: "Invalid purchase date." }, { status: 400 });
    }
    if (body.companyId && allowedCompanyIds !== null && !allowedCompanyIds.includes(body.companyId)) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
    }
    if (body.companyId) {
      const company = await prisma.company.findUnique({ where: { id: body.companyId }, select: { id: true } });
      if (!company) return NextResponse.json({ error: "Company not found." }, { status: 400 });
    }
    if (body.status === "ARCHIVED" && !permissions.canArchiveAssets) {
      return NextResponse.json({ error: "Forbidden: You do not have permission to archive assets." }, { status: 403 });
    }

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
            if (value !== null && !Number.isFinite(value)) {
              return NextResponse.json({ error: `Invalid ${field}.` }, { status: 400 });
            }
            if (field === "purchaseCost" && value !== null && value < 0) {
              return NextResponse.json({ error: "Purchase cost must be a non-negative number." }, { status: 400 });
            }
            if (field === "usefulLifeMonths" && value !== null && (!Number.isInteger(value) || value < 1)) {
              return NextResponse.json({ error: "Useful life must be a positive whole number of months." }, { status: 400 });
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

    if (updateData.serialNumber !== undefined && updateData.serialNumber !== null && updateData.serialNumber.trim()) {
      const serialNumber = updateData.serialNumber.trim();
      const duplicateSerial = await prisma.asset.findFirst({
        where: {
          id: { not: params.id },
          isArchived: false,
          serialNumber: { equals: serialNumber, mode: "insensitive" },
        },
        select: { assetTag: true },
      });
      if (duplicateSerial) {
        return NextResponse.json({ error: `Serial Number '${serialNumber}' already exists on asset ${duplicateSerial.assetTag}.` }, { status: 400 });
      }
      updateData.serialNumber = serialNumber;
    } else if (updateData.serialNumber === "") {
      updateData.serialNumber = null;
    }

    const assignmentChanged =
      updateData.assignedEmployeeId !== undefined &&
      updateData.assignedEmployeeId !== currentAsset.assignedEmployeeId;
    const resultingEmployeeId = updateData.assignedEmployeeId !== undefined
      ? updateData.assignedEmployeeId
      : currentAsset.assignedEmployeeId;
    let targetEmployee: { id: string; name: string; employeeId: string; companyId: string; status: string } | null = null;

    if (assignmentChanged) {
      if (!permissions.canAssignAssets) {
        return NextResponse.json({ error: "Forbidden: You do not have permission to change asset assignments." }, { status: 403 });
      }
      if (resultingEmployeeId) {
        targetEmployee = await prisma.employee.findUnique({ where: { id: resultingEmployeeId } });
        if (!targetEmployee || targetEmployee.status !== "ACTIVE") {
          return NextResponse.json({ error: "Select an active employee for the asset assignment." }, { status: 400 });
        }
        if (updateData.status !== undefined && updateData.status !== "IN_USE") {
          return NextResponse.json({ error: "An assigned asset must have In Use status." }, { status: 400 });
        }
        if (updateData.status === undefined && currentAsset.status !== "IN_USE") {
          changes.status = { from: currentAsset.status, to: "IN_USE" };
        }
        updateData.status = "IN_USE";
      } else if (updateData.status === undefined) {
        if (currentAsset.status !== "AVAILABLE") {
          changes.status = { from: currentAsset.status, to: "AVAILABLE" };
        }
        updateData.status = "AVAILABLE";
      } else if (updateData.status === "IN_USE") {
        return NextResponse.json({ error: "An In Use asset must have an assigned employee." }, { status: 400 });
      }
    }

    if (updateData.status === "IN_USE" && !resultingEmployeeId) {
      return NextResponse.json({ error: "An In Use asset must have an assigned employee." }, { status: 400 });
    }
    if (["AVAILABLE", "MAINTENANCE", "DISPOSED", "ARCHIVED"].includes(updateData.status) && resultingEmployeeId) {
      return NextResponse.json({ error: "Return or transfer the assigned asset before changing it to this status." }, { status: 400 });
    }

    // If no changes
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({
        asset: sanitizeAssetForRole(currentAsset, session.role),
        message: "No fields modified",
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (updateData.assetTag?.trim()) {
        const duplicateTag = await tx.asset.findFirst({
          where: {
            id: { not: params.id },
            isArchived: false,
            assetTag: { equals: updateData.assetTag.trim(), mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicateTag) {
          updateData.isDuplicateTag = true;
          await tx.asset.update({ where: { id: duplicateTag.id }, data: { isDuplicateTag: true } });
        }
      }
      if (updateData.serialNumber?.trim()) {
        const serialNumber = updateData.serialNumber.trim();
        await lockAssetSerial(tx, serialNumber);
        const duplicateSerial = await tx.asset.findFirst({
          where: {
            id: { not: params.id },
            isArchived: false,
            serialNumber: { equals: serialNumber, mode: "insensitive" },
          },
          select: { assetTag: true },
        });
        if (duplicateSerial) throw new Error(`Serial Number '${serialNumber}' already exists on asset ${duplicateSerial.assetTag}.`);
      }
      if (assignmentChanged) {
        const now = new Date();
        await tx.assetAssignment.updateMany({
          where: { assetId: params.id, returnedAt: null },
          data: { returnedAt: now },
        });
        if (targetEmployee) {
          await tx.assetAssignment.create({
            data: {
              assetId: params.id,
              employeeId: targetEmployee.id,
              actionType: currentAsset.assignedEmployeeId ? "TRANSFER" : "ASSIGN",
              conditionAtAction: updateData.physicalCondition || currentAsset.physicalCondition,
              assignedAt: now,
              performedBy: session.name,
              notes: "Assignment recorded through asset edit.",
            },
          });
        }
      }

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
    if (typeof error?.message === "string" && error.message.startsWith("Serial Number '") && error.message.includes("' already exists on asset ")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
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
    const allowedCompanyIds = getAllowedCompanyIds(session);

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
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(asset.companyId)) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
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

