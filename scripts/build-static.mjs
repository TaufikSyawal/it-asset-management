import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const apiDir = path.resolve("src/app/api");
const tempDir = path.resolve("src/app/_api");

let moved = false;
let restored = false;

function restoreApiDir() {
  if (restored) return;
  restored = true;
  if (moved && fs.existsSync(tempDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(tempDir, apiDir);
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    restoreApiDir();
    process.exit(1);
  });
}
process.on("exit", restoreApiDir);

try {
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, tempDir);
    moved = true;
  }

  console.log("Building static export for GitHub Pages...");
  execSync("npx next build", {
    stdio: "inherit",
    env: {
      ...process.env,
      STATIC_EXPORT: "true",
    },
  });
  console.log("Static export build completed successfully! Output generated in out/");
} finally {
  restoreApiDir();
}
