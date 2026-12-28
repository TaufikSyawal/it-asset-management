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

let getAssets;
try {
  ({ getAssets } = require(path.join(__dirname, "..", "src", "services", "assetService.ts")));
} finally {
  Module._load = originalLoad;
}

function createFailingSupabase() {
  return {
    from() {
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        or() {
          return builder;
        },
        order() {
          return builder;
        },
        range() {
          return builder;
        },
        then(resolve, reject) {
          return Promise.resolve({
            data: null,
            count: null,
            error: { message: "Supabase query failed" },
          }).then(resolve, reject);
        },
      };

      return builder;
    },
  };
}

async function withFailedSupabaseAndFetch(fetchResponse, run) {
  activeSupabase = createFailingSupabase();
  const originalFetch = global.fetch;
  const originalWarn = console.warn;
  const originalError = console.error;
  let requestedUrl;

  global.fetch = async (url) => {
    requestedUrl = new URL(String(url), "http://localhost");
    return fetchResponse;
  };
  console.warn = () => {};
  console.error = () => {};

  try {
    return await run(() => getAssets({}), () => requestedUrl);
  } finally {
    global.fetch = originalFetch;
    console.warn = originalWarn;
    console.error = originalError;
  }
}

test("uses the API route when both Supabase asset queries fail", async () => {
  const response = {
    ok: true,
    status: 200,
    json: async () => ({
      assets: [{ id: "api-asset" }],
      total: 1,
      page: 1,
      totalPages: 1,
      stats: { total: 1 },
    }),
  };

  await withFailedSupabaseAndFetch(response, async (request, getRequestedUrl) => {
    const result = await request();

    assert.equal(getRequestedUrl().pathname, "/api/assets");
    assert.deepEqual(result.assets, [{ id: "api-asset" }]);
    assert.equal(result.total, 1);
  });
});

test("throws when Supabase and the API fallback both fail", async () => {
  const response = { ok: false, status: 503 };

  await withFailedSupabaseAndFetch(response, async (request) => {
    await assert.rejects(request(), /API asset fallback failed with status 503/);
  });
});
