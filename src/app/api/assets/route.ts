import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS, sanitizeAssetForRole } from "@/lib/permissions";
import { getAllowedCompanyIds } from "@/lib/companyScope";
import { lockAssetSerial } from "@/lib/assetSerialLock";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];
    const allowedCompanyIds = getAllowedCompanyIds(session);

    if (!permissions.canViewAssets) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const companyId = searchParams.get("companyId");
    const status = searchParams.get("status");
    const category = searchParams.get("category");
    const condition = searchParams.get("condition");
    const duplicateOnly = searchParams.get("isDuplicateTag") === "true";
    const needsAttention = searchParams.get("needsAttention") === "true";
    const requestedPage = Number(searchParams.get("page") || 1);
    const requestedLimit = Number(searchParams.get("limit") || 15);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(100, requestedLimit)
      : 15;
    const skip = (page - 1) * limit;

    const where: any = {
      isArchived: status === "ARCHIVED" ? true : false,
    };

    // Employee role restriction: can only view own assigned hardware
    if (permissions.restrictedToOwnAssets) {
      if (session.employeeId) {
        where.assignedEmployeeId = session.employeeId;
      } else {
        return NextResponse.json({
          assets: [],
          total: 0,
          page,
          totalPages: 0,
          stats: null,
          role: session.role,
        });
      }
    }

    if (!permissions.restrictedToOwnAssets && allowedCompanyIds !== null) {
      if (companyId && companyId !== "ALL") {
        if (!allowedCompanyIds.includes(companyId)) {
          return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
        }
        where.companyId = companyId;
      } else {
        where.companyId = { in: allowedCompanyIds };
      }
    } else if (companyId && companyId !== "ALL") {
      where.companyId = companyId;
    }

    if (status && status !== "ALL" && status !== "ARCHIVED") {
      where.status = status;
    }

    if (category && category !== "ALL") {
      where.category = category;
    }

    if (condition && condition !== "ALL") {
      where.physicalCondition = condition;
    }

    if (duplicateOnly) {
      where.isDuplicateTag = true;
    }

    const whereAnd: any[] = [];

    if (needsAttention) {
      whereAnd.push({
        OR: [
          { isDuplicateTag: true },
          { status: { in: ["MAINTENANCE", "MISSING"] } },
          { physicalCondition: { in: ["POOR", "DAMAGED"] } },
          { serialNumber: null },
          { serialNumber: "" },
        ],
      });
    }

    if (search) {
      whereAnd.push({
        OR: [
          { assetTag: { contains: search, mode: "insensitive" } },
          { assetName: { contains: search, mode: "insensitive" } },
          { model: { contains: search, mode: "insensitive" } },
          { cpu: { contains: search, mode: "insensitive" } },
          { ram: { contains: search, mode: "insensitive" } },
          { serialNumber: { contains: search, mode: "insensitive" } },
          { laptopCode: { contains: search, mode: "insensitive" } },
          { location: { contains: search, mode: "insensitive" } },
          { username: { contains: search, mode: "insensitive" } },
          { assignedEmployee: { name: { contains: search, mode: "insensitive" } } },
        ],
      });
    }

    if (whereAnd.length > 0) {
      where.AND = whereAnd;
    }

    const [assetsRaw, total, allAssetsForStats, recentAssignmentsRaw] = await Promise.all([
      prisma.asset.findMany({
        where,
        include: {
          company: true,
          assignedEmployee: {
            include: { company: true },
          },
          assignments: {
            take: 1,
            orderBy: { assignedAt: "desc" },
            include: { employee: true },
          },
          photos: {
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.asset.count({ where }),
      // Aggregate stats scoped to active company filter
      prisma.asset.findMany({
        where: {
          isArchived: false,
          ...(!permissions.restrictedToOwnAssets && where.companyId !== undefined
            ? { companyId: where.companyId }
            : {}),
          ...(permissions.restrictedToOwnAssets && session.employeeId
            ? { assignedEmployeeId: session.employeeId }
            : {}),
        },
        select: {
          id: true,
          status: true,
          category: true,
          companyId: true,
          company: { select: { code: true, name: true } },
          physicalCondition: true,
          serialNumber: true,
          purchaseCost: true,
          netBookValue: true,
          isDuplicateTag: true,
          assignedEmployeeId: true,
        },
      }),
      // Recent assignments for IT Operations overview, filtered by active company scope
      prisma.assetAssignment.findMany({
        where: {
          ...(!permissions.restrictedToOwnAssets && where.companyId !== undefined
            ? { asset: { companyId: where.companyId } }
            : {}),
          ...(permissions.restrictedToOwnAssets && session.employeeId
            ? { employeeId: session.employeeId }
            : {}),
        },
        take: 8,
        orderBy: { assignedAt: "desc" },
        include: {
          asset: {
            select: {
              id: true,
              assetTag: true,
              assetName: true,
              category: true,
              companyId: true,
              company: { select: { code: true } },
            },
          },
          employee: {
            select: { id: true, name: true, employeeId: true },
          },
        },
      }),
    ]);

    // Sanitize records based on user's role (masking financial fields where prohibited)
    const sanitizedAssets = assetsRaw.map((asset) => sanitizeAssetForRole(asset, session.role));

    const totalCount = allAssetsForStats.length;
    const inUseCount = allAssetsForStats.filter((a) => a.status === "IN_USE").length;
    const availableCount = allAssetsForStats.filter((a) => a.status === "AVAILABLE").length;
    const maintenanceCount = allAssetsForStats.filter((a) => a.status === "MAINTENANCE").length;
    const missingCount = allAssetsForStats.filter((a) => a.status === "MISSING").length;
    const disposedCount = allAssetsForStats.filter((a) => a.status === "DISPOSED").length;
    const duplicateTagsCount = allAssetsForStats.filter((a) => a.isDuplicateTag).length;
    const missingSerialsCount = allAssetsForStats.filter((a) => !a.serialNumber || a.serialNumber.trim() === "").length;

    // Distinct set of assets needing management/operational attention
    const attentionAssetIds = new Set(
      allAssetsForStats
        .filter((a) => a.isDuplicateTag || a.status === "MAINTENANCE" || a.status === "MISSING" || !a.serialNumber || a.physicalCondition === "DAMAGED" || a.physicalCondition === "POOR")
        .map((a) => a.id)
    );

    // Grouping by Company
    const companyCountMap = new Map<string, { code: string; name: string; count: number }>();
    for (const item of allAssetsForStats) {
      const code = item.company?.code || "Other";
      const existing = companyCountMap.get(code) || { code, name: item.company?.name || code, count: 0 };
      existing.count++;
      companyCountMap.set(code, existing);
    }
    const byCompany = Array.from(companyCountMap.values()).map((c) => ({
      ...c,
      percentage: totalCount > 0 ? Math.round((c.count / totalCount) * 100) : 0,
    }));

    // Grouping by Category
    const categoryCountMap = new Map<string, number>();
    for (const item of allAssetsForStats) {
      categoryCountMap.set(item.category, (categoryCountMap.get(item.category) || 0) + 1);
    }
    const byCategory = Array.from(categoryCountMap.entries()).map(([category, count]) => ({
      category,
      count,
      percentage: totalCount > 0 ? Math.round((count / totalCount) * 100) : 0,
    }));

    // Grouping by Status
    const statusCountMap = new Map<string, number>();
    for (const item of allAssetsForStats) {
      statusCountMap.set(item.status, (statusCountMap.get(item.status) || 0) + 1);
    }
    const byStatus = Array.from(statusCountMap.entries()).map(([status, count]) => ({
      status,
      count,
    }));

    // Grouping by Condition
    const conditionCountMap = new Map<string, number>();
    for (const item of allAssetsForStats) {
      conditionCountMap.set(item.physicalCondition, (conditionCountMap.get(item.physicalCondition) || 0) + 1);
    }
    const byCondition = Array.from(conditionCountMap.entries()).map(([condition, count]) => ({
      condition,
      count,
    }));

    // Calculate dynamic stats
    const stats = {
      total: totalCount,
      inUse: inUseCount,
      available: availableCount,
      maintenance: maintenanceCount,
      missing: missingCount,
      disposed: disposedCount,
      duplicateTags: duplicateTagsCount,
      missingSerials: missingSerialsCount,
      requiringAttention: attentionAssetIds.size,
      totalAttentionIssues: duplicateTagsCount + maintenanceCount + missingCount + missingSerialsCount,
      utilizationRate: totalCount > 0 ? Math.round((inUseCount / totalCount) * 100) : 0,
      byCompany,
      byCategory,
      byStatus,
      byCondition,
      recentAssignments: recentAssignmentsRaw,
      // Financial aggregates (only populated if user role has permission)
      totalPurchaseCost: permissions.canViewFinancials
        ? allAssetsForStats.reduce((sum, a) => sum + (Number(a.purchaseCost) || 0), 0)
        : null,
      totalNetBookValue: permissions.canViewFinancials
        ? allAssetsForStats.reduce((sum, a) => sum + (Number(a.netBookValue) || 0), 0)
        : null,
    };

    return NextResponse.json({
      assets: sanitizedAssets,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      stats,
      role: session.role,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: "Failed to fetch assets from database",
        details: error.message,
        hint: "Check PostgreSQL connection in .env and verify migrations.",
      },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];
    const allowedCompanyIds = getAllowedCompanyIds(session);

    if (!permissions.canCreateAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to create assets." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      assetTag,
      assetName,
      companyId,
      category,
      model,
      cpu,
      ram,
      serialNumber,
      macAddress,
      status = "AVAILABLE",
      physicalCondition = "GOOD",
      assignedEmployeeId,
      location,
      purchaseDate,
      purchaseCost,
      usefulLifeMonths,
      depreciationMethod = "STRAIGHT_LINE",
      laptopCode,
      laptopAccount,
      username,
      notes,
    } = body;

    const validStatuses = ["AVAILABLE", "IN_USE", "MAINTENANCE", "DISPOSED", "MISSING"];
    const validCategories = ["LAPTOP", "DESKTOP", "SERVER", "MONITOR", "PRINTER", "NETWORK_EQUIPMENT", "ACCESSORY", "OTHER"];
    const validConditions = ["EXCELLENT", "GOOD", "FAIR", "POOR", "DAMAGED"];
    const validDepreciationMethods = ["STRAIGHT_LINE", "REDUCING_BALANCE", "NONE"];

    if ([assetTag, assetName, companyId, model, cpu, ram, location].some((value) => typeof value !== "string" || !value.trim())) {
      return NextResponse.json(
        { error: "Missing required fields (Asset Tag, Name, Company, Model, CPU, RAM, Location)." },
        { status: 400 }
      );
    }
    if ([serialNumber, macAddress, laptopCode, laptopAccount, username, notes]
      .some((value) => value !== null && value !== undefined && typeof value !== "string")) {
      return NextResponse.json({ error: "Optional asset text fields must be strings." }, { status: 400 });
    }
    if (assignedEmployeeId !== null && assignedEmployeeId !== undefined && typeof assignedEmployeeId !== "string") {
      return NextResponse.json({ error: "Invalid assigned employee." }, { status: 400 });
    }
    if (purchaseDate !== null && purchaseDate !== undefined && purchaseDate !== "" && typeof purchaseDate !== "string") {
      return NextResponse.json({ error: "Invalid purchase date." }, { status: 400 });
    }
    if (!validStatuses.includes(status) || status === "ARCHIVED") {
      return NextResponse.json({ error: "Invalid initial asset status." }, { status: 400 });
    }
    if (!validCategories.includes(category || "LAPTOP")) {
      return NextResponse.json({ error: "Invalid asset category." }, { status: 400 });
    }
    if (!validConditions.includes(physicalCondition || "GOOD")) {
      return NextResponse.json({ error: "Invalid physical condition." }, { status: 400 });
    }
    if (!validDepreciationMethods.includes(depreciationMethod)) {
      return NextResponse.json({ error: "Invalid depreciation method." }, { status: 400 });
    }
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(companyId)) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this company." }, { status: 403 });
    }

    const purchaseCostNumber = purchaseCost === null || purchaseCost === undefined || purchaseCost === "" ? null : Number(purchaseCost);
    const usefulLifeNumber = usefulLifeMonths === null || usefulLifeMonths === undefined || usefulLifeMonths === "" ? null : Number(usefulLifeMonths);
    if (purchaseCostNumber !== null && (!Number.isFinite(purchaseCostNumber) || purchaseCostNumber < 0)) {
      return NextResponse.json({ error: "Purchase cost must be a non-negative number." }, { status: 400 });
    }
    if (usefulLifeNumber !== null && (!Number.isInteger(usefulLifeNumber) || usefulLifeNumber < 1)) {
      return NextResponse.json({ error: "Useful life must be a positive whole number of months." }, { status: 400 });
    }
    const parsedPurchaseDate = purchaseDate ? new Date(purchaseDate) : null;
    if (parsedPurchaseDate && Number.isNaN(parsedPurchaseDate.getTime())) {
      return NextResponse.json({ error: "Invalid purchase date." }, { status: 400 });
    }

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
    if (!company) {
      return NextResponse.json({ error: "Company not found." }, { status: 400 });
    }

    let assignedEmployee = null;
    if (assignedEmployeeId) {
      if (typeof assignedEmployeeId !== "string") {
        return NextResponse.json({ error: "Invalid assigned employee." }, { status: 400 });
      }
      assignedEmployee = await prisma.employee.findUnique({ where: { id: assignedEmployeeId } });
      if (!assignedEmployee || assignedEmployee.status !== "ACTIVE") {
        return NextResponse.json({ error: "Select an active employee for the initial assignment." }, { status: 400 });
      }
      if (status !== "AVAILABLE" && status !== "IN_USE") {
        return NextResponse.json({ error: "An assigned asset must have In Use status." }, { status: 400 });
      }
    }
    if (status === "IN_USE" && !assignedEmployeeId) {
      return NextResponse.json({ error: "An employee is required for an In Use asset." }, { status: 400 });
    }

    // Check duplicate Asset Tag in database
    const existingWithSameTag = await prisma.asset.findFirst({
      where: { assetTag: { equals: assetTag.trim(), mode: "insensitive" }, isArchived: false },
    });

    const isDuplicate = !!existingWithSameTag;

    // Check unique Serial Number if provided
    if (serialNumber && serialNumber.trim() !== "") {
      const existingSerial = await prisma.asset.findFirst({
        where: {
          serialNumber: { equals: serialNumber.trim(), mode: "insensitive" },
          isArchived: false,
        },
      });
      if (existingSerial) {
        return NextResponse.json(
          { error: `Serial Number '${serialNumber}' already exists on asset ${existingSerial.assetTag}` },
          { status: 400 }
        );
      }
    }

    // Determine initial status based on employee assignment
    let finalStatus = status;
    if (assignedEmployeeId && finalStatus === "AVAILABLE") {
      finalStatus = "IN_USE";
    }

    const newAsset = await prisma.$transaction(async (tx) => {
      if (serialNumber?.trim()) {
        await lockAssetSerial(tx, serialNumber.trim());
        const duplicateSerial = await tx.asset.findFirst({
          where: { isArchived: false, serialNumber: { equals: serialNumber.trim(), mode: "insensitive" } },
          select: { assetTag: true },
        });
        if (duplicateSerial) throw new Error(`Serial Number '${serialNumber}' already exists on asset ${duplicateSerial.assetTag}`);
      }
      // If tag is duplicate, also mark previous asset as duplicate tag
      if (isDuplicate && existingWithSameTag) {
        await tx.asset.update({
          where: { id: existingWithSameTag.id },
          data: { isDuplicateTag: true },
        });
      }

      // Generate unique QR verification token
      const qrCodeToken = `QR-${companyId}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`.toUpperCase();

      const created = await tx.asset.create({
        data: {
          assetTag: assetTag.trim(),
          isDuplicateTag: isDuplicate,
          assetName: assetName.trim(),
          companyId,
          category: category || "LAPTOP",
          model: model.trim(),
          cpu: cpu.trim(),
          ram: ram.trim(),
          serialNumber: serialNumber ? serialNumber.trim() : null,
          macAddress: macAddress ? macAddress.trim() : null,
          status: finalStatus,
          physicalCondition: physicalCondition || "GOOD",
          assignedEmployeeId: assignedEmployeeId || null,
          location: location.trim(),
          purchaseDate: parsedPurchaseDate,
          purchaseCost: purchaseCostNumber,
          usefulLifeMonths: usefulLifeNumber,
          depreciationMethod,
          netBookValue: purchaseCostNumber, // Initial net book value
          laptopCode: laptopCode ? laptopCode.trim() : null,
          laptopAccount: laptopAccount ? laptopAccount.trim() : null,
          username: username ? username.trim() : null,
          notes: notes ? notes.trim() : null,
          qrCodeToken,
        },
        include: {
          company: true,
          assignedEmployee: true,
        },
      });

      // Immutable history log
      await tx.assetHistory.create({
        data: {
          assetId: created.id,
          action: "CREATED",
          performedBy: session.name,
          notes: `Asset registered by ${session.name}. Initial status: ${finalStatus}.${
            isDuplicate ? " (Tagged as duplicate Asset Tag for review)" : ""
          }`,
        },
      });

      // Immutable assignment log if assigned
      if (assignedEmployeeId) {
        await tx.assetAssignment.create({
          data: {
            assetId: created.id,
            employeeId: assignedEmployeeId,
            actionType: "ASSIGN",
            conditionAtAction: physicalCondition || "GOOD",
            performedBy: session.name,
            notes: "Initial deployment upon asset registration",
          },
        });
      }

      return created;
    });

    return NextResponse.json(
      {
        asset: sanitizeAssetForRole(newAsset, session.role),
        duplicateNotice: isDuplicate
          ? "Asset Tag matches an existing record and has been flagged for audit review."
          : null,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (typeof error?.message === "string" && error.message.startsWith("Serial Number '") && error.message.includes("' already exists on asset ")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to create asset", details: error.message },
      { status: 500 }
    );
  }
}

