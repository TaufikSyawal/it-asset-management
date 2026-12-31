import type { UserSession } from "@/types";

/** Returns null for all-company access and an array (possibly empty) otherwise. */
export function getAllowedCompanyIds(session: UserSession): string[] | null {
  if (session.allCompanies) return null;
  if (Array.isArray(session.allowedCompanies) && session.allowedCompanies.length > 0) {
    return session.allowedCompanies;
  }
  if (session.companyId) return [session.companyId];
  return [];
}

export function canAccessCompany(companyId: string, allowedCompanyIds: string[] | null): boolean {
  return allowedCompanyIds === null || allowedCompanyIds.includes(companyId);
}
