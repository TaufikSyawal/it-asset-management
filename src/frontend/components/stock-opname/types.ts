import { AssetDTO, StockOpnameItemDTO, PhysicalCondition } from "@/shared/types";

export interface PendingAuditState {
  asset: AssetDTO;
  sessionItem?: StockOpnameItemDTO | null;
  isUnexpected: boolean;
  expectedLocation: string;
  expectedCondition: PhysicalCondition;
  expectedEmployeeId: string | null;
  expectedEmployeeName: string;
  actualLocation: string;
  actualCondition: PhysicalCondition;
  actualEmployeeId: string | null;
  actualNotes: string;
  rawScannedText: string;
  hasLocationMismatch: boolean;
  hasConditionMismatch: boolean;
  hasUserMismatch: boolean;
}

export interface ConfirmedAuditState {
  assetTag: string;
  assetName: string;
  status: string;
  location: string;
  condition: string;
  isUnexpected: boolean;
  timestamp: string;
  message: string;
}

export type StockOpnameItemTab =
  | "ALL"
  | "VERIFIED"
  | "LOCATION_MISMATCH"
  | "USER_MISMATCH"
  | "MISSING"
  | "UNEXPECTED";
