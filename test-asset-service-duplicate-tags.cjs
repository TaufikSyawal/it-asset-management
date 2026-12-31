const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  module: "CommonJS",
  moduleResolution: "Node",
});
require("ts-node/register/transpile-only");

let activeSupabase;
const supabaseModule = {
  get supabase() {
    return activeSupabase;
  },
  isSupabaseConfigured: () => true,
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@/lib/supabase") {
    return supabaseModule;
  }
  return originalLoad.call(this, request, parent, isMain);
};

let createAsset;
try {
  ({ createAsset } = require(path.join(__dirname, "src", "services", "assetService.ts")));
} finally {
  Module._load = originalLoad;
}

function createSupabaseMock({ existingAsset = null, duplicateCheckError = null, duplicateFlagError = null } = {}) {
  const calls = [];

  function resolveQuery(query, terminal) {
    const { table, operation, values, filters } = query;

    if (table === "assets" && operation === "select" && terminal === "maybeSingle") {
      return { data: existingAsset, error: duplicateCheckError };
    }

    if (table === "assets" && operation === "update") {
      return { data: null, error: duplicateFlagError };
    }

    if (table === "assets" && operation === "insert") {
      return { data: { id: values.id }, error: null };
    }

    if (table === "assets_view" && terminal === "single") {
      return {
        data: {
          id: filters.find(([column]) => column === "id")[1],
          asset_tag: "TAG-1",
          asset_name: "Test asset",
          company_id: "company-1",
          category: "LAPTOP",
          model: "Model",
          cpu: "CPU",
          ram: "16GB",
          status: "AVAILABLE",
          physical_condition: "GOOD",
          location: "Office",
          is_archived: false,
          photos: [],
          assignments: [],
          historyLogs: [],
        },
        error: null,
      };
    }

    return { data: null, error: null };
  }

  function makeQuery(table) {
    const query = { table, operation: "select", values: null, filters: [], limit: null };
    calls.push(query);

    const builder = {
      select(columns) {
        query.columns = columns;
        return builder;
      },
      insert(values) {
        query.operation = "insert";
        query.values = values;
        return builder;
      },
      update(values) {
        query.operation = "update";
        query.values = values;
        return builder;
      },
      eq(column, value) {
        query.filters.push([column, value]);
        return builder;
      },
      limit(value) {
        query.limit = value;
        return builder;
      },
      maybeSingle() {
        return Promise.resolve(resolveQuery(query, "maybeSingle"));
      },
      single() {
        return Promise.resolve(resolveQuery(query, "single"));
      },
      then(resolve, reject) {
        return Promise.resolve(resolveQuery(query, "then")).then(resolve, reject);
      },
    };

    return builder;
  }

  return {
    calls,
    client: { from: makeQuery },
  };
}

function validPayload(assetTag) {
  return {
    assetTag,
    assetName: "Test asset",
    companyId: "company-1",
    category: "LAPTOP",
    model: "Model",
    cpu: "CPU",
    ram: "16GB",
    location: "Office",
  };
}

test("flags the existing active asset and the new asset when a tag already exists", async () => {
  const mock = createSupabaseMock({ existingAsset: { id: "existing-asset" } });
  activeSupabase = mock.client;

  const result = await createAsset(validPayload("  TAG-1  "));

  const lookup = mock.calls[0];
  const flagExisting = mock.calls[1];
  const insertNew = mock.calls.find((call) => call.table === "assets" && call.operation === "insert");

  assert.equal(result.error, null);
  assert.deepEqual(lookup.filters, [
    ["asset_tag", "TAG-1"],
    ["is_archived", false],
  ]);
  assert.equal(lookup.limit, 1);
  assert.equal(flagExisting.operation, "update");
  assert.equal(flagExisting.values.is_duplicate_tag, true);
  assert.deepEqual(flagExisting.filters, [["id", "existing-asset"]]);
  assert.equal(insertNew.values.asset_tag, "TAG-1");
  assert.equal(insertNew.values.is_duplicate_tag, true);
});

test("leaves a new asset unflagged when no active matching tag exists", async () => {
  const mock = createSupabaseMock();
  activeSupabase = mock.client;

  const result = await createAsset(validPayload("TAG-2"));
  const insertNew = mock.calls.find((call) => call.table === "assets" && call.operation === "insert");

  assert.equal(result.error, null);
  assert.equal(insertNew.values.is_duplicate_tag, false);
  assert.equal(mock.calls.some((call) => call.operation === "update"), false);
});

test("does not create an asset when the duplicate lookup fails", async () => {
  const mock = createSupabaseMock({
    duplicateCheckError: { message: "lookup failed" },
  });
  activeSupabase = mock.client;

  const result = await createAsset(validPayload("TAG-3"));

  assert.equal(result.asset, null);
  assert.equal(result.error, "lookup failed");
  assert.equal(mock.calls.some((call) => call.operation === "insert"), false);
});

test("does not create an asset when the existing duplicate cannot be flagged", async () => {
  const mock = createSupabaseMock({
    existingAsset: { id: "existing-asset" },
    duplicateFlagError: { message: "update failed" },
  });
  activeSupabase = mock.client;

  const result = await createAsset(validPayload("TAG-4"));

  assert.equal(result.asset, null);
  assert.equal(result.error, "update failed");
  assert.equal(mock.calls.some((call) => call.operation === "insert"), false);
});
