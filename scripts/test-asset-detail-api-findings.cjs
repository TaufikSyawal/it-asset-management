const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({ module: "CommonJS", moduleResolution: "Node" });
require("ts-node/register/transpile-only");

const originalLoad = Module._load;
const state = { role: "AUDITOR", asset: null, photo: null, updates: [] };
const prisma = {
  asset: { findUnique: async () => state.asset, update: async (args) => { state.updates.push(args); return { ...state.asset, ...args.data }; } },
  assetPhoto: { findMany: async () => [], findUnique: async () => state.photo },
  assetHistory: { create: async () => ({}) },
  $transaction: async (callback) => callback(prisma),
};

class TestNextResponse extends Response {
  static json(value, init) {
    return new TestNextResponse(JSON.stringify(value), { ...init, headers: { "content-type": "application/json", ...(init?.headers || {}) } });
  }
}

Module._load = function (request, parent, isMain) {
  if (request === "next/server") return { NextResponse: TestNextResponse };
  if (request === "@/lib/prisma") return { prisma };
  if (request === "@/lib/auth") return { getSession: async () => ({ role: state.role, name: "Test", employeeId: "employee-1" }) };
  if (request === "@/lib/permissions") return originalLoad.call(this, path.join(__dirname, "..", "src", "lib", "permissions.ts"), parent, isMain);
  if (request === "@/lib/storage") return { storageProvider: { get: async () => Buffer.from("photo") } };
  return originalLoad.call(this, request, parent, isMain);
};

let assetRoute, photosRoute, photoRoute;
try {
  assetRoute = require(path.join(__dirname, "..", "src", "app", "api", "assets", "[id]", "route.ts"));
  photosRoute = require(path.join(__dirname, "..", "src", "app", "api", "assets", "[id]", "photos", "route.ts"));
  photoRoute = require(path.join(__dirname, "..", "src", "app", "api", "assets", "[id]", "photos", "[photoId]", "route.ts"));
} finally {
  Module._load = originalLoad;
}

const asset = () => ({ id: "asset-1", assetTag: "OLD", companyId: "company-1", status: "AVAILABLE", purchaseDate: new Date("2020-01-01T00:00:00.000Z"), assignedEmployeeId: null });
const params = { params: { id: "asset-1", photoId: "photo-1" } };
const jsonRequest = (body) => new Request("http://localhost/api/assets/asset-1", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("asset detail denies roles without general asset view permission", async () => {
  state.role = "AUDITOR"; state.asset = asset();
  const response = await assetRoute.GET(new Request("http://localhost"), params);
  assert.equal(response.status, 403);
});

test("asset photo list denies roles without general asset view permission", async () => {
  state.role = "AUDITOR"; state.asset = asset();
  const response = await photosRoute.GET(new Request("http://localhost"), params);
  assert.equal(response.status, 403);
});

test("asset photo file denies roles without general asset view permission", async () => {
  state.role = "AUDITOR"; state.asset = asset(); state.photo = { id: "photo-1", assetId: "asset-1", fileKey: "photo.webp" };
  const response = await photoRoute.GET(new Request("http://localhost"), params);
  assert.equal(response.status, 403);
});

for (const [field, value] of [["assetTag", "NEW-TAG"], ["companyId", "company-2"], ["status", "IN_USE"], ["assignedEmployeeId", "employee-2"]]) {
  test(`IT admin asset update persists ${field}`, async () => {
    state.role = "IT_ADMIN"; state.asset = asset(); state.updates = [];
    const response = await assetRoute.PUT(jsonRequest({ [field]: value }), params);
    assert.equal(response.status, 200);
    assert.equal(state.updates[0]?.data[field], value);
  });
}

test("Finance asset update persists purchaseDate", async () => {
  state.role = "FINANCE"; state.asset = asset(); state.updates = [];
  const value = "2024-06-15";
  const response = await assetRoute.PUT(jsonRequest({ purchaseDate: value }), params);
  assert.equal(response.status, 200);
  assert.equal(new Date(state.updates[0]?.data.purchaseDate).toISOString().slice(0, 10), value);
});
