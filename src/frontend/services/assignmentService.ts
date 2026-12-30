import { supabase, isSupabaseConfigured } from "@/frontend/lib/supabase";
import { AssignmentAction, PhysicalCondition, AssetAssignmentDTO } from "@/shared/types";
import { getAssetById } from "./assetService";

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

export async function getAssignments(assetId?: string, limit = 50): Promise<AssetAssignmentDTO[]> {
  if (isSupabaseConfigured()) {
    try {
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
      if (error) throw error;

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
    } catch (err) {
      console.error("Error querying assignments from Supabase:", err);
    }
  }

  return [];
}

/**
 * Fetch real custody assignment history for an employee (by employeeId or assigned assetIds)
 * across both Supabase and PostgreSQL API fallback modes.
 */
export async function getEmployeeAssignments(params: {
  employeeId?: string | null;
  assetIds?: string[];
  limit?: number;
}): Promise<AssetAssignmentDTO[]> {
  const { employeeId, assetIds = [], limit = 100 } = params;
  if (!employeeId && assetIds.length === 0) return [];

  if (isSupabaseConfigured()) {
    try {
      let query = supabase
        .from("asset_assignments")
        .select(`
          *,
          employee:employees (id, employee_id, name, email, department),
          asset:assets (
            id,
            asset_tag,
            asset_name,
            model,
            serial_number,
            company_id,
            company:companies (id, code, name)
          )
        `)
        .order("assigned_at", { ascending: false })
        .limit(limit);

      if (employeeId) {
        query = query.eq("employee_id", employeeId);
      } else {
        query = query.in("asset_id", assetIds);
      }

      const { data, error } = await query;
      if (error) throw error;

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
              model: a.asset.model,
              serialNumber: a.asset.serial_number,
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
    } catch (err) {
      console.error("Error querying employee assignments from Supabase:", err);
    }
  }

  // Fallback to local PostgreSQL API via asset details
  if (assetIds.length === 0) return [];
  try {
    const details = await Promise.all(assetIds.slice(0, 20).map((id) => getAssetById(id)));
    const seen = new Set<string>();
    const combined: AssetAssignmentDTO[] = [];

    for (const asset of details) {
      if (!asset || !Array.isArray(asset.assignments)) continue;
      for (const item of asset.assignments) {
        if (seen.has(item.id)) continue;
        if (employeeId && item.employeeId !== employeeId) continue;
        seen.add(item.id);
        combined.push({
          ...item,
          asset: item.asset || {
            id: asset.id,
            assetTag: asset.assetTag,
            assetName: asset.assetName,
            model: asset.model,
            serialNumber: asset.serialNumber,
            companyId: asset.companyId,
            company: asset.company,
          },
        });
      }
    }

    combined.sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime());
    return combined.slice(0, limit);
  } catch (err) {
    console.warn("Fallback employee assignments lookup failed:", err);
    return [];
  }
}

