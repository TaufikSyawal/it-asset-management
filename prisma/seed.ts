import {
  PrismaClient,
  AssetCategory,
  AssetStatus,
  PhysicalCondition,
  DepreciationMethod,
  AssignmentAction,
  OpnameStatus,
  VerificationStatus,
  UserRole,
} from "@prisma/client";
import crypto from "crypto";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PRODUCTION_SEED !== "true"
  ) {
    throw new Error(
      "Refusing to run prisma/seed.ts in production without ALLOW_PRODUCTION_SEED=true."
    );
  }
  console.log("Seeding IT Asset Management System database (idempotent)...");

  // ---------------------------------------------------------------------------
  // 1. Master Operating Entities (4 core companies: GMD, GMC, TEL, RCI)
  // ---------------------------------------------------------------------------
  const companySpecs = [
    { code: "GMD", name: "GMD", description: "GMD Operations & Corporate" },
    { code: "GMC", name: "GMC", description: "GMC Technical & Logistics" },
    { code: "TEL", name: "TEL", description: "TEL Infrastructure & Telecom" },
    { code: "RCI", name: "RCI", description: "RCI Resource & Commercial Infrastructure" },
  ] as const;

  const companyByCode: Record<string, { id: string; code: string }> = {};
  for (const spec of companySpecs) {
    const company = await prisma.company.upsert({
      where: { code: spec.code },
      update: { name: spec.name, description: spec.description },
      create: { code: spec.code, name: spec.name, description: spec.description },
    });
    companyByCode[spec.code] = company;
  }

  // ---------------------------------------------------------------------------
  // 2. Employees (16 employees — 4 per entity, ACTIVE / INACTIVE / RESIGNED)
  // ---------------------------------------------------------------------------
  const employeeSpecs = [
    // GMD (4)
    { employeeId: "EMP-00101", name: "Bambang Sudirman", email: "bambang.s@gmd.internal", department: "IT Infrastructure", companyCode: "GMD", status: "ACTIVE" },
    { employeeId: "EMP-00104", name: "Sarah Wijaya", email: "sarah.wijaya@gmd.internal", department: "Software Engineering", companyCode: "GMD", status: "ACTIVE" },
    { employeeId: "EMP-00105", name: "Dimas Anggara", email: "dimas.a@gmd.internal", department: "Product Design", companyCode: "GMD", status: "ACTIVE" },
    { employeeId: "EMP-00106", name: "Taufik Hidayat", email: "taufik.h@gmd.internal", department: "Corporate Audit", companyCode: "GMD", status: "RESIGNED" },
    // GMC (4)
    { employeeId: "EMP-00102", name: "Siti Rahmawati", email: "siti.r@gmc.internal", department: "Finance & Accounts", companyCode: "GMC", status: "ACTIVE" },
    { employeeId: "EMP-00107", name: "Agus Setiawan", email: "agus.s@gmc.internal", department: "Logistics & Fleet", companyCode: "GMC", status: "ACTIVE" },
    { employeeId: "EMP-00108", name: "Nadia Putri", email: "nadia.p@gmc.internal", department: "Procurement", companyCode: "GMC", status: "ACTIVE" },
    { employeeId: "EMP-00109", name: "Rendra Mahendra", email: "rendra.m@gmc.internal", department: "Warehouse Ops", companyCode: "GMC", status: "INACTIVE" },
    // TEL (4)
    { employeeId: "EMP-00103", name: "Rizky Ramadhan", email: "rizky.r@tel.internal", department: "Network Engineering", companyCode: "TEL", status: "ACTIVE" },
    { employeeId: "EMP-00110", name: "Fajar Nugroho", email: "fajar.n@tel.internal", department: "NOC Operations", companyCode: "TEL", status: "ACTIVE" },
    { employeeId: "EMP-00111", name: "Lestari Wulandari", email: "lestari.w@tel.internal", department: "Field Support", companyCode: "TEL", status: "ACTIVE" },
    { employeeId: "EMP-00112", name: "Hendra Wijaya", email: "hendra.w@tel.internal", department: "Telecom Maintenance", companyCode: "TEL", status: "INACTIVE" },
    // RCI (4)
    { employeeId: "EMP-00113", name: "Maya Indah", email: "maya.i@rci.internal", department: "Commercial Operations", companyCode: "RCI", status: "ACTIVE" },
    { employeeId: "EMP-00114", name: "Andi Pratama", email: "andi.p@rci.internal", department: "Facilities & Site Ops", companyCode: "RCI", status: "ACTIVE" },
    { employeeId: "EMP-00115", name: "Kartika Sari", email: "kartika.s@rci.internal", department: "Finance & Tax", companyCode: "RCI", status: "ACTIVE" },
    { employeeId: "EMP-00116", name: "Yoga Permana", email: "yoga.p@rci.internal", department: "IT Support", companyCode: "RCI", status: "ACTIVE" },
  ] as const;

  const employeeByCode: Record<string, { id: string; employeeId: string; name: string }> = {};
  for (const spec of employeeSpecs) {
    const emp = await prisma.employee.upsert({
      where: { employeeId: spec.employeeId },
      update: {
        name: spec.name,
        email: spec.email,
        department: spec.department,
        companyId: companyByCode[spec.companyCode].id,
        status: spec.status,
      },
      create: {
        employeeId: spec.employeeId,
        name: spec.name,
        email: spec.email,
        department: spec.department,
        companyId: companyByCode[spec.companyCode].id,
        status: spec.status,
      },
    });
    employeeByCode[spec.employeeId] = emp;
  }

  // ---------------------------------------------------------------------------
  // 3. Local Dev Role Accounts (all 5 Prisma UserRole enum values)
  // ---------------------------------------------------------------------------
  const salt = await bcrypt.genSalt(10);
  const seedPassword =
    process.env.SEED_DEFAULT_PASSWORD || crypto.randomBytes(16).toString("hex");
  const localDevPasswordHash = await bcrypt.hash(seedPassword, salt);

  const userSpecs: Array<{
    email: string;
    name: string;
    role: UserRole;
    companyCode?: string;
    employeeCode?: string;
  }> = [
    { email: "superadmin@company.internal", name: "System Super Admin", role: UserRole.SUPER_ADMIN },
    { email: "itadmin@company.internal", name: "Alex Pratama (IT Admin)", role: UserRole.IT_ADMIN, companyCode: "GMD" },
    { email: "finance@company.internal", name: "Dewi Lestari (Finance)", role: UserRole.FINANCE, companyCode: "GMC" },
    { email: "auditor@company.internal", name: "Budi Santoso (Auditor)", role: UserRole.AUDITOR },
    {
      email: "sarah.wijaya@company.internal",
      name: "Sarah Wijaya (Employee)",
      role: UserRole.EMPLOYEE,
      companyCode: "GMD",
      employeeCode: "EMP-00104",
    },
  ];

  for (const u of userSpecs) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        companyId: u.companyCode ? companyByCode[u.companyCode].id : null,
        employeeId: u.employeeCode ? employeeByCode[u.employeeCode].id : null,
      },
      create: {
        email: u.email,
        name: u.name,
        passwordHash: localDevPasswordHash,
        role: u.role,
        companyId: u.companyCode ? companyByCode[u.companyCode].id : null,
        employeeId: u.employeeCode ? employeeByCode[u.employeeCode].id : null,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 4. IT Assets (28 active-fleet + 1 archived = 29, deterministic qrCodeToken)
  //    Covers all 8 categories, 5 active statuses + archived, 5 conditions,
  //    3 depreciation methods, duplicate tags, missing serials, & pagination.
  // ---------------------------------------------------------------------------
  interface AssetSeedSpec {
    qrCodeToken: string;
    assetTag: string;
    isDuplicateTag?: boolean;
    assetName: string;
    companyCode: "GMD" | "GMC" | "TEL" | "RCI";
    category: AssetCategory;
    model: string;
    cpu: string;
    ram: string;
    serialNumber: string | null;
    macAddress: string | null;
    status: AssetStatus;
    physicalCondition: PhysicalCondition;
    assignedEmployeeCode: string | null;
    location: string;
    purchaseDate: string;
    purchaseCost: number;
    usefulLifeMonths: number;
    depreciationMethod: DepreciationMethod;
    accumulatedDepreciation: number;
    netBookValue: number;
    laptopCode: string | null;
    laptopAccount: string | null;
    username: string | null;
    notes: string;
    isArchived?: boolean;
    recentHandover?: {
      actionType: AssignmentAction;
      employeeCode: string | null;
      daysAgo: number;
      docRef: string;
      notes: string;
    };
  }

  const assetSpecs: AssetSeedSpec[] = [
    // --- GMD (9 non-archived) ---
    {
      qrCodeToken: "QR-SEED-001",
      assetTag: "GMD-LPT-001",
      isDuplicateTag: true,
      assetName: "ThinkPad T14 Gen 4",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "21AH001NUS",
      cpu: "Intel Core i7-1365U",
      ram: "32 GB DDR5",
      serialNumber: "PF4B901X",
      macAddress: "3C:52:82:11:45:90",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00104",
      location: "HQ Floor 3 - Software Lab",
      purchaseDate: "2024-02-15",
      purchaseCost: 24500000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 4700000,
      netBookValue: 19800000,
      laptopCode: "GMD-DEV-04",
      laptopAccount: "LOCAL-ADMIN",
      username: "sarah.wijaya",
      notes: "Primary engineering workstation; duplicate tag paired with legacy T480.",
      recentHandover: {
        actionType: AssignmentAction.ASSIGN,
        employeeCode: "EMP-00104",
        daysAgo: 2,
        docRef: "HO-2026-014",
        notes: "Issued to Software Engineering",
      },
    },
    {
      qrCodeToken: "QR-SEED-002",
      assetTag: "GMD-LPT-002",
      assetName: "MacBook Pro 16\" M3 Pro",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "A2991",
      cpu: "Apple M3 Pro (12-core)",
      ram: "36 GB Unified",
      serialNumber: "C02NL102MD6R",
      macAddress: "F0:18:98:3A:42:1B",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: "EMP-00101",
      location: "HQ Floor 3 - IT Infrastructure",
      purchaseDate: "2024-04-10",
      purchaseCost: 38000000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 4500000,
      netBookValue: 33500000,
      laptopCode: "GMD-IT-01",
      laptopAccount: "ADMIN-IT",
      username: "bambang.s",
      notes: "Lead DevOps machine",
      recentHandover: {
        actionType: AssignmentAction.TRANSFER,
        employeeCode: "EMP-00101",
        daysAgo: 5,
        docRef: "HO-2026-013",
        notes: "Transferred to IT Infrastructure lead",
      },
    },
    {
      qrCodeToken: "QR-SEED-003",
      assetTag: "GMD-LPT-003",
      assetName: "ThinkPad E14 Gen 5",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "21JK000HUS",
      cpu: "AMD Ryzen 5 7530U",
      ram: "16 GB DDR4",
      serialNumber: null, // Missing serial edge case (GMD)
      macAddress: null,
      status: AssetStatus.AVAILABLE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "IT Storage Room A - Rack 2",
      purchaseDate: "2023-05-12",
      purchaseCost: 13500000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 6000000,
      netBookValue: 7500000,
      laptopCode: "GMD-POOL-03",
      laptopAccount: "DEFAULT-USER",
      username: null,
      notes: "Available for onboarding; serial number awaiting physical check.",
      recentHandover: {
        actionType: AssignmentAction.RETURN,
        employeeCode: null,
        daysAgo: 7,
        docRef: "HO-2026-011",
        notes: "Returned to storage pool after project completion",
      },
    },
    {
      qrCodeToken: "QR-SEED-004",
      assetTag: "GMD-LPT-001",
      isDuplicateTag: true,
      assetName: "Legacy Lenovo ThinkPad T480",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "T480",
      cpu: "Intel Core i5-8250U",
      ram: "8 GB DDR4",
      serialNumber: "PF189284",
      macAddress: "08:11:96:DF:80:12",
      status: AssetStatus.MAINTENANCE,
      physicalCondition: PhysicalCondition.FAIR,
      assignedEmployeeCode: null,
      location: "IT Workshop - Diagnostic Bench",
      purchaseDate: "2019-06-10",
      purchaseCost: 16000000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 16000000,
      netBookValue: 0, // Fully depreciated
      laptopCode: "OLD-GMD-001",
      laptopAccount: "ADMIN",
      username: null,
      notes: "Duplicate asset tag from 2019 inventory; battery replacement pending.",
    },
    {
      qrCodeToken: "QR-SEED-005",
      assetTag: "GMD-MON-001",
      assetName: "Dell UltraSharp U2723QE 27\"",
      companyCode: "GMD",
      category: AssetCategory.MONITOR,
      model: "U2723QE",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "CN-09M2X4-74261",
      macAddress: null,
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: "EMP-00105",
      location: "HQ Floor 4 - Design Studio",
      purchaseDate: "2024-06-01",
      purchaseCost: 9200000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 1150000,
      netBookValue: 8050000,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "4K USB-C hub monitor for Product Design",
    },
    {
      qrCodeToken: "QR-SEED-006",
      assetTag: "GMD-SRV-001",
      assetName: "Dell PowerEdge R750 Rack Server",
      companyCode: "GMD",
      category: AssetCategory.SERVER,
      model: "PowerEdge R750",
      cpu: "Dual Intel Xeon Gold 6338",
      ram: "256 GB ECC DDR4",
      serialNumber: "DL-R750-99182",
      macAddress: "D0:94:66:21:88:10",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: "EMP-00101",
      location: "HQ Server Room - Rack A1",
      purchaseDate: "2023-09-15",
      purchaseCost: 145000000,
      usefulLifeMonths: 60,
      depreciationMethod: DepreciationMethod.REDUCING_BALANCE,
      accumulatedDepreciation: 36250000,
      netBookValue: 108750000,
      laptopCode: null,
      laptopAccount: "GMD-CORE-HOST01",
      username: "infra-admin",
      notes: "Primary virtualization host",
    },
    {
      qrCodeToken: "QR-SEED-007",
      assetTag: "GMD-ACC-001",
      assetName: "Logitech MX Master 3S + Dock Kit",
      companyCode: "GMD",
      category: AssetCategory.ACCESSORY,
      model: "MX-3S-KIT",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "2410LZ09812",
      macAddress: null,
      status: AssetStatus.AVAILABLE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "IT Storage Room A - Shelf 4",
      purchaseDate: "2025-01-10",
      purchaseCost: 2400000,
      usefulLifeMonths: 24,
      depreciationMethod: DepreciationMethod.NONE,
      accumulatedDepreciation: 0,
      netBookValue: 2400000,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Non-depreciating peripheral kit",
    },
    {
      qrCodeToken: "QR-SEED-008",
      assetTag: "GMD-LPT-009",
      assetName: "MacBook Air 13\" M1 (2021)",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "A2337",
      cpu: "Apple M1",
      ram: "16 GB Unified",
      serialNumber: "FVFH2019Q6L4",
      macAddress: "A4:83:E7:44:10:22",
      status: AssetStatus.MISSING,
      physicalCondition: PhysicalCondition.FAIR,
      assignedEmployeeCode: "EMP-00106",
      location: "Last known: HQ Floor 2",
      purchaseDate: "2021-11-05",
      purchaseCost: 19000000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 19000000,
      netBookValue: 0,
      laptopCode: "GMD-AUD-02",
      laptopAccount: "GMD-AUD-02",
      username: "taufik.h",
      notes: "Unreturned after employee resignation; flagged MISSING in audit.",
    },
    {
      qrCodeToken: "QR-SEED-009",
      assetTag: "GMD-PRT-002",
      assetName: "HP LaserJet Pro MFP M428fdw",
      companyCode: "GMD",
      category: AssetCategory.PRINTER,
      model: "M428fdw",
      cpu: "1200 MHz",
      ram: "512 MB",
      serialNumber: "PHB9812304",
      macAddress: "70:5A:0F:19:33:A1",
      status: AssetStatus.DISPOSED,
      physicalCondition: PhysicalCondition.DAMAGED,
      assignedEmployeeCode: null,
      location: "Asset Disposal Storage",
      purchaseDate: "2020-03-01",
      purchaseCost: 7800000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 7800000,
      netBookValue: 0,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Fuser assembly failed beyond economical repair; decommissioned.",
    },

    // --- GMC (7 non-archived) ---
    {
      qrCodeToken: "QR-SEED-010",
      assetTag: "GMC-LPT-010",
      assetName: "Dell Latitude 5440",
      companyCode: "GMC",
      category: AssetCategory.LAPTOP,
      model: "Latitude 5440",
      cpu: "Intel Core i5-1345U",
      ram: "16 GB DDR5",
      serialNumber: "8G2B109",
      macAddress: "00:50:56:C0:00:08",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00102",
      location: "GMC Office - Level 2",
      purchaseDate: "2023-11-20",
      purchaseCost: 17500000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 4700000,
      netBookValue: 12800000,
      laptopCode: "GMC-FIN-02",
      laptopAccount: "FIN-ACC",
      username: "siti.r",
      notes: "Finance ERP workstation",
      recentHandover: {
        actionType: AssignmentAction.REPLACEMENT,
        employeeCode: "EMP-00102",
        daysAgo: 4,
        docRef: "HO-2026-012",
        notes: "Replaced older Latitude 5410",
      },
    },
    {
      qrCodeToken: "QR-SEED-011",
      assetTag: "GMC-LPT-011",
      assetName: "ASUS ExpertBook B5",
      companyCode: "GMC",
      category: AssetCategory.LAPTOP,
      model: "B5402CBA",
      cpu: "Intel Core i5-1240P",
      ram: "16 GB DDR5",
      serialNumber: "N8NXCV01928432",
      macAddress: "04:42:1A:77:81:09",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00107",
      location: "GMC Office - Logistics Desk",
      purchaseDate: "2024-01-18",
      purchaseCost: 16200000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.REDUCING_BALANCE,
      accumulatedDepreciation: 4050000,
      netBookValue: 12150000,
      laptopCode: "GMC-LOG-01",
      laptopAccount: "GMC-LOG-01",
      username: "agus.s",
      notes: "Logistics dispatch terminal",
    },
    {
      qrCodeToken: "QR-SEED-012",
      assetTag: "GMC-DSK-004",
      assetName: "Lenovo ThinkCentre M70q Tiny",
      companyCode: "GMC",
      category: AssetCategory.DESKTOP,
      model: "11T3001JUS",
      cpu: "Intel Core i5-12400T",
      ram: "16 GB DDR4",
      serialNumber: null, // Missing serial edge case (GMC)
      macAddress: "98:FA:9B:12:40:77",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.FAIR,
      assignedEmployeeCode: "EMP-00108",
      location: "GMC Office - Procurement",
      purchaseDate: "2023-03-22",
      purchaseCost: 11800000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 5900000,
      netBookValue: 5900000,
      laptopCode: null,
      laptopAccount: "GMC-PROC-04",
      username: "nadia.p",
      notes: "Procurement station; serial label faded.",
    },
    {
      qrCodeToken: "QR-SEED-013",
      assetTag: "GMC-PRT-001",
      assetName: "Epson EcoTank L6490 A4 Wi-Fi",
      companyCode: "GMC",
      category: AssetCategory.PRINTER,
      model: "L6490",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "X7LK029183",
      macAddress: "38:1A:52:44:91:02",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "GMC Office - Level 2 Print Bay",
      purchaseDate: "2024-03-14",
      purchaseCost: 6900000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 1500000,
      netBookValue: 5400000,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Shared finance & logistics multifunction printer",
    },
    {
      qrCodeToken: "QR-SEED-014",
      assetTag: "GMC-NET-002",
      assetName: "Ubiquiti UniFi Switch 24 PoE",
      companyCode: "GMC",
      category: AssetCategory.NETWORK_EQUIPMENT,
      model: "USW-24-POE",
      cpu: "ARM Cortex-A9",
      ram: "256 MB",
      serialNumber: "74ACB9182012",
      macAddress: "74:AC:B9:18:20:12",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: null,
      location: "GMC IDF Closet - Level 2",
      purchaseDate: "2024-05-02",
      purchaseCost: 7500000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 1093750,
      netBookValue: 6406250,
      laptopCode: null,
      laptopAccount: "GMC-SW-L2",
      username: null,
      notes: "Access layer PoE switch",
    },
    {
      qrCodeToken: "QR-SEED-015",
      assetTag: "GMC-MON-003",
      assetName: "LG 24MP400-B 24\" IPS Monitor",
      companyCode: "GMC",
      category: AssetCategory.MONITOR,
      model: "24MP400-B",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "304NTGY8A120",
      macAddress: null,
      status: AssetStatus.MAINTENANCE,
      physicalCondition: PhysicalCondition.POOR,
      assignedEmployeeCode: null,
      location: "IT Workshop - Diagnostic Bench",
      purchaseDate: "2022-07-11",
      purchaseCost: 2300000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 1900000,
      netBookValue: 400000,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Intermittent HDMI flicker under warranty check",
    },
    {
      qrCodeToken: "QR-SEED-016",
      assetTag: "GMC-OTH-001",
      assetName: "Zebra ZD220 Thermal Label Printer",
      companyCode: "GMC",
      category: AssetCategory.OTHER,
      model: "ZD22042-T0PG00EZ",
      cpu: "N/A",
      ram: "128 MB",
      serialNumber: "D8J234501928",
      macAddress: null,
      status: AssetStatus.AVAILABLE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "GMC Warehouse - Packing Desk",
      purchaseDate: "2024-08-20",
      purchaseCost: 3400000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 377778,
      netBookValue: 3022222,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Used for 50x25mm QR asset tags",
    },

    // --- TEL (6 non-archived) ---
    {
      qrCodeToken: "QR-SEED-017",
      assetTag: "TEL-DSK-001",
      assetName: "HP Z2 Tower G9 Workstation",
      companyCode: "TEL",
      category: AssetCategory.DESKTOP,
      model: "Z2 G9 TWR",
      cpu: "Intel Core i9-13900K",
      ram: "64 GB DDR5",
      serialNumber: "CZC240187B",
      macAddress: "E4:54:E8:89:12:44",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00103",
      location: "Data Center TEL - NOC Room",
      purchaseDate: "2023-08-01",
      purchaseCost: 45000000,
      usefulLifeMonths: 60,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 11000000,
      netBookValue: 34000000,
      laptopCode: "TEL-NOC-01",
      laptopAccount: "NOC-ADMIN",
      username: "rizky.r",
      notes: "24/7 Network Monitoring System",
      recentHandover: {
        actionType: AssignmentAction.ASSIGN,
        employeeCode: "EMP-00103",
        daysAgo: 10,
        docRef: "HO-2026-009",
        notes: "Assigned to Network Engineering NOC",
      },
    },
    {
      qrCodeToken: "QR-SEED-018",
      assetTag: "TEL-NET-001",
      isDuplicateTag: true,
      assetName: "MikroTik CCR2004-1G-12S+2XS",
      companyCode: "TEL",
      category: AssetCategory.NETWORK_EQUIPMENT,
      model: "CCR2004-1G-12S+2XS",
      cpu: "AL32400 1.7GHz",
      ram: "4 GB DDR4",
      serialNumber: "HE8081920411",
      macAddress: "18:FD:74:AA:21:00",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: "EMP-00110",
      location: "Data Center TEL - Core Rack B1",
      purchaseDate: "2024-01-05",
      purchaseCost: 11500000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.REDUCING_BALANCE,
      accumulatedDepreciation: 2875000,
      netBookValue: 8625000,
      laptopCode: null,
      laptopAccount: "TEL-CORE-RTR01",
      username: "fajar.n",
      notes: "Core fiber router; duplicate tag paired with standby switch.",
    },
    {
      qrCodeToken: "QR-SEED-019",
      assetTag: "TEL-NET-001",
      isDuplicateTag: true,
      assetName: "Cisco Catalyst 2960-X 24PT (Standby)",
      companyCode: "TEL",
      category: AssetCategory.NETWORK_EQUIPMENT,
      model: "WS-C2960X-24TS-L",
      cpu: "APM86392",
      ram: "512 MB",
      serialNumber: "FCW2140B4K9",
      macAddress: "58:AC:78:19:01:44",
      status: AssetStatus.AVAILABLE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "Data Center TEL - Spare Cage",
      purchaseDate: "2020-09-12",
      purchaseCost: 18000000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 18000000,
      netBookValue: 0,
      laptopCode: null,
      laptopAccount: "TEL-SPARE-SW",
      username: null,
      notes: "Duplicate tag inherited from rack migration; cold spare.",
    },
    {
      qrCodeToken: "QR-SEED-020",
      assetTag: "TEL-SRV-002",
      assetName: "HPE ProLiant DL360 Gen10",
      companyCode: "TEL",
      category: AssetCategory.SERVER,
      model: "DL360 Gen10",
      cpu: "Intel Xeon Silver 4214R",
      ram: "128 GB ECC DDR4",
      serialNumber: "MXQ119048K",
      macAddress: "94:40:C9:66:30:11",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00110",
      location: "Data Center TEL - Rack B2",
      purchaseDate: "2022-04-15",
      purchaseCost: 98000000,
      usefulLifeMonths: 60,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 52266667,
      netBookValue: 45733333,
      laptopCode: null,
      laptopAccount: "TEL-NMS-02",
      username: "noc-sys",
      notes: "Telemetry & syslog collector",
    },
    {
      qrCodeToken: "QR-SEED-021",
      assetTag: "TEL-LPT-005",
      assetName: "Lenovo ThinkPad L14 Gen 3",
      companyCode: "TEL",
      category: AssetCategory.LAPTOP,
      model: "21C10022ID",
      cpu: "Intel Core i5-1235U",
      ram: "16 GB DDR4",
      serialNumber: null, // Missing serial edge case (TEL)
      macAddress: "48:2A:E3:88:11:05",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.FAIR,
      assignedEmployeeCode: "EMP-00111",
      location: "TEL Field Operations",
      purchaseDate: "2023-06-19",
      purchaseCost: 14800000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 7400000,
      netBookValue: 7400000,
      laptopCode: "TEL-FLD-05",
      laptopAccount: "TEL-FLD-05",
      username: "lestari.w",
      notes: "Field commissioning laptop; bottom sticker worn off.",
    },
    {
      qrCodeToken: "QR-SEED-022",
      assetTag: "TEL-OTH-002",
      assetName: "APC Smart-UPS 1500VA LCD",
      companyCode: "TEL",
      category: AssetCategory.OTHER,
      model: "SMT1500I",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "AS2319204412",
      macAddress: null,
      status: AssetStatus.MAINTENANCE,
      physicalCondition: PhysicalCondition.POOR,
      assignedEmployeeCode: null,
      location: "IT Workshop - Diagnostic Bench",
      purchaseDate: "2022-01-10",
      purchaseCost: 8900000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 8158333,
      netBookValue: 741667,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Battery pack swelling detected; replacement ordered.",
    },

    // --- RCI (6 non-archived) ---
    {
      qrCodeToken: "QR-SEED-023",
      assetTag: "RCI-LPT-001",
      assetName: "MacBook Pro 14\" M3",
      companyCode: "RCI",
      category: AssetCategory.LAPTOP,
      model: "A2918",
      cpu: "Apple M3 (8-core)",
      ram: "16 GB Unified",
      serialNumber: "C02RCI9910MP",
      macAddress: "AC:BC:32:90:14:7A",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.EXCELLENT,
      assignedEmployeeCode: "EMP-00113",
      location: "RCI Office - Commercial Suite",
      purchaseDate: "2024-07-01",
      purchaseCost: 27500000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 2864583,
      netBookValue: 24635417,
      laptopCode: "RCI-COM-01",
      laptopAccount: "RCI-COM-01",
      username: "maya.i",
      notes: "Commercial lead laptop",
      recentHandover: {
        actionType: AssignmentAction.TRANSFER,
        employeeCode: "EMP-00113",
        daysAgo: 3,
        docRef: "HO-2026-015",
        notes: "Transferred from RCI pool to Commercial Operations",
      },
    },
    {
      qrCodeToken: "QR-SEED-024",
      assetTag: "RCI-LPT-002",
      assetName: "HP ProBook 440 G10",
      companyCode: "RCI",
      category: AssetCategory.LAPTOP,
      model: "440-G10",
      cpu: "Intel Core i5-1335U",
      ram: "16 GB DDR4",
      serialNumber: "5CD34018XZ",
      macAddress: "2C:4D:54:12:99:0E",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00115",
      location: "RCI Office - Finance & Tax",
      purchaseDate: "2024-02-20",
      purchaseCost: 15400000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 4277778,
      netBookValue: 11122222,
      laptopCode: "RCI-FIN-01",
      laptopAccount: "RCI-FIN-01",
      username: "kartika.s",
      notes: "Finance & tax reporting laptop",
    },
    {
      qrCodeToken: "QR-SEED-025",
      assetTag: "RCI-MON-001",
      assetName: "Dell P2422H 24\" FHD Monitor",
      companyCode: "RCI",
      category: AssetCategory.MONITOR,
      model: "P2422H",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: null, // Missing serial edge case (RCI)
      macAddress: null,
      status: AssetStatus.AVAILABLE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: null,
      location: "RCI Storage Cabinet B",
      purchaseDate: "2023-10-12",
      purchaseCost: 3200000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 1244444,
      netBookValue: 1955556,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Hot-desk spare monitor",
    },
    {
      qrCodeToken: "QR-SEED-026",
      assetTag: "RCI-DSK-001",
      assetName: "Dell OptiPlex 7010 SFF",
      companyCode: "RCI",
      category: AssetCategory.DESKTOP,
      model: "OptiPlex 7010",
      cpu: "Intel Core i5-13500",
      ram: "16 GB DDR4",
      serialNumber: "4R9K201",
      macAddress: "B0:7B:25:11:33:8D",
      status: AssetStatus.IN_USE,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00114",
      location: "RCI Site Office - Operations",
      purchaseDate: "2024-04-01",
      purchaseCost: 14200000,
      usefulLifeMonths: 48,
      depreciationMethod: DepreciationMethod.REDUCING_BALANCE,
      accumulatedDepreciation: 2366667,
      netBookValue: 11833333,
      laptopCode: null,
      laptopAccount: "RCI-SITE-01",
      username: "andi.p",
      notes: "Site operations desktop",
    },
    {
      qrCodeToken: "QR-SEED-027",
      assetTag: "RCI-ACC-002",
      assetName: "Anker 11-in-1 USB-C Hub + Webcam",
      companyCode: "RCI",
      category: AssetCategory.ACCESSORY,
      model: "A8385",
      cpu: "N/A",
      ram: "N/A",
      serialNumber: "ANK-2024-7712",
      macAddress: null,
      status: AssetStatus.MISSING,
      physicalCondition: PhysicalCondition.GOOD,
      assignedEmployeeCode: "EMP-00116",
      location: "RCI Meeting Room 2",
      purchaseDate: "2024-06-15",
      purchaseCost: 1850000,
      usefulLifeMonths: 24,
      depreciationMethod: DepreciationMethod.NONE,
      accumulatedDepreciation: 0,
      netBookValue: 1850000,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Missing after quarterly townhall; under investigation.",
    },
    {
      qrCodeToken: "QR-SEED-028",
      assetTag: "RCI-PRT-001",
      assetName: "Brother MFC-L2750DW Monochrome",
      companyCode: "RCI",
      category: AssetCategory.PRINTER,
      model: "MFC-L2750DW",
      cpu: "600 MHz",
      ram: "256 MB",
      serialNumber: "E78219G4N1029",
      macAddress: "00:1B:A9:55:21:9C",
      status: AssetStatus.DISPOSED,
      physicalCondition: PhysicalCondition.DAMAGED,
      assignedEmployeeCode: null,
      location: "RCI Disposal Holding",
      purchaseDate: "2020-02-10",
      purchaseCost: 4800000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 4800000,
      netBookValue: 0,
      laptopCode: null,
      laptopAccount: null,
      username: null,
      notes: "Drum & paper feed damaged; approved for disposal.",
    },

    // --- ARCHIVED record (excluded from active fleet views) ---
    {
      qrCodeToken: "QR-SEED-029",
      assetTag: "GMD-OLD-999",
      assetName: "HP EliteBook 840 G5 (Archived)",
      companyCode: "GMD",
      category: AssetCategory.LAPTOP,
      model: "840 G5",
      cpu: "Intel Core i5-8350U",
      ram: "8 GB DDR4",
      serialNumber: "5CG8401999",
      macAddress: null,
      status: AssetStatus.ARCHIVED,
      physicalCondition: PhysicalCondition.POOR,
      assignedEmployeeCode: null,
      location: "Archive Vault",
      purchaseDate: "2018-05-01",
      purchaseCost: 15500000,
      usefulLifeMonths: 36,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
      accumulatedDepreciation: 15500000,
      netBookValue: 0,
      laptopCode: "OLD-840-999",
      laptopAccount: null,
      username: null,
      notes: "Archived record for testing isArchived filtering",
      isArchived: true,
    },
  ];

  const assetByToken: Record<string, { id: string; assetTag: string; location: string; physicalCondition: PhysicalCondition; assignedEmployeeId: string | null }> = {};

  for (const spec of assetSpecs) {
    const companyId = companyByCode[spec.companyCode].id;
    const assignedEmployeeId = spec.assignedEmployeeCode
      ? employeeByCode[spec.assignedEmployeeCode].id
      : null;

    const payload = {
      assetTag: spec.assetTag,
      isDuplicateTag: Boolean(spec.isDuplicateTag),
      assetName: spec.assetName,
      companyId,
      category: spec.category,
      model: spec.model,
      cpu: spec.cpu,
      ram: spec.ram,
      serialNumber: spec.serialNumber,
      macAddress: spec.macAddress,
      status: spec.status,
      physicalCondition: spec.physicalCondition,
      assignedEmployeeId,
      location: spec.location,
      purchaseDate: new Date(spec.purchaseDate),
      depreciationStartDate: new Date(spec.purchaseDate),
      purchaseCost: spec.purchaseCost,
      usefulLifeMonths: spec.usefulLifeMonths,
      depreciationMethod: spec.depreciationMethod,
      accumulatedDepreciation: spec.accumulatedDepreciation,
      netBookValue: spec.netBookValue,
      laptopCode: spec.laptopCode,
      laptopAccount: spec.laptopAccount,
      username: spec.username,
      notes: spec.notes,
      isArchived: Boolean(spec.isArchived),
    };

    const asset = await prisma.asset.upsert({
      where: { qrCodeToken: spec.qrCodeToken },
      update: payload,
      create: {
        ...payload,
        qrCodeToken: spec.qrCodeToken,
      },
    });
    assetByToken[spec.qrCodeToken] = asset;

    // Idempotent AssetHistory
    const historyCount = await prisma.assetHistory.count({ where: { assetId: asset.id } });
    if (historyCount === 0) {
      await prisma.assetHistory.create({
        data: {
          assetId: asset.id,
          action: "CREATED",
          performedBy: "System Seeder",
          notes: `Baseline inventory record for ${asset.assetName}.${
            asset.isDuplicateTag ? " Flagged as duplicate tag for review." : ""
          }`,
        },
      });
      if (spec.status === AssetStatus.MAINTENANCE) {
        await prisma.assetHistory.create({
          data: {
            assetId: asset.id,
            action: "MAINTENANCE",
            performedBy: "Alex Pratama (IT Admin)",
            notes: spec.notes,
          },
        });
      }
    }

    // Idempotent AssetAssignment
    const assignmentCount = await prisma.assetAssignment.count({ where: { assetId: asset.id } });
    if (assignmentCount === 0) {
      if (spec.recentHandover) {
        await prisma.assetAssignment.create({
          data: {
            assetId: asset.id,
            employeeId: spec.recentHandover.employeeCode
              ? employeeByCode[spec.recentHandover.employeeCode].id
              : null,
            actionType: spec.recentHandover.actionType,
            conditionAtAction: spec.physicalCondition,
            assignedAt: daysAgo(spec.recentHandover.daysAgo),
            returnedAt:
              spec.recentHandover.actionType === AssignmentAction.RETURN
                ? daysAgo(spec.recentHandover.daysAgo)
                : null,
            performedBy: "Alex Pratama (IT Admin)",
            handoverDocRef: spec.recentHandover.docRef,
            notes: spec.recentHandover.notes,
          },
        });
      } else if (assignedEmployeeId) {
        await prisma.assetAssignment.create({
          data: {
            assetId: asset.id,
            employeeId: assignedEmployeeId,
            actionType: AssignmentAction.ASSIGN,
            conditionAtAction: spec.physicalCondition,
            assignedAt: daysAgo(20),
            performedBy: "System Seeder",
            notes: "Initial asset deployment record",
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Stock Opname Sessions & Items (1 COMPLETED + 1 IN_PROGRESS)
  // ---------------------------------------------------------------------------
  const completedSession = await prisma.stockOpnameSession.upsert({
    where: { sessionNumber: "SO-2026-Q1-GMD" },
    update: {
      title: "Q1 2026 GMD Physical Hardware Audit",
      companyId: companyByCode["GMD"].id,
      locationScope: "ALL",
      categoryScope: "ALL",
      status: OpnameStatus.COMPLETED,
      conductedBy: "Budi Santoso (Auditor)",
      reconciledBy: "Budi Santoso (Auditor)",
      reconciledAt: daysAgo(25),
      endDate: daysAgo(25),
      notes: "Completed quarterly baseline audit for GMD.",
    },
    create: {
      sessionNumber: "SO-2026-Q1-GMD",
      title: "Q1 2026 GMD Physical Hardware Audit",
      companyId: companyByCode["GMD"].id,
      locationScope: "ALL",
      categoryScope: "ALL",
      status: OpnameStatus.COMPLETED,
      startDate: daysAgo(28),
      endDate: daysAgo(25),
      conductedBy: "Budi Santoso (Auditor)",
      reconciledAt: daysAgo(25),
      reconciledBy: "Budi Santoso (Auditor)",
      notes: "Completed quarterly baseline audit for GMD.",
    },
  });

  const completedItems: Array<{
    token: string;
    verificationStatus: VerificationStatus;
    actualLocation?: string;
    actualCondition?: PhysicalCondition;
    actualEmployeeCode?: string;
    scannedDaysAgo?: number;
    discrepancyNotes?: string;
  }> = [
    { token: "QR-SEED-001", verificationStatus: VerificationStatus.VERIFIED, scannedDaysAgo: 27 },
    { token: "QR-SEED-002", verificationStatus: VerificationStatus.VERIFIED, scannedDaysAgo: 27 },
    {
      token: "QR-SEED-003",
      verificationStatus: VerificationStatus.MISMATCH_LOCATION,
      actualLocation: "HQ Floor 3 - Onboarding Locker",
      scannedDaysAgo: 26,
      discrepancyNotes: "Found in onboarding locker instead of Storage Room A",
    },
    { token: "QR-SEED-004", verificationStatus: VerificationStatus.VERIFIED, scannedDaysAgo: 26 },
    {
      token: "QR-SEED-005",
      verificationStatus: VerificationStatus.MISMATCH_USER,
      actualEmployeeCode: "EMP-00104",
      scannedDaysAgo: 26,
      discrepancyNotes: "Temporarily used at Sarah Wijaya desk",
    },
    { token: "QR-SEED-006", verificationStatus: VerificationStatus.VERIFIED, scannedDaysAgo: 26 },
    { token: "QR-SEED-007", verificationStatus: VerificationStatus.VERIFIED, scannedDaysAgo: 26 },
    {
      token: "QR-SEED-008",
      verificationStatus: VerificationStatus.MISSING,
      discrepancyNotes: "Not located during Q1 physical sweep",
    },
  ];

  for (const item of completedItems) {
    const asset = assetByToken[item.token];
    const isScanned = item.verificationStatus !== VerificationStatus.MISSING;
    await prisma.stockOpnameItem.upsert({
      where: {
        sessionId_assetId: {
          sessionId: completedSession.id,
          assetId: asset.id,
        },
      },
      update: {},
      create: {
        sessionId: completedSession.id,
        assetId: asset.id,
        expectedLocation: asset.location,
        expectedEmployeeId: asset.assignedEmployeeId,
        expectedCondition: asset.physicalCondition,
        scannedAt: isScanned ? daysAgo(item.scannedDaysAgo || 26) : null,
        scannedBy: isScanned ? "Budi Santoso (Auditor)" : null,
        verificationStatus: item.verificationStatus,
        actualLocation: isScanned ? item.actualLocation || asset.location : null,
        actualCondition: isScanned ? item.actualCondition || asset.physicalCondition : null,
        actualEmployeeId: item.actualEmployeeCode
          ? employeeByCode[item.actualEmployeeCode].id
          : isScanned
          ? asset.assignedEmployeeId
          : null,
        scanCount: isScanned ? 1 : 0,
        discrepancyNotes: item.discrepancyNotes || null,
        reconciled: true,
      },
    });
  }

  const activeSession = await prisma.stockOpnameSession.upsert({
    where: { sessionNumber: "SO-2026-Q4-ALL" },
    update: {
      title: "Q4 2026 Enterprise Multi-Entity Audit",
      companyId: null,
      locationScope: "ALL",
      categoryScope: "ALL",
      status: OpnameStatus.IN_PROGRESS,
      conductedBy: "Budi Santoso (Auditor)",
      notes: "Active cross-entity physical audit covering GMD, GMC, TEL, and RCI.",
    },
    create: {
      sessionNumber: "SO-2026-Q4-ALL",
      title: "Q4 2026 Enterprise Multi-Entity Audit",
      companyId: null,
      locationScope: "ALL",
      categoryScope: "ALL",
      status: OpnameStatus.IN_PROGRESS,
      startDate: daysAgo(2),
      conductedBy: "Budi Santoso (Auditor)",
      notes: "Active cross-entity physical audit covering GMD, GMC, TEL, and RCI.",
    },
  });

  const activeItems: Array<{
    token: string;
    verificationStatus: VerificationStatus;
    actualLocation?: string;
    actualCondition?: PhysicalCondition;
    actualEmployeeCode?: string;
    isUnexpected?: boolean;
    scanCount?: number;
    discrepancyNotes?: string;
  }> = [
    { token: "QR-SEED-001", verificationStatus: VerificationStatus.VERIFIED, scanCount: 1 },
    { token: "QR-SEED-010", verificationStatus: VerificationStatus.VERIFIED, scanCount: 1 },
    {
      token: "QR-SEED-011",
      verificationStatus: VerificationStatus.MISMATCH_LOCATION,
      actualLocation: "GMC Warehouse Gate 1",
      scanCount: 1,
      discrepancyNotes: "Device moved to Warehouse Gate 1",
    },
    { token: "QR-SEED-017", verificationStatus: VerificationStatus.VERIFIED, scanCount: 1 },
    {
      token: "QR-SEED-018",
      verificationStatus: VerificationStatus.MISMATCH_LOCATION,
      actualLocation: "Data Center TEL - Core Rack A3",
      scanCount: 1,
      discrepancyNotes: "Relocated from Rack B1 to Rack A3",
    },
    {
      token: "QR-SEED-023",
      verificationStatus: VerificationStatus.MISMATCH_USER,
      actualEmployeeCode: "EMP-00116",
      scanCount: 1,
      discrepancyNotes: "Found with IT Support for setup",
    },
    { token: "QR-SEED-024", verificationStatus: VerificationStatus.VERIFIED, scanCount: 1 },
    { token: "QR-SEED-002", verificationStatus: VerificationStatus.PENDING, scanCount: 0 },
    { token: "QR-SEED-020", verificationStatus: VerificationStatus.PENDING, scanCount: 0 },
    {
      token: "QR-SEED-007",
      verificationStatus: VerificationStatus.UNREGISTERED,
      isUnexpected: true,
      scanCount: 2,
      discrepancyNotes: "Unexpected peripheral scanned twice at audit desk",
    },
  ];

  for (const item of activeItems) {
    const asset = assetByToken[item.token];
    const isScanned = item.verificationStatus !== VerificationStatus.PENDING;
    await prisma.stockOpnameItem.upsert({
      where: {
        sessionId_assetId: {
          sessionId: activeSession.id,
          assetId: asset.id,
        },
      },
      update: {},
      create: {
        sessionId: activeSession.id,
        assetId: asset.id,
        expectedLocation: item.isUnexpected ? null : asset.location,
        expectedEmployeeId: item.isUnexpected ? null : asset.assignedEmployeeId,
        expectedCondition: item.isUnexpected ? null : asset.physicalCondition,
        scannedAt: isScanned ? daysAgo(1) : null,
        scannedBy: isScanned ? "Budi Santoso (Auditor)" : null,
        verificationStatus: item.verificationStatus,
        actualLocation: isScanned ? item.actualLocation || asset.location : null,
        actualCondition: isScanned ? item.actualCondition || asset.physicalCondition : null,
        actualEmployeeId: item.actualEmployeeCode
          ? employeeByCode[item.actualEmployeeCode].id
          : isScanned
          ? asset.assignedEmployeeId
          : null,
        isUnexpected: Boolean(item.isUnexpected),
        scanCount: item.scanCount ?? (isScanned ? 1 : 0),
        discrepancyNotes: item.discrepancyNotes || null,
        reconciled: false,
      },
    });
  }

  console.log("✅ Seed complete (idempotent):");
  console.log(`   - Companies: ${companySpecs.length} (GMD, GMC, TEL, RCI)`);
  console.log(`   - Employees: ${employeeSpecs.length} (ACTIVE / INACTIVE / RESIGNED)`);
  console.log(`   - Users:     ${userSpecs.length} (SUPER_ADMIN, IT_ADMIN, FINANCE, AUDITOR, EMPLOYEE)`);
  console.log(`   - Assets:    ${assetSpecs.length} (28 active fleet + 1 archived, all 8 categories & edge cases)`);
  console.log("   - Stock Opname: 2 sessions (SO-2026-Q1-GMD COMPLETED, SO-2026-Q4-ALL IN_PROGRESS)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
