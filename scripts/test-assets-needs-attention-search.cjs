const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

test("Prisma assets route combines attention and search OR groups with AND", () => {
  const routePath = path.join(__dirname, "..", "src", "app", "api", "assets", "route.ts");
  const source = fs.readFileSync(routePath, "utf8");

  assert.match(source, /const whereAnd:\s*any\[\]\s*= \[\]/);
  assert.match(source, /whereAnd\.push\(\{\s*OR:/);
  assert.match(source, /where\.AND\s*= whereAnd/);
  assert.doesNotMatch(source, /where\.OR\s*=\s*\[\s*\{\s*isDuplicateTag/);
  assert.doesNotMatch(source, /where\.OR\s*=\s*\[\s*\{\s*assetTag/);
});
