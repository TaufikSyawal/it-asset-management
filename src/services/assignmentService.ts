import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { AssignmentAction, PhysicalCondition, AssetAssignmentDTO } from "@/types";

export interface PerformAssignmentParams {
  assetId: string;
  actionType: AssignmentAction;
  employeeId?: string | null;
  condition?: PhysicalCondition;
  handoverDocRef?: string | null;
  notes?: string | null;
}

export async function performAssignment(
  params: PerformAssignmentParams
): Promise<{ success: boolean; data?: any; error: string | null }> {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.rpc("perform_asset_assignment", {
        p_asset_id: params.assetId,
        p_action_type: params.actionType,
        p_employee_id: params.employeeId || null,
        p_condition: params.condition || "GOOD",
        p_handover_doc_ref: params.handoverDocRef || null,
        p_notes: params.notes || null,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, data, error: null };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to execute assignment RPC" };
    }
  }

  // Fallback to local API
  try {
    const res = await fetch(`/api/assets/${params.assetId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actionType: params.actionType,
        employeeId: params.employeeId,
        conditionAtAction: params.condition,
        handoverDocRef: params.handoverDocRef,
        notes: params.notes,
      }),
    });

    const json = await res.json();
    if (res.ok) {
      return { success: true, data: json, error: null };
    }
    return { success: false, error: json.error || "Failed to execute assignment" };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function getAssignments(
  assetId?: string,
  limit = 50,
  companyId?: string
): Promise<AssetAssignmentDTO[]> {
  if (isSupabaseConfigured()) {
    let query = supabase
      .from("asset_assignments")
      .select(`
        *,
        employee:employees (id, employee_id, name, department),
        asset:assets (
          id,
          asset_tag,
          asset_name,
          company_id,
          company:companies (id, code, name)
        )
      `)
      .order("assigned_at", { ascending: false })
      .limit(limit);

    if (assetId) {
      query = query.eq("asset_id", assetId);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message || "Failed to load assignments");

    return (data || []).map((a: any) => ({
      id: a.id,
      assetId: a.asset_id,
      employeeId: a.employee_id,
      employee: a.employee,
      asset: a.asset
        ? {
            id: a.asset.id,
            assetTag: a.asset.asset_tag,
            assetName: a.asset.asset_name,
            companyId: a.asset.company_id,
            company: a.asset.company,
          }
        : undefined,
      actionType: a.action_type,
      conditionAtAction: a.condition_at_action,
      assignedAt: a.assigned_at,
      returnedAt: a.returned_at,
      performedBy: a.performed_by,
      handoverDocRef: a.handover_doc_ref,
      notes: a.notes,
    }));
  }

  // PostgreSQL API fallback
  const params = new URLSearchParams();
  if (assetId) params.set("assetId", assetId);
  if (companyId && companyId !== "ALL") params.set("companyId", companyId);
  params.set("limit", String(limit));

  const res = await fetch(`/api/assignments?${params.toString()}`);
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw new Error(json?.error || `Failed to load assignments (HTTP ${res.status})`);
  }

  return json?.assignments || [];
}

