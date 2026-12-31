export type UserRole = 'SUPER_ADMIN' | 'MANAGEMENT' | 'IT_ADMIN' | 'FINANCE' | 'AUDITOR' | 'EMPLOYEE';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type AssetStatus = 'AVAILABLE' | 'IN_USE' | 'MAINTENANCE' | 'DISPOSED' | 'ARCHIVED' | 'MISSING';

export type PhysicalCondition = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | 'DAMAGED';

export type AssetCategory = 
  | 'LAPTOP' 
  | 'DESKTOP' 
  | 'SERVER' 
  | 'MONITOR' 
  | 'PRINTER' 
  | 'NETWORK_EQUIPMENT' 
  | 'ACCESSORY' 
  | 'OTHER';

export type AssignmentAction = 'ASSIGN' | 'RETURN' | 'TRANSFER' | 'REPLACEMENT';

export type DepreciationMethod = 'STRAIGHT_LINE' | 'REDUCING_BALANCE' | 'NONE';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  allCompanies?: boolean;
  allowedCompanies?: string[];
  companyId?: string | null;
  employeeId?: string | null;
  isActive?: boolean;
  approvalStatus?: ApprovalStatus;
}

export interface UserProfileDTO {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  allCompanies: boolean;
  allowedCompanies: string[];
  employeeId?: string | null;
  isActive: boolean;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: string;
    employeeId: string;
    name: string;
    department?: string | null;
  } | null;
}

export interface UserRoleHistoryDTO {
  id: string;
  userId: string;
  changedBy?: string | null;
  changedByName?: string | null;
  oldRole?: UserRole | null;
  newRole: UserRole;
  oldAllCompanies?: boolean | null;
  newAllCompanies: boolean;
  oldAllowedCompanies?: string[] | null;
  newAllowedCompanies: string[];
  oldIsActive?: boolean | null;
  newIsActive: boolean;
  oldApprovalStatus?: ApprovalStatus | null;
  newApprovalStatus?: ApprovalStatus;
  notes?: string | null;
  createdAt: string;
}

export interface CompanyDTO {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  is_active?: boolean;
  _count?: {
    assets: number | null;
    employees: number | null;
  };
}

export interface AssignedAssetSummary {
  id: string;
  assetTag: string;
  assetName: string;
  category?: string;
  status?: string;
  companyId?: string;
}

export interface EmployeeDTO {
  id: string;
  employeeId: string;
  name: string;
  email?: string | null;
  department?: string | null;
  companyId: string;
  status: string;
  company?: {
    id?: string;
    code: string;
    name: string;
  };
  assignedAssets?: AssignedAssetSummary[];
}

export type PhotoCategory =
  | 'MAIN_PHOTO'
  | 'FRONT_VIEW'
  | 'BACK_BOTTOM_VIEW'
  | 'SERIAL_NUMBER'
  | 'DAMAGE_CONDITION'
  | 'HANDOVER'
  | 'RETURN'
  | 'OTHER';

export interface AssetPhotoDTO {
  id: string;
  assetId: string;
  category: PhotoCategory;
  fileKey: string;
  thumbnailKey?: string | null;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  width?: number | null;
  height?: number | null;
  description?: string | null;
  isPrimary: boolean;
  assignmentId?: string | null;
  uploadedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  url: string;
  thumbnailUrl: string;
}

export interface AssetAssignmentDTO {
  id: string;
  assetId: string;
  employeeId?: string | null;
  employee?: EmployeeDTO | null;
  asset?: any;
  actionType: AssignmentAction;
  conditionAtAction: PhysicalCondition;
  assignedAt: string;
  returnedAt?: string | null;
  performedBy?: string | null;
  handoverDocRef?: string | null;
  notes?: string | null;
  photos?: AssetPhotoDTO[];
}

export interface AssetHistoryDTO {
  id: string;
  assetId: string;
  action: string;
  changes?: any;
  notes?: string | null;
  performedBy?: string | null;
  createdAt: string;
}

export interface AssetDTO {
  id: string;
  assetTag: string;
  isDuplicateTag: boolean;
  assetName: string;
  companyId: string;
  company: CompanyDTO;
  category: AssetCategory;
  model: string;
  cpu: string;
  ram: string;
  serialNumber?: string | null;
  macAddress?: string | null;
  status: AssetStatus;
  physicalCondition: PhysicalCondition;
  assignedEmployeeId?: string | null;
  assignedEmployee?: EmployeeDTO | null;
  location: string;
  purchaseDate?: string | null;
  
  // Financial fields (Masked if user lacks financial permission)
  purchaseCost?: number | null;
  usefulLifeMonths?: number | null;
  depreciationMethod?: DepreciationMethod;
  accumulatedDepreciation?: number | null;
  netBookValue?: number | null;
  depreciationStartDate?: string | null;
  
  // Non-sensitive machine identifiers
  laptopCode?: string | null;
  laptopAccount?: string | null;
  username?: string | null;
  notes?: string | null;
  
  qrCodeToken?: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  
  assignments?: AssetAssignmentDTO[];
  historyLogs?: AssetHistoryDTO[];
  photos?: AssetPhotoDTO[];
  primaryPhoto?: AssetPhotoDTO | null;
}

export interface AssetFilters {
  search?: string;
  companyId?: string;
  status?: string;
  category?: string;
  condition?: string;
  isDuplicateTag?: boolean;
  needsAttention?: boolean;
  page?: number;
  limit?: number;
}

export type OpnameStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type VerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'MISMATCH_LOCATION'
  | 'MISMATCH_USER'
  | 'MISSING'
  | 'UNREGISTERED';

export interface QRCodePayload {
  v: number;
  id: string;
  tag: string;
  co: string;
  sn?: string | null;
  tok: string;
}

export interface StockOpnameItemDTO {
  id: string;
  sessionId: string;
  assetId: string;
  asset: AssetDTO;
  expectedLocation?: string | null;
  expectedEmployeeId?: string | null;
  expectedEmployee?: EmployeeDTO | null;
  expectedCondition?: PhysicalCondition | null;
  scannedAt?: string | null;
  scannedBy?: string | null;
  verificationStatus: VerificationStatus;
  actualLocation?: string | null;
  actualCondition?: PhysicalCondition | null;
  actualEmployeeId?: string | null;
  actualEmployee?: EmployeeDTO | null;
  isUnexpected: boolean;
  scanCount: number;
  discrepancyNotes?: string | null;
  reconciled: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockOpnameSessionStats {
  totalExpected: number;
  scannedCount: number;
  verifiedCount: number;
  locationMismatchCount: number;
  userMismatchCount: number;
  missingCount: number;
  unexpectedCount: number;
  duplicateScansCount: number;
  progressPercentage: number;
}

export interface StockOpnameSessionDTO {
  id: string;
  sessionNumber: string;
  title: string;
  companyId?: string | null;
  company?: CompanyDTO | null;
  locationScope?: string | null;
  categoryScope?: string | null;
  status: OpnameStatus;
  startDate: string;
  endDate?: string | null;
  conductedBy?: string | null;
  reconciledAt?: string | null;
  reconciledBy?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  items?: StockOpnameItemDTO[];
  stats?: StockOpnameSessionStats;
}

export interface DashboardStats {
  total: number;
  totalAssets: number;
  inUse: number;
  available: number;
  maintenance: number;
  missing: number;
  disposed: number;
  duplicateTags: number;
  missingSerials: number;
  requiringAttention: number;
  totalAttentionIssues: number;
  utilizationRate: number;
  byCompany: Array<{
    code: string;
    name: string;
    count: number;
    percentage: number;
    color?: string;
  }>;
  byCategory: Array<{
    category: string;
    count: number;
    percentage: number;
  }>;
  byStatus: Array<{
    status: string;
    count: number;
  }>;
  byCondition: Record<string, number>;
  recentAssignments: any[];
  totalPurchaseCost: number | null;
  totalNetBookValue: number | null;
  financials?: {
    totalPurchaseCost: number;
    totalNetBookValue: number;
  } | null;
}

