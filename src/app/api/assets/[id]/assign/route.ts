import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS, sanitizeAssetForRole } from "@/lib/permissions";
import { AssignmentAction, PhysicalCondition, UserSession } from "@/types";

const VALID_ACTIONS: AssignmentAction[] = ["ASSIGN", "RETURN", "TRANSFER", "REPLACEMENT"];
const VALID_CONDITIONS: PhysicalCondition[] = ["EXCELLENT", "GOOD", "FAIR", "POOR", "DAMAGED"];

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function getAllowedCompanyIds(session: UserSession): string[] | null {
  if (session.allCompanies) return null;
  if (Array.isArray(session.allowedCompanies) && session.allowedCompanies.length > 0) {
    return session.allowedCompanies;
  }
  if (session.companyId) return [session.companyId];
  return [];
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    if (!session || !session.role || !ROLE_PERMISSIONS[session.role]) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const permissions = ROLE_PERMISSIONS[session.role];
    if (!permissions.canAssignAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to assign or transfer assets." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const actionType = body?.actionType as AssignmentAction;
    const employeeId = typeof body?.employeeId === "string" ? body.employeeId.trim() : undefined;
    const conditionAtAction = (body?.conditionAtAction ?? "GOOD") as PhysicalCondition;
    const handoverDocRef = typeof body?.handoverDocRef === "string" ? body.handoverDocRef.trim() || undefined : undefined;
    const notes = typeof body?.notes === "string" ? body.notes.trim() || undefined : undefined;

    if (!VALID_ACTIONS.includes(actionType)) {
      return NextResponse.json(
        { error: "Invalid actionType. Must be ASSIGN, RETURN, TRANSFER, or REPLACEMENT." },
        { status: 400 }
      );
    }

    if (!VALID_CONDITIONS.includes(conditionAtAction)) {
      return NextResponse.json(
        { error: "Invalid conditionAtAction. Must be EXCELLENT, GOOD, FAIR, POOR, or DAMAGED." },
        { status: 400 }
      );
    }

    if ((actionType === "ASSIGN" || actionType === "TRANSFER") && !employeeId) {
      return NextResponse.json(
        { error: "Employee must be selected for assignment or transfer." },
        { status: 400 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id: params.id },
      include: {
        assignedEmployee: true,
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    if (asset.isArchived || asset.status === "DISPOSED") {
      return NextResponse.json(
        { error: "Cannot assign, transfer, or return an archived or disposed asset." },
        { status: 400 }
      );
    }

    const allowedCompanyIds = getAllowedCompanyIds(session);
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(asset.companyId)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have access to this asset's company." },
        { status: 403 }
      );
    }

    let targetEmployee: { id: string; name: string; employeeId: string; status: string; companyId: string } | null = null;
    if (actionType === "ASSIGN" || actionType === "TRANSFER") {
      targetEmployee = await prisma.employee.findUnique({
        where: { id: employeeId! },
      });
      if (!targetEmployee) {
        return NextResponse.json({ error: "Target employee not found." }, { status: 404 });
      }
      if (targetEmployee.status !== "ACTIVE") {
        return NextResponse.json(
          { error: "Cannot assign or transfer an asset to an inactive employee." },
          { status: 400 }
        );
      }
      if (allowedCompanyIds !== null && !allowedCompanyIds.includes(targetEmployee.companyId)) {
        return NextResponse.json(
          { error: "Forbidden: You do not have access to the target employee's company." },
          { status: 403 }
        );
      }
    }

    const now = new Date();
    let createdAssignmentRecordId: string | null = null;

    const updatedAsset = await prisma.$transaction(async (tx) => {
      // Find active assignment if returning to capture its record ID
      const activeAssignment = await tx.assetAssignment.findFirst({
        where: { assetId: params.id, returnedAt: null },
        orderBy: { assignedAt: "desc" },
      });

      if (actionType === "RETURN" && !asset.assignedEmployeeId && !activeAssignment) {
        throw new ApiError("Asset is not currently assigned to any employee.", 400);
      }

      if (activeAssignment) {
        createdAssignmentRecordId = activeAssignment.id;
      }

      // 1. Close any existing active assignment record without overwriting history
      await tx.assetAssignment.updateMany({
        where: {
          assetId: params.id,
          returnedAt: null,
        },
        data: {
          returnedAt: now,
        },
      });

      let newStatus = asset.status;
      let newEmployeeId: string | null = null;
      let historyNotes = "";

      if (actionType === "RETURN") {
        newStatus = "AVAILABLE";
        newEmployeeId = null;
        historyNotes = `Asset returned by ${asset.assignedEmployee?.name || "employee"}. Condition: ${conditionAtAction}. Handover Ref: ${handoverDocRef || "N/A"}.`;
      } else if (actionType === "ASSIGN" || actionType === "TRANSFER") {
        newStatus = "IN_USE";
        newEmployeeId = targetEmployee!.id;
        historyNotes = `${actionType === "TRANSFER" ? "Transferred" : "Assigned"} to ${targetEmployee!.name} (${targetEmployee!.employeeId}). Condition: ${conditionAtAction}. Handover Ref: ${handoverDocRef || "N/A"}.`;

        // Create new immutable assignment record
        const newAssign = await tx.assetAssignment.create({
          data: {
            assetId: params.id,
            employeeId: targetEmployee!.id,
            actionType,
            conditionAtAction,
            assignedAt: now,
            handoverDocRef: handoverDocRef || null,
            performedBy: session.name,
            notes: notes || null,
          },
        });
        createdAssignmentRecordId = newAssign.id;
      } else if (actionType === "REPLACEMENT") {
        newStatus = "MAINTENANCE";
        newEmployeeId = null;
        historyNotes = `Asset marked for replacement / maintenance. Condition: ${conditionAtAction}.`;

        const newRep = await tx.assetAssignment.create({
          data: {
            assetId: params.id,
            employeeId: null,
            actionType: "REPLACEMENT",
            conditionAtAction,
            assignedAt: now,
            returnedAt: now,
            handoverDocRef: handoverDocRef || null,
            performedBy: session.name,
            notes: notes || null,
          },
        });
        createdAssignmentRecordId = newRep.id;
      }

      // 2. Update current asset state
      const updated = await tx.asset.update({
        where: { id: params.id },
        data: {
          status: newStatus,
          assignedEmployeeId: newEmployeeId,
          physicalCondition: conditionAtAction,
        },
        include: {
          company: true,
          assignedEmployee: true,
          assignments: {
            orderBy: { assignedAt: "desc" },
            include: { employee: true },
          },
          photos: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      // 3. Record in AssetHistory audit log
      await tx.assetHistory.create({
        data: {
          assetId: params.id,
          action: actionType,
          performedBy: session.name,
          notes: `${historyNotes} Performed by ${session.name}. ${notes ? `User notes: ${notes}` : ""}`,
        },
      });

      return updated;
    });

    return NextResponse.json({
      asset: sanitizeAssetForRole(updatedAsset, session.role),
      assignmentId: createdAssignmentRecordId,
      message: `Asset assignment operation '${actionType}' completed successfully.`,
    });
  } catch (error: any) {
    if (typeof error?.status === "number") {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: error.message || "Failed to update asset assignment" },
      { status: 500 }
    );
  }
}
