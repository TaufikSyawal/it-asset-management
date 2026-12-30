import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { parseExcelInventory } from "@/lib/excel";
import { getAllowedCompanyIds } from "@/lib/companyScope";
import { lockAssetSerial } from "@/lib/assetSerialLock";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    const permissions = ROLE_PERMISSIONS[session.role];
    const allowedCompanyIds = getAllowedCompanyIds(session);

    if (!permissions.canImportAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to import asset records." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const isDryRun = formData.get("dryRun") === "true";

    if (!file) {
      return NextResponse.json({ error: "No Excel file provided." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const parsed = parseExcelInventory(Buffer.from(arrayBuffer));

    if (parsed.totalRows === 0) {
      return NextResponse.json({ error: "Excel file contains no data rows." }, { status: 400 });
    }

    // Pre-fetch existing companies & employees for quick resolution
    const [allCompanies, employees, existingAssets] = await Promise.all([
      prisma.company.findMany(),
      prisma.employee.findMany({
        where: {
          status: { notIn: ["INACTIVE", "RESIGNED"] },
          ...(allowedCompanyIds !== null ? { companyId: { in: allowedCompanyIds } } : {}),
        },
      }),
      prisma.asset.findMany({
        where: {
          isArchived: false,
          ...(allowedCompanyIds !== null ? { companyId: { in: allowedCompanyIds } } : {}),
        },
        select: { id: true, assetTag: true, serialNumber: true },
      }),
    ]);

    const companies = allowedCompanyIds === null
      ? allCompanies
      : allCompanies.filter((company) => allowedCompanyIds.includes(company.id));
    const companyMap = new Map(companies.map((c) => [c.code.toUpperCase(), c]));
    const normalizeName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
    const normalizeTag = (value: string) => value.trim().toLowerCase();
    const employeesById = new Map(
      employees.map((employee) => [employee.employeeId.trim().toLowerCase(), employee])
    );
    const employeesByCompanyAndName = new Map<string, typeof employees>();
    for (const employee of employees) {
      const key = `${employee.companyId}|${normalizeName(employee.name)}`;
      const matches = employeesByCompanyAndName.get(key) || [];
      matches.push(employee);
      employeesByCompanyAndName.set(key, matches);
    }

    const existingAssetsByTag = new Map<string, string[]>();
    for (const asset of existingAssets) {
      const tag = normalizeTag(asset.assetTag);
      const ids = existingAssetsByTag.get(tag) || [];
      ids.push(asset.id);
      existingAssetsByTag.set(tag, ids);
    }
    const existingTags = new Set(existingAssetsByTag.keys());
    const existingSerials = new Set(
      existingAssets.map((asset) => asset.serialNumber?.trim().toLowerCase()).filter(Boolean)
    );

    // Track tag occurrences within this batch
    const batchTagCounts = new Map<string, number>();
    const batchSerialCounts = new Map<string, number>();
    for (const row of parsed.rows) {
      const tagLower = normalizeTag(row.assetTag);
      batchTagCounts.set(tagLower, (batchTagCounts.get(tagLower) || 0) + 1);
      const serial = row.serialNumber?.trim().toLowerCase();
      if (serial) batchSerialCounts.set(serial, (batchSerialCounts.get(serial) || 0) + 1);
    }

    // Flag rows with duplicate tags (either within the batch or matching existing assets)
    const employeeIdsByRow = new Map<number, string>();
    const employeeResolutionErrors: Array<{ row: number; error: string }> = [];
    const processedRows = parsed.rows.map((row) => {
      const tagLower = normalizeTag(row.assetTag);
      const isDuplicate = existingTags.has(tagLower) || (batchTagCounts.get(tagLower) || 0) > 1;
      const processed = {
        ...row,
        isDuplicateTag: isDuplicate,
      };

      const requestedCompany = allCompanies.find((company) => company.code.toUpperCase() === row.companyCode.toUpperCase());
      if (allowedCompanyIds !== null && (!requestedCompany || !allowedCompanyIds.includes(requestedCompany.id))) {
        processed.isValid = false;
        processed.errors.push(`Company "${row.companyCode}" is outside your access scope.`);
        return processed;
      }

      if (!processed.isValid) return processed;
      const serial = processed.serialNumber?.trim().toLowerCase();
      if (serial && (existingSerials.has(serial) || (batchSerialCounts.get(serial) || 0) > 1)) {
        processed.isValid = false;
        processed.errors.push(`Serial Number "${processed.serialNumber}" already exists or is duplicated in this workbook.`);
        return processed;
      }
      if (processed.status === "IN_USE" && !processed.employeeName && !processed.employeeId) {
        processed.isValid = false;
        processed.errors.push("An employee is required for an In Use asset.");
        return processed;
      }

      if (processed.employeeName || processed.employeeId) {
        const company = companyMap.get(processed.companyCode.toUpperCase());
        if (!company) {
          processed.isValid = false;
          const error = `Cannot resolve employee "${processed.employeeName || processed.employeeId}" because company "${processed.companyCode}" is not in the employee directory. Add the company and employee first.`;
          processed.errors.push(error);
          employeeResolutionErrors.push({ row: processed.rowNumber, error });
          return processed;
        }

        let employee =
          processed.employeeId
            ? employeesById.get(processed.employeeId.trim().toLowerCase())
            : employeesByCompanyAndName
                .get(`${company.id}|${normalizeName(processed.employeeName || "")}`)?.[0];

        if (processed.employeeId) {
          if (!employee || employee.companyId !== company.id) {
            processed.isValid = false;
            const error = `Employee ID "${processed.employeeId}" was not found in active employees for company "${processed.companyCode}".`;
            processed.errors.push(error);
            employeeResolutionErrors.push({ row: processed.rowNumber, error });
            return processed;
          }
          if (
            processed.employeeName &&
            normalizeName(employee.name) !== normalizeName(processed.employeeName)
          ) {
            processed.isValid = false;
            const error = `Employee ID "${processed.employeeId}" does not match the supplied name "${processed.employeeName}".`;
            processed.errors.push(error);
            employeeResolutionErrors.push({ row: processed.rowNumber, error });
            return processed;
          }
        } else {
          const matches =
            employeesByCompanyAndName.get(
              `${company.id}|${normalizeName(processed.employeeName || "")}`
            ) || [];
          if (matches.length === 0) {
            processed.isValid = false;
            const error = `No active employee named "${processed.employeeName}" was found in company "${processed.companyCode}".`;
            processed.errors.push(error);
            employeeResolutionErrors.push({ row: processed.rowNumber, error });
            return processed;
          }
          if (matches.length > 1) {
            processed.isValid = false;
            const error = `Ambiguous employee name "${processed.employeeName}" in company "${processed.companyCode}"; use Employee ID to disambiguate.`;
            processed.errors.push(error);
            employeeResolutionErrors.push({ row: processed.rowNumber, error });
            return processed;
          }
          employee = matches[0];
        }

        employeeIdsByRow.set(processed.rowNumber, employee.id);
      }

      return processed;
    });

    if (isDryRun) {
      return NextResponse.json({
        preview: processedRows.slice(0, 50),
        totalRows: parsed.totalRows,
        validRows: processedRows.filter((r) => r.isValid).length,
        invalidRows: processedRows.filter((r) => !r.isValid).length,
        duplicateTagsCount: processedRows.filter((r) => r.isDuplicateTag).length,
        errors: processedRows
          .filter((r) => !r.isValid)
          .slice(0, 50)
          .map((r) => ({ row: r.rowNumber, error: r.errors.join(", ") })),
      });
    }

    if (employeeResolutionErrors.length > 0) {
      return NextResponse.json(
        {
          error: "Employee resolution failed. Nothing was imported.",
          success: false,
          importedCount: 0,
          errorsCount: employeeResolutionErrors.length,
          errors: employeeResolutionErrors,
        },
        { status: 400 }
      );
    }

    // Commit to PostgreSQL
    let importedCount = 0;
    const errors: Array<{ row: number; error: string }> = [];

    await prisma.$transaction(
      async (tx) => {
        const duplicateExistingIds = new Set<string>();
        for (const row of processedRows) {
          if (row.isValid && row.isDuplicateTag) {
            for (const id of existingAssetsByTag.get(normalizeTag(row.assetTag)) || []) {
              duplicateExistingIds.add(id);
            }
          }
        }
        if (duplicateExistingIds.size > 0) {
          await tx.asset.updateMany({
            where: { id: { in: Array.from(duplicateExistingIds) }, isArchived: false },
            data: { isDuplicateTag: true },
          });
        }

        for (const row of processedRows) {
          if (!row.isValid) {
            errors.push({ row: row.rowNumber, error: row.errors.join(", ") });
            continue;
          }

          // Resolve company or fallback to GMD
          let company = companyMap.get(row.companyCode.toUpperCase());
          if (!company) {
            company = await tx.company.upsert({
              where: { code: row.companyCode.toUpperCase() },
              create: {
                code: row.companyCode.toUpperCase(),
                name: row.companyCode.toUpperCase(),
              },
              update: {},
            });
            companyMap.set(company.code.toUpperCase(), company);
          }

          // Employee resolution was fully validated before the transaction.
          const employeeId = employeeIdsByRow.get(row.rowNumber) || null;

          if (row.serialNumber?.trim()) {
            const serialNumber = row.serialNumber.trim();
            await lockAssetSerial(tx, serialNumber);
            const existingSerial = await tx.asset.findFirst({
              where: { isArchived: false, serialNumber: { equals: serialNumber, mode: "insensitive" } },
              select: { assetTag: true },
            });
            if (existingSerial) {
              errors.push({ row: row.rowNumber, error: `Serial Number "${serialNumber}" already exists on asset ${existingSerial.assetTag}.` });
              continue;
            }
          }

          const qrToken = `QR-${company.code}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`.toUpperCase();

          const createdAsset = await tx.asset.create({
            data: {
              assetTag: row.assetTag,
              isDuplicateTag: row.isDuplicateTag,
              assetName: row.assetName,
              companyId: company.id,
              category: row.category,
              model: row.model,
              cpu: row.cpu,
              ram: row.ram,
              serialNumber: row.serialNumber || null,
              macAddress: row.macAddress || null,
              status: employeeId ? "IN_USE" : row.status,
              physicalCondition: row.physicalCondition,
              assignedEmployeeId: employeeId,
              location: row.location,
              purchaseDate: row.purchaseDate ? new Date(row.purchaseDate) : null,
              purchaseCost: row.purchaseCost ?? null,
              usefulLifeMonths: row.usefulLifeMonths ?? null,
              netBookValue: row.purchaseCost ?? null,
              laptopCode: row.laptopCode || null,
              laptopAccount: row.laptopAccount || null,
              username: row.username || null,
              notes: row.notes || null,
              qrCodeToken: qrToken,
            },
          });

          // Immutable initial history log
          await tx.assetHistory.create({
            data: {
              assetId: createdAsset.id,
              action: "IMPORTED",
              performedBy: session.name,
              notes: `Batch imported from Excel by ${session.name}.${
                row.isDuplicateTag ? " Flagged for duplicate Asset Tag audit." : ""
              }`,
            },
          });

          // Immutable assignment log if employee was linked
          if (employeeId) {
            await tx.assetAssignment.create({
              data: {
                assetId: createdAsset.id,
                employeeId,
                actionType: "ASSIGN",
                conditionAtAction: row.physicalCondition,
                performedBy: session.name,
                notes: "Initial deployment recorded via Excel batch import",
              },
            });
          }

          importedCount++;
        }
      },
      { timeout: 60000 }
    );

    return NextResponse.json({
      success: importedCount > 0,
      importedCount,
      errorsCount: errors.length,
      errors,
      message: `Successfully imported ${importedCount} assets into PostgreSQL.`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Batch import failed", details: error.message },
      { status: 500 }
    );
  }
}

