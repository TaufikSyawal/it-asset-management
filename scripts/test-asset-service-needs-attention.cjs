const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");

process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
  module: "CommonJS",
  moduleResolution: "Node",
});
require("ts-node/register/transpile-only");

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@/lib/supabase") {
    return {
      supabase: {},
      isSupabaseConfigured: () => false,
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

let getAssets;
try {
  ({ getAssets } = require(path.join(__dirname, "..", "src", "services", "assetService.ts")));
} finally {
  Module._load = originalLoad;
}

async function requestAssets(needsAttention) {
  const originalFetch = global.fetch;
  let requestUrl;

  global.fetch = async (url) => {
    requestUrl = new URL(String(url), "http://localhost");
    return {
      ok: true,
      json: async () => ({
        assets: [],
        total: 0,
        page: 1,
        totalPages: 1,
        stats: {},
      }),
    };
  };

  try {
    await getAssets({ needsAttention });
  } finally {
    global.fetch = originalFetch;
  }

  return requestUrl;
}

test("passes needsAttention=true through to the HTTP fallback", async () => {
  const requestUrl = await requestAssets(true);

  assert.equal(requestUrl.pathname, "/api/assets");
  assert.equal(requestUrl.searchParams.get("needsAttention"), "true");
});

test("omits needsAttention from the HTTP fallback when the filter is disabled", async () => {
  const requestUrl = await requestAssets(false);

  assert.equal(requestUrl.searchParams.has("needsAttention"), false);
});
