import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { AssignedAssetSummary, EmployeeDTO } from "@/types";

export async function getEmployees(companyId?: string): Promise<EmployeeDTO[]> {
  if (isSupabaseConfigured()) {
    let query = supabase
      .from("employees")
      .select(`
        id,
        employee_id,
        name,
        email,
        department,
        company_id,
        status,
        company:companies (
          id,
          code,
          name
        )
      `)
      .order("name", { ascending: true });

    if (companyId && companyId !== "ALL") {
      query = query.eq("company_id", companyId);
    }

    let assetsQuery = supabase
      .from("assets")
      .select("id, asset_tag, asset_name, category, status, company_id, assigned_employee_id")
      .eq("is_archived", false)
      .not("assigned_employee_id", "is", null)
      .order("asset_name", { ascending: true });

    if (companyId && companyId !== "ALL") {
      assetsQuery = assetsQuery.eq("company_id", companyId);
    }

    const [{ data, error }, { data: assetRows, error: assetsError }] = await Promise.all([
      query,
      assetsQuery,
    ]);

    if (error) {
      console.error("Error fetching employees from Supabase:", error);
      throw new Error(error.message || "Failed to load employees");
    }
    if (assetsError) {
      console.error("Error fetching employee custody summary from Supabase:", assetsError);
      throw new Error(assetsError.message || "Failed to load employee custody summary");
    }

    const assetsByEmployee = new Map<string, AssignedAssetSummary[]>();
    for (const a of assetRows || []) {
      const empId = a.assigned_employee_id;
      if (!empId) continue;
      const list = assetsByEmployee.get(empId) || [];
      list.push({
        id: a.id,
        assetTag: a.asset_tag,
        assetName: a.asset_name,
        category: a.category,
        status: a.status,
        companyId: a.company_id,
      });
      assetsByEmployee.set(empId, list);
    }

    return (data || []).map((e: any) => {
      const company = Array.isArray(e.company) ? e.company[0] : e.company;
      return {
        id: e.id,
        employeeId: e.employee_id,
        name: e.name,
        email: e.email,
        department: e.department,
        companyId: e.company_id,
        status: e.status || "ACTIVE",
        company: company
          ? { id: company.id || e.company_id, code: company.code, name: company.name }
          : undefined,
        assignedAssets: assetsByEmployee.get(e.id) || [],
      };
    });
  }

  // PostgreSQL API fallback
  const params = new URLSearchParams();
  if (companyId && companyId !== "ALL") params.set("companyId", companyId);
  const queryString = params.toString();
  const res = await fetch(queryString ? `/api/employees?${queryString}` : "/api/employees");

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw new Error(json?.error || `Failed to load employees (HTTP ${res.status})`);
  }

  return json?.employees || [];
}

export async function createEmployee(payload: {
  employeeId: string;
  name: string;
  email?: string;
  department?: string;
  companyId: string;
}): Promise<{ employee: EmployeeDTO | null; error: string | null }> {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("employees")
        .insert({
          id: `emp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          employee_id: payload.employeeId.trim(),
          name: payload.name.trim(),
          email: payload.email?.trim() || null,
          department: payload.department?.trim() || null,
          company_id: payload.companyId,
          status: "ACTIVE",
        })
        .select(`
          id,
          employee_id,
          name,
          email,
          department,
          company_id,
          status,
          company:companies (
            id,
            code,
            name
          )
        `)
        .single();

      if (error) {
        return { employee: null, error: error.message };
      }

      const comp = Array.isArray(data.company) ? data.company[0] : data.company;
      return {
        employee: {
          id: data.id,
          employeeId: data.employee_id,
          name: data.name,
          email: data.email,
          department: data.department,
          companyId: data.company_id,
          status: data.status,
          company: comp ? { id: comp.id || data.company_id, code: comp.code, name: comp.name } : undefined,
          assignedAssets: [],
        },
        error: null,
      };
    } catch (err: any) {
      return { employee: null, error: err.message || "Failed to create employee" };
    }
  }

  // Fallback
  try {
    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok) {
      return { employee: json.employee, error: null };
    }
    return { employee: null, error: json.error || "Failed to create employee" };
  } catch (err: any) {
    return { employee: null, error: err.message };
  }
}

/**
 * Update an employee's details or status. Allowed for SUPER_ADMIN only.
 * Employees are never deleted, so that asset history keeps pointing to them.
 */
export async function updateEmployee(
  id: string,
  changes: {
    employeeId?: string;
    name?: string;
    email?: string;
    department?: string;
    companyId?: string;
    status?: "ACTIVE" | "INACTIVE";
  }
): Promise<{ error: string | null }> {
  if (isSupabaseConfigured()) {
    const row: Record<string, string | null> = {};
    if (changes.employeeId !== undefined) row.employee_id = changes.employeeId.trim();
    if (changes.name !== undefined) row.name = changes.name.trim();
    if (changes.email !== undefined) row.email = changes.email.trim() || null;
    if (changes.department !== undefined) row.department = changes.department.trim() || null;
    if (changes.companyId !== undefined) row.company_id = changes.companyId;
    if (changes.status !== undefined) row.status = changes.status;

    // An update blocked by row level security returns no error, only no rows
    const { data, error } = await supabase.from("employees").update(row).eq("id", id).select("id");
    if (error) return { error: error.message };
    if (!data || data.length === 0) {
      return { error: "Only a Super Admin can change employee data." };
    }
    return { error: null };
  }

  // PostgreSQL API fallback
  try {
    const res = await fetch("/api/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...changes }),
    });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!res.ok) {
      return { error: json?.error || `Failed to update employee (HTTP ${res.status})` };
    }
    return { error: null };
  } catch (err: any) {
    return { error: err?.message || "Failed to update employee" };
  }
}
