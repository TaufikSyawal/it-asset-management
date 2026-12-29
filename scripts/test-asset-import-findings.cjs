const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({ module: "CommonJS", moduleResolution: "Node" });
require("ts-node/register/transpile-only");

const originalLoad = Module._load;
const state = { companies: [], employees: [], existingAssets: [], parsed: null, createdAssets: [], existingAssetUpdates: [] };
const prisma = {
  company: { findMany: async () => state.companies },
  employee: { findMany: async () => state.employees },
  asset: {
    findMany: async () => state.existingAssets,
    updateMany: async (args) => { state.existingAssetUpdates.push(args); return { count: args.where.id.in.length }; },
  },
  assetHistory: { create: async () => ({}) },
  assetAssignment: { create: async () => ({}) },
  $transaction: async (callback) => callback({
    company: { upsert: async ({ create }) => ({ id: "created-company", ...create }) },
    asset: { create: async ({ data }) => { state.createdAssets.push(data); return { id: "new-asset", ...data }; } },
    assetHistory: prisma?.assetHistory,
    assetAssignment: prisma?.assetAssignment,
    asset: {
      updateMany: async (args) => { state.existingAssetUpdates.push(args); return { count: args.where.id.in.length }; },
      create: async ({ data }) => { state.createdAssets.push(data); return { id: "new-asset", ...data }; },
    },
  }),
};

class TestNextResponse extends Response {
  static json(value, init) {
    return new TestNextResponse(JSON.stringify(value), { ...init, headers: { "content-type": "application/json", ...(init?.headers || {}) } });
  }
}

Module._load = function (request, parent, isMain) {
  if (request === "next/server") return { NextResponse: TestNextResponse };
  if (request === "@/lib/prisma") return { prisma };
  if (request === "@/lib/auth") return { getSession: async () => ({ role: "SUPER_ADMIN", name: "Import Test" }) };
  if (request === "@/lib/permissions") return originalLoad.call(this, path.join(__dirname, "..", "src", "lib", "permissions.ts"), parent, isMain);
  if (request === "@/lib/excel") return { parseExcelInventory: () => state.parsed };
  return originalLoad.call(this, request, parent, isMain);
};

let postImport;
try {
  ({ POST: postImport } = require(path.join(__dirname, "..", "src", "app", "api", "import", "route.ts")));
} finally {
  Module._load = originalLoad;
}

function importRequest() {
  const form = new FormData();
  form.append("file", new Blob(["test workbook"]), "assets.xlsx");
  return new Request("http://localhost/api/import", { method: "POST", body: form });
}

function validRow(overrides = {}) {
  return {
    rowNumber: 2,
    assetTag: "TAG-NEW",
    assetName: "Laptop",
    companyCode: "BETA",
    category: "LAPTOP",
    model: "Model X",
    cpu: "CPU",
    ram: "16GB",
    serialNumber: "SERIAL-1",
    macAddress: "",
    status: "IN_USE",
    physicalCondition: "GOOD",
    employeeName: "Alex Lee",
    employeeId: "",
    location: "Office",
    purchaseDate: "",
    purchaseCost: 0,
    usefulLifeMonths: 0,
    laptopCode: "",
    laptopAccount: "",
    username: "",
    notes: "",
    isValid: true,
    errors: [],
    ...overrides,
  };
}

function setup({ row = validRow(), companies, employees, existingAssets = [] } = {}) {
  state.companies = companies || [
    { id: "company-a", code: "ALPHA", name: "Alpha" },
    { id: "company-b", code: "BETA", name: "Beta" },
  ];
  state.employees = employees || [
    { id: "employee-a", employeeId: "A-001", companyId: "company-a", name: "Alex Lee", status: "ACTIVE" },
    { id: "employee-b", employeeId: "B-001", companyId: "company-b", name: "Alex Lee", status: "ACTIVE" },
  ];
  state.existingAssets = existingAssets;
  state.parsed = { totalRows: 1, rows: [row] };
  state.createdAssets = [];
  state.existingAssetUpdates = [];
}

test("employee name resolution selects the matching employee in the imported company", async () => {
  setup();
  const response = await postImport(importRequest());
  assert.equal(response.status, 200);
  assert.equal(state.createdAssets[0]?.companyId, "company-b");
  assert.equal(state.createdAssets[0]?.assignedEmployeeId, "employee-b");
});

test("importing a duplicate tag flags all existing active assets with that tag", async () => {
  setup({
    row: validRow({ assetTag: " tag-dup " }),
    existingAssets: [
      { id: "existing-1", assetTag: "TAG-DUP" },
      { id: "existing-2", assetTag: "tag-dup" },
      { id: "other-asset", assetTag: "OTHER" },
    ],
  });
  const response = await postImport(importRequest());
  assert.equal(response.status, 200);
  assert.equal(state.createdAssets[0]?.isDuplicateTag, true);
  assert.deepEqual(state.existingAssetUpdates, [{
    where: { id: { in: ["existing-1", "existing-2"] }, isArchived: false },
    data: { isDuplicateTag: true },
  }]);
});
