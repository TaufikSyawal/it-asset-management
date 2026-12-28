import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  module: "CommonJS",
  moduleResolution: "Node",
});

const require = createRequire(import.meta.url);
require("ts-node/register/transpile-only");

const Module = require("node:module");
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

let getAuditLogs;
try {
  const servicePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "src",
    "services",
    "assetService.ts"
  );
  ({ getAuditLogs } = require(servicePath));
} finally {
  Module._load = originalLoad;
}

function createSupabaseMock(data) {
  const queryDetails = {
    table: null,
    selection: "",
    filters: [],
    limit: null,
  };

  const builder = {
    select(selection) {
      queryDetails.selection = selection;
      return builder;
    },
    eq(column, value) {
      queryDetails.filters.push([column, value]);
      return builder;
    },
    order() {
      return builder;
    },
    limit(value) {
      queryDetails.limit = value;
      return builder;
    },
    then(resolve, reject) {
      return Promise.resolve({ data, error: null }).then(resolve, reject);
    },
  };

  return {
    queryDetails,
    client: {
      from(table) {
        queryDetails.table = table;
        return builder;
      },
    },
  };
}

test("filters audit logs to the requested company", async () => {
  const rows = [{ id: "history-1", asset_id: "asset-1" }];
  const mock = createSupabaseMock(rows);
  activeSupabase = mock.client;

  const result = await getAuditLogs({ companyId: "company-1", limit: 25 });

  assert.deepEqual(result, rows);
  assert.equal(mock.queryDetails.table, "asset_histories");
  assert.match(mock.queryDetails.selection, /asset:assets!inner/);
  assert.deepEqual(mock.queryDetails.filters, [["asset.company_id", "company-1"]]);
  assert.equal(mock.queryDetails.limit, 25);
});

test("does not apply an inner company filter for all companies", async () => {
  const mock = createSupabaseMock([]);
  activeSupabase = mock.client;

  await getAuditLogs({ companyId: "ALL" });

  assert.match(mock.queryDetails.selection, /asset:assets\s*\(/);
  assert.doesNotMatch(mock.queryDetails.selection, /asset:assets!inner/);
  assert.deepEqual(mock.queryDetails.filters, []);
});
