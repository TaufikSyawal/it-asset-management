import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  module: "CommonJS",
  moduleResolution: "Node",
});
require("ts-node/register/transpile-only");

const Module = require("node:module");
const originalLoad = Module._load;

class TestNextResponse extends Response {
  static json(value, init) {
    return new TestNextResponse(JSON.stringify(value), {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers || {}) },
    });
  }
}

const state = {
  role: "IT_ADMIN",
  asset: null,
  photos: [],
  histories: [],
  storage: new Map(),
  saveCalls: [],
  deleteCalls: [],
  failSaveAtCall: null,
  failDeleteAttempts: new Map(),
  failDbInTransaction: null,
};

function resetState() {
  state.role = "IT_ADMIN";
  state.asset = { id: "asset-1", assignedEmployeeId: null, photos: [] };
  state.photos = [];
  state.histories = [];
  state.storage = new Map();
  state.saveCalls = [];
  state.deleteCalls = [];
  state.failSaveAtCall = null;
  state.failDeleteAttempts = new Map();
  state.failDbInTransaction = null;
}

function createTxClient(snapshot) {
  let createCount = 0;
  return {
    assetPhoto: {
      updateMany: async ({ where, data }) => {
        for (const p of snapshot.photos) {
          if (p.assetId === where.assetId) {
            Object.assign(p, data);
          }
        }
      },
      create: async ({ data }) => {
        createCount++;
        if (state.failDbInTransaction === "create_always" || state.failDbInTransaction === `create_${createCount}`) {
          throw new Error("Simulated DB photo create failure");
        }
        const now = new Date();
        const record = {
          id: `photo-${snapshot.photos.length + 1}`,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        snapshot.photos.push(record);
        return record;
      },
      delete: async ({ where }) => {
        if (state.failDbInTransaction === "delete") {
          throw new Error("Simulated DB photo delete failure");
        }
        const idx = snapshot.photos.findIndex((p) => p.id === where.id);
        if (idx === -1) throw new Error("Photo not found");
        const [removed] = snapshot.photos.splice(idx, 1);
        return removed;
      },
      findFirst: async ({ where }) => {
        const matches = snapshot.photos
          .filter((p) => p.assetId === where.assetId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return matches[0] || null;
      },
      update: async ({ where, data }) => {
        const target = snapshot.photos.find((p) => p.id === where.id);
        if (!target) throw new Error("Photo not found");
        Object.assign(target, data, { updatedAt: new Date() });
        return target;
      },
    },
    assetHistory: {
      create: async ({ data }) => {
        const entry = { id: `hist-${snapshot.histories.length + 1}`, ...data, createdAt: new Date() };
        snapshot.histories.push(entry);
        return entry;
      },
    },
  };
}

const prismaMock = {
  asset: {
    findUnique: async ({ where }) => {
      if (!state.asset || state.asset.id !== where.id) return null;
      return {
        ...state.asset,
        photos: state.photos.filter((p) => p.assetId === where.id),
      };
    },
  },
  assetPhoto: {
    findUnique: async ({ where }) => state.photos.find((p) => p.id === where.id) || null,
    findMany: async ({ where }) => state.photos.filter((p) => p.assetId === where.assetId),
  },
  $transaction: async (callback) => {
    const snapshot = {
      photos: state.photos.map((p) => ({ ...p })),
      histories: state.histories.map((h) => ({ ...h })),
    };
    const tx = createTxClient(snapshot);
    const result = await callback(tx);
    state.photos = snapshot.photos;
    state.histories = snapshot.histories;
    return result;
  },
};

const storageProviderMock = {
  save: async (key, buffer) => {
    state.saveCalls.push(key);
    if (state.failSaveAtCall !== null && state.saveCalls.length === state.failSaveAtCall) {
      throw new Error(`Simulated storage save failure for ${key}`);
    }
    state.storage.set(key, buffer);
  },
  get: async (key) => state.storage.get(key) || null,
  delete: async (key) => {
    state.deleteCalls.push(key);
    const remainingFailures = state.failDeleteAttempts.get(key) || 0;
    if (remainingFailures > 0) {
      state.failDeleteAttempts.set(key, remainingFailures - 1);
      throw new Error(`Simulated storage delete failure for ${key}`);
    }
    state.storage.delete(key);
  },
  exists: async (key) => state.storage.has(key),
};

const realStorageModule = require(path.join(__dirname, "..", "src", "lib", "storage.ts"));

Module._load = function (request, parent, isMain) {
  if (request === "next/server") return { NextResponse: TestNextResponse };
  if (request === "@/lib/prisma") return { prisma: prismaMock };
  if (request === "@/lib/auth") {
    return { getSession: async () => ({ role: state.role, name: "Test Admin", employeeId: "emp-1" }) };
  }
  if (request === "@/lib/permissions") {
    return originalLoad.call(this, path.join(__dirname, "..", "src", "lib", "permissions.ts"), parent, isMain);
  }
  if (request === "@/lib/storage") {
    let seq = 0;
    return {
      storageProvider: storageProviderMock,
      validateImageMagicBytes: realStorageModule.validateImageMagicBytes,
      processAndOptimizeImage: async (_buffer, assetId) => {
        seq++;
        return {
          fileKey: `photo_${assetId}_${seq}.webp`,
          thumbnailKey: `thumb_${assetId}_${seq}.webp`,
          mainBuffer: Buffer.from(`main-${seq}`),
          thumbBuffer: Buffer.from(`thumb-${seq}`),
          mimeType: "image/webp",
          fileSize: 1024,
          width: 800,
          height: 600,
        };
      },
      deleteStorageKeysWithRetry: (keys, maxAttempts = 3) =>
        realStorageModule.deleteStorageKeysWithRetry(keys, maxAttempts, storageProviderMock),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

let photosRoute;
let photoRoute;
try {
  photosRoute = require(path.join(__dirname, "..", "src", "app", "api", "assets", "[id]", "photos", "route.ts"));
  photoRoute = require(path.join(__dirname, "..", "src", "app", "api", "assets", "[id]", "photos", "[photoId]", "route.ts"));
} finally {
  Module._load = originalLoad;
}

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const INVALID_BYTES = Buffer.from("not-an-image-payload-123456");

function makeUploadRequest(entries) {
  const form = new FormData();
  for (const { field, bytes, name, type } of entries) {
    form.append(field, new Blob([bytes], { type }), name);
  }
  form.append("category", "MAIN_PHOTO");
  form.append("isPrimary", "true");
  return new Request("http://localhost/api/assets/asset-1/photos", {
    method: "POST",
    body: form,
  });
}

test("POST cleans up saved original and thumbnail when DB write fails", async () => {
  resetState();
  state.failDbInTransaction = "create_always";

  const req = makeUploadRequest([
    { field: "file", bytes: VALID_JPEG, name: "front.jpg", type: "image/jpeg" },
  ]);
  const res = await photosRoute.POST(req, { params: { id: "asset-1" } });

  assert.equal(res.status, 500);
  assert.equal(state.storage.size, 0);
  assert.equal(state.photos.length, 0);
  assert.equal(state.deleteCalls.length, 2);
});

test("POST cleans up already-saved files when a later storage save fails", async () => {
  resetState();
  state.failSaveAtCall = 2; // main succeeds, thumbnail fails

  const req = makeUploadRequest([
    { field: "file", bytes: VALID_JPEG, name: "front.jpg", type: "image/jpeg" },
  ]);
  const res = await photosRoute.POST(req, { params: { id: "asset-1" } });

  assert.equal(res.status, 500);
  assert.equal(state.storage.size, 0);
  assert.equal(state.photos.length, 0);
  assert.equal(state.deleteCalls.length, 1);
});

test("POST rejects multi-file upload before any storage or DB write when a later file is invalid", async () => {
  resetState();

  const req = makeUploadRequest([
    { field: "files", bytes: VALID_JPEG, name: "valid.jpg", type: "image/jpeg" },
    { field: "files", bytes: INVALID_BYTES, name: "bad.jpg", type: "image/jpeg" },
  ]);
  const res = await photosRoute.POST(req, { params: { id: "asset-1" } });

  assert.equal(res.status, 400);
  assert.equal(state.saveCalls.length, 0);
  assert.equal(state.storage.size, 0);
  assert.equal(state.photos.length, 0);
  assert.equal(state.histories.length, 0);
});

test("POST rolls back all stored files and DB rows when a later file fails during DB transaction", async () => {
  resetState();
  state.failDbInTransaction = "create_2";

  const req = makeUploadRequest([
    { field: "files", bytes: VALID_JPEG, name: "one.jpg", type: "image/jpeg" },
    { field: "files", bytes: VALID_JPEG, name: "two.jpg", type: "image/jpeg" },
  ]);
  const res = await photosRoute.POST(req, { params: { id: "asset-1" } });

  assert.equal(res.status, 500);
  assert.equal(state.storage.size, 0);
  assert.equal(state.photos.length, 0);
  assert.equal(state.histories.length, 0);
  assert.equal(state.deleteCalls.length, 4);
});

test("POST stages and commits multi-file upload atomically", async () => {
  resetState();

  const req = makeUploadRequest([
    { field: "files", bytes: VALID_JPEG, name: "one.jpg", type: "image/jpeg" },
    { field: "files", bytes: VALID_JPEG, name: "two.jpg", type: "image/jpeg" },
  ]);
  const res = await photosRoute.POST(req, { params: { id: "asset-1" } });
  const body = await res.json();

  assert.equal(res.status, 201);
  assert.equal(body.photos.length, 2);
  assert.equal(body.photos[0].isPrimary, true);
  assert.equal(body.photos[1].isPrimary, false);
  assert.equal(state.storage.size, 4);
  assert.equal(state.photos.length, 2);
  assert.equal(state.histories.length, 2);
});

test("DELETE keeps stored files intact when DB delete fails", async () => {
  resetState();
  state.photos.push({
    id: "photo-1",
    assetId: "asset-1",
    category: "MAIN_PHOTO",
    fileKey: "photo_asset-1_1.webp",
    thumbnailKey: "thumb_asset-1_1.webp",
    originalFilename: "front.jpg",
    isPrimary: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  state.storage.set("photo_asset-1_1.webp", Buffer.from("main"));
  state.storage.set("thumb_asset-1_1.webp", Buffer.from("thumb"));
  state.failDbInTransaction = "delete";

  const res = await photoRoute.DELETE(new Request("http://localhost", { method: "DELETE" }), {
    params: { id: "asset-1", photoId: "photo-1" },
  });

  assert.equal(res.status, 500);
  assert.equal(state.deleteCalls.length, 0);
  assert.equal(state.storage.has("photo_asset-1_1.webp"), true);
  assert.equal(state.storage.has("thumb_asset-1_1.webp"), true);
  assert.equal(state.photos.length, 1);
});

test("DELETE commits DB state first and retries transient storage deletion errors", async () => {
  resetState();
  state.photos.push(
    {
      id: "photo-1",
      assetId: "asset-1",
      category: "MAIN_PHOTO",
      fileKey: "photo_asset-1_1.webp",
      thumbnailKey: "thumb_asset-1_1.webp",
      originalFilename: "front.jpg",
      isPrimary: true,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    },
    {
      id: "photo-2",
      assetId: "asset-1",
      category: "SERIAL_NUMBER",
      fileKey: "photo_asset-1_2.webp",
      thumbnailKey: "thumb_asset-1_2.webp",
      originalFilename: "serial.jpg",
      isPrimary: false,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    }
  );
  state.storage.set("photo_asset-1_1.webp", Buffer.from("main-1"));
  state.storage.set("thumb_asset-1_1.webp", Buffer.from("thumb-1"));
  state.storage.set("photo_asset-1_2.webp", Buffer.from("main-2"));
  state.storage.set("thumb_asset-1_2.webp", Buffer.from("thumb-2"));
  state.failDeleteAttempts.set("photo_asset-1_1.webp", 1);

  const res = await photoRoute.DELETE(new Request("http://localhost", { method: "DELETE" }), {
    params: { id: "asset-1", photoId: "photo-1" },
  });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.storageCleanupPending, undefined);
  assert.equal(state.photos.length, 1);
  assert.equal(state.photos[0].id, "photo-2");
  assert.equal(state.photos[0].isPrimary, true);
  assert.equal(state.storage.has("photo_asset-1_1.webp"), false);
  assert.equal(state.storage.has("thumb_asset-1_1.webp"), false);
  assert.equal(state.storage.has("photo_asset-1_2.webp"), true);
});

test("DELETE reports pending cleanup if storage deletion fails after retries and stays idempotent", async () => {
  resetState();
  state.photos.push({
    id: "photo-1",
    assetId: "asset-1",
    category: "MAIN_PHOTO",
    fileKey: "photo_asset-1_1.webp",
    thumbnailKey: "thumb_asset-1_1.webp",
    originalFilename: "front.jpg",
    isPrimary: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  state.storage.set("photo_asset-1_1.webp", Buffer.from("main"));
  state.storage.set("thumb_asset-1_1.webp", Buffer.from("thumb"));
  state.failDeleteAttempts.set("photo_asset-1_1.webp", 10);

  const res = await photoRoute.DELETE(new Request("http://localhost", { method: "DELETE" }), {
    params: { id: "asset-1", photoId: "photo-1" },
  });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.deepEqual(body.storageCleanupPending, ["photo_asset-1_1.webp"]);
  assert.equal(state.photos.length, 0);
  assert.equal(state.storage.has("thumb_asset-1_1.webp"), false);

  const retryRes = await photoRoute.DELETE(new Request("http://localhost", { method: "DELETE" }), {
    params: { id: "asset-1", photoId: "photo-1" },
  });
  assert.equal(retryRes.status, 404);
});
