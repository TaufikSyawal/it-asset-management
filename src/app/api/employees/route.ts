import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { UserSession } from "@/types";

const EMPLOYEE_SELECT = {
  id: true,
  employeeId: true,
  name: true,
  email: true,
  department: true,
  companyId: true,
  status: true,
  company: { select: { id: true, code: true, name: true } },
  assignedAssets: {
    where: { isArchived: false },
    select: {
      id: true,
      assetTag: true,
      assetName: true,
      category: true,
      status: true,
      companyId: true,
    },
    orderBy: { assetName: "asc" as const },
  },
  _count: {
    select: {
      assignedAssets: { where: { isArchived: false } },
    },
  },
};

function getAllowedCompanyIds(session: UserSession): string[] | null {
  if (session.allCompanies) {
    return null;
  }
  if (Array.isArray(session.allowedCompanies) && session.allowedCompanies.length > 0) {
    return session.allowedCompanies;
  }
  if (session.companyId) {
    return [session.companyId];
  }
  return [];
}

async function requireAuthenticatedSession() {
  const session = await getSession();
  if (!session || !session.role || !ROLE_PERMISSIONS[session.role]) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }), session: null };
  }
  return { error: null, session };
}

export async function GET(request: Request) {
  try {
    const { error: authError, session } = await requireAuthenticatedSession();
    if (authError || !session) return authError!;

    const permissions = ROLE_PERMISSIONS[session.role];
    if (!permissions.canViewAllEmployees) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to view employees." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");
    const query = searchParams.get("query")?.trim();

    const allowedCompanyIds = getAllowedCompanyIds(session);
    const where: any = {};

    if (allowedCompanyIds !== null) {
      if (companyId && companyId !== "ALL") {
        if (!allowedCompanyIds.includes(companyId)) {
          return NextResponse.json(
            { error: "Forbidden: You do not have access to this company." },
            { status: 403 }
          );
        }
        where.companyId = companyId;
      } else {
        where.companyId = { in: allowedCompanyIds };
      }
    } else if (companyId && companyId !== "ALL") {
      where.companyId = companyId;
    }

    if (query) {
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { employeeId: { contains: query, mode: "insensitive" } },
        { department: { contains: query, mode: "insensitive" } },
      ];
    }

    const employees = await prisma.employee.findMany({
      where,
      select: EMPLOYEE_SELECT,
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ employees });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: "Database error retrieving employees",
        details: error.message,
      },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { error: authError, session } = await requireAuthenticatedSession();
    if (authError || !session) return authError!;

    const permissions = ROLE_PERMISSIONS[session.role];
    if (!permissions.canCreateAssets) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to create employees." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const employeeId = typeof body?.employeeId === "string" ? body.employeeId.trim() : "";
    const companyId = typeof body?.companyId === "string" ? body.companyId.trim() : "";
    const department = typeof body?.department === "string" ? body.department.trim() || null : null;
    const email = typeof body?.email === "string" ? body.email.trim() || null : null;

    if (!name || !employeeId || !companyId) {
      return NextResponse.json(
        { error: "Name, Employee ID, and Company are required." },
        { status: 400 }
      );
    }

    const allowedCompanyIds = getAllowedCompanyIds(session);
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(companyId)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have access to this company." },
        { status: 403 }
      );
    }

    const employee = await prisma.employee.create({
      data: {
        name,
        employeeId,
        companyId,
        department,
        email,
        status: "ACTIVE",
      },
      select: EMPLOYEE_SELECT,
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return NextResponse.json(
        { error: "Employee ID or email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create employee", details: error.message },
      { status: 500 }
    );
  }
}

async function handleUpdate(request: Request) {
  try {
    const { error: authError, session } = await requireAuthenticatedSession();
    if (authError || !session) return authError!;

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only a Super Admin can change employee data." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "Employee id is required." }, { status: 400 });
    }

    const data: Record<string, string | null> = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return NextResponse.json({ error: "Name cannot be empty." }, { status: 400 });
      }
      data.name = body.name.trim();
    }

    if (body.employeeId !== undefined) {
      if (typeof body.employeeId !== "string" || !body.employeeId.trim()) {
        return NextResponse.json({ error: "Employee ID cannot be empty." }, { status: 400 });
      }
      data.employeeId = body.employeeId.trim();
    }

    if (body.companyId !== undefined) {
      if (typeof body.companyId !== "string" || !body.companyId.trim()) {
        return NextResponse.json({ error: "Company cannot be empty." }, { status: 400 });
      }
      const allowedCompanyIds = getAllowedCompanyIds(session);
      if (allowedCompanyIds !== null && !allowedCompanyIds.includes(body.companyId.trim())) {
        return NextResponse.json(
          { error: "Forbidden: You do not have access to this company." },
          { status: 403 }
        );
      }
      data.companyId = body.companyId.trim();
    }

    if (body.email !== undefined) {
      if (body.email !== null && typeof body.email !== "string") {
        return NextResponse.json({ error: "Email must be a string." }, { status: 400 });
      }
      data.email = body.email ? body.email.trim() || null : null;
    }

    if (body.department !== undefined) {
      if (body.department !== null && typeof body.department !== "string") {
        return NextResponse.json({ error: "Department must be a string." }, { status: 400 });
      }
      data.department = body.department ? body.department.trim() || null : null;
    }

    if (body.status !== undefined) {
      if (body.status !== "ACTIVE" && body.status !== "INACTIVE") {
        return NextResponse.json(
          { error: "Status must be ACTIVE or INACTIVE." },
          { status: 400 }
        );
      }
      data.status = body.status;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "No valid fields provided for update." },
        { status: 400 }
      );
    }

    const existing = await prisma.employee.findUnique({
      where: { id },
      select: { id: true, companyId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Employee not found." }, { status: 404 });
    }

    const allowedCompanyIds = getAllowedCompanyIds(session);
    if (allowedCompanyIds !== null && !allowedCompanyIds.includes(existing.companyId)) {
      return NextResponse.json(
        { error: "Forbidden: You do not have access to this employee." },
        { status: 403 }
      );
    }

    const employee = await prisma.employee.update({
      where: { id },
      data,
      select: EMPLOYEE_SELECT,
    });

    return NextResponse.json({ employee });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return NextResponse.json(
        { error: "Employee ID or email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update employee", details: error.message },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  return handleUpdate(request);
}

export async function PATCH(request: Request) {
  return handleUpdate(request);
}
