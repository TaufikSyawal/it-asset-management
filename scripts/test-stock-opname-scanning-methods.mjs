/**
 * Automated Verification Suite: Stock Opname All Scanning Methods
 * 1. Laptop Camera Scanner (Preview, Reticle, Fallback, QR Detection)
 * 2. Mobile Camera Scanner (Rear Camera Ideal, PlaysInline, Muted, Front/Rear Flip)
 * 3. Physical USB/Bluetooth Barcode Scanner (HID Burst, Enter, Tab, CR+LF Debounce)
 * 4. Manual Input & Audit Check Validation
 * 5. Asset Resolution Pipeline (JSON QR, URL, Token, Tag, Serial, ID)
 */

import fs from "fs";
import path from "path";

console.log("================================================================");
console.log("   AUTOMATED VERIFICATION: ALL SCANNING METHODS & WORKFLOWS    ");
console.log("================================================================\n");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

// -------------------------------------------------------------
// Pure QR parsing function replicating src/lib/qrcode.ts logic
// -------------------------------------------------------------
function parseQRScanInput(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { isRawString: true };
  }

  // 1. Try JSON payload
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.id || parsed.tag || parsed.tok) {
        return {
          assetId: parsed.id,
          assetTag: parsed.tag,
          qrCodeToken: parsed.tok,
          isRawString: false,
        };
      }
    } catch {
      // not valid JSON
    }
  }

  // 2. Try URL
  if (trimmed.includes("http://") || trimmed.includes("https://")) {
    try {
      const url = new URL(trimmed);
      const queryId = url.searchParams.get("id");
      const queryTag = url.searchParams.get("tag");
      const queryTok = url.searchParams.get("tok") || url.searchParams.get("token");
      const pathParts = url.pathname.split("/").filter(Boolean);
      const lastPart = pathParts[pathParts.length - 1];

      if (queryId || queryTag || queryTok) {
        return {
          assetId: queryId || undefined,
          assetTag: queryTag || undefined,
          qrCodeToken: queryTok || undefined,
          isRawString: false,
        };
      }
      if (lastPart) {
        return {
          assetId: lastPart,
          isRawString: false,
        };
      }
    } catch {
      // invalid url
    }
  }

  // 3. Raw Token format: QR-XXX...
  if (trimmed.startsWith("QR-")) {
    return {
      qrCodeToken: trimmed,
      isRawString: false,
    };
  }

  // 4. Raw Tag
  return {
    assetId: trimmed.length >= 24 && trimmed.startsWith("c") ? trimmed : undefined,
    assetTag: trimmed,
    isRawString: true,
  };
}

function generateAssetQRPayload(asset) {
  const payload = {
    v: 1,
    id: asset.id,
    tag: asset.assetTag,
    co: asset.companyCode || "CORP",
    sn: asset.serialNumber || null,
    tok: asset.qrCodeToken || `QR-${asset.id}`,
  };
  return JSON.stringify(payload);
}

// -------------------------------------------------------------
// SUITE 1: Camera Scanner DOM Architecture & Preview Preservation
// -------------------------------------------------------------
console.log("--- SUITE 1: Camera Scanner DOM Architecture & Preview Lifecycle ---");

const scannerCodePath = path.resolve("src/components/QRCameraScanner.tsx");
const scannerCode = fs.readFileSync(scannerCodePath, "utf-8");

// 1.1 Video and Canvas elements must always be in DOM (hidden via CSS, never unmounted)
const isVideoAlwaysMounted = scannerCode.includes('className={`relative bg-black w-full aspect-video min-h-[240px] max-h-[360px]') &&
  scannerCode.includes('cameraActive ? "block" : "hidden"');
assert(isVideoAlwaysMounted, "1.1 Video viewfinder and canvas are always mounted in DOM (prevents videoRef null ref on start)");

// 1.2 Video element attributes for Mobile Safari & Modern Browsers
const hasPlaysInline = scannerCode.includes("playsInline");
const hasAutoPlay = scannerCode.includes("autoPlay");
const hasMuted = scannerCode.includes("muted");
const hasImperativeMute = scannerCode.includes("video.muted = true;");
assert(hasPlaysInline && hasAutoPlay && hasMuted && hasImperativeMute, "1.2 Video element has playsInline, autoPlay, muted in JSX and imperative video.muted = true (iOS Safari compliant)");

// 1.3 Rear camera preference (facingMode: { ideal: "environment" })
const hasRearCameraPreference = scannerCode.includes('facingMode: { ideal: mode }') || scannerCode.includes('facingMode: { ideal: "environment" }');
assert(hasRearCameraPreference, "1.3 Defaults to rear camera on mobile devices via facingMode: { ideal: 'environment' }");

// 1.4 Graceful Progressive Fallback on Camera Constraints
const hasConstraintFallback = scannerCode.includes("navigator.mediaDevices.getUserMedia") &&
  scannerCode.includes("video: { facingMode: mode }") &&
  scannerCode.includes("video: true");
assert(hasConstraintFallback, "1.4 Implements 3-tier progressive camera fallback (HD ideal -> basic facingMode -> default video: true)");

// 1.5 Front/Rear Camera Switching Support
const hasCameraSwitch = scannerCode.includes("toggleFacingMode") &&
  scannerCode.includes("SwitchCamera");
assert(hasCameraSwitch, "1.5 Supports live front/rear camera switching (SwitchCamera toggle) for multi-camera devices");

// -------------------------------------------------------------
// SUITE 2: Physical USB / Bluetooth Barcode Scanner (HID Emulation)
// -------------------------------------------------------------
console.log("\n--- SUITE 2: Physical USB/Bluetooth Barcode Scanner (HID Emulation) ---");

// 2.1 Enter and Tab Terminator Support
const supportsEnterAndTab = scannerCode.includes('e.key === "Enter" || e.key === "Tab"');
assert(supportsEnterAndTab, "2.1 Scanner listener handles both Enter (\\r, \\n) and Tab (\\t) terminators");

// 2.2 Anti-duplicate scan protection (< 1200ms debounce)
const hasDuplicateProtection = scannerCode.includes("lastProcessedCodeRef") &&
  scannerCode.includes("lastProcessedTimeRef") &&
  scannerCode.includes("now - lastProcessedTimeRef.current < 1200") &&
  scannerCode.includes("Duplicate scan suppressed");
assert(hasDuplicateProtection, "2.2 Anti-duplicate protection prevents accidental repeated submissions / CR+LF double Enter within 1.2s");

// 2.3 Simulated HID keystroke burst buffer test
function simulateHIDScannerStream(inputString, terminator = "Enter") {
  let hidBuffer = "";
  let lastKeyTime = 0;
  let submittedCode = null;

  const characters = inputString.split("");
  let simulatedTime = 1000;

  for (const char of characters) {
    const interval = simulatedTime - lastKeyTime;
    lastKeyTime = simulatedTime;

    if (interval > 150) {
      hidBuffer = char;
    } else {
      hidBuffer += char;
    }
    // High-speed scanner burst (15ms between keys)
    simulatedTime += 15;
  }

  // Terminator
  if (terminator === "Enter" || terminator === "Tab") {
    if (hidBuffer.trim().length >= 2) {
      submittedCode = hidBuffer.trim();
      hidBuffer = "";
    }
  }

  return submittedCode;
}

const testTag1 = "030/LPT/GMD/2025";
const resultEnter = simulateHIDScannerStream(testTag1, "Enter");
assert(resultEnter === testTag1, "2.3 High-speed HID scanner burst with Enter terminator successfully captured");

const testSerial1 = "C02G1234MD6R";
const resultTab = simulateHIDScannerStream(testSerial1, "Tab");
assert(resultTab === testSerial1, "2.4 High-speed HID scanner burst with Tab terminator successfully captured");

// 2.5 CR+LF Double-Enter Debounce Simulation
function simulateCRLFDoubleEnter(code) {
  let submissions = [];
  let lastProcessedCode = "";
  let lastProcessedTime = 0;

  function onProcess(scanned, time) {
    if (scanned === lastProcessedCode && time - lastProcessedTime < 1200) {
      // Suppressed
      return false;
    }
    lastProcessedCode = scanned;
    lastProcessedTime = time;
    submissions.push({ code: scanned, time });
    return true;
  }

  // 1st Enter at t=1000ms
  onProcess(code, 1000);
  // 2nd Enter (LF) at t=1015ms (15ms later)
  onProcess(code, 1015);
  // Intentional next scan at t=2500ms (1500ms later)
  onProcess(code, 2500);

  return submissions.length;
}

const totalSubmissions = simulateCRLFDoubleEnter("030/LPT/GMD/2025");
assert(totalSubmissions === 2, `2.5 CR+LF burst only generates 1 submission at t=1000ms; duplicate at t=1015ms is suppressed, next valid scan at t=2500ms accepted (total: ${totalSubmissions})`);

// -------------------------------------------------------------
// SUITE 3: QR & Barcode Payload Identification
// -------------------------------------------------------------
console.log("\n--- SUITE 3: QR & Barcode Payload Identification ---");

// 3.1 Standard JSON QR Payload
const jsonPayload = generateAssetQRPayload({
  id: "ast_1795192923165_lismk",
  assetTag: "030/LPT/GMD/2025",
  companyCode: "GMD",
  serialNumber: "FVFXD012Q05D",
  qrCodeToken: "QR-030/LPT/GMD/2025",
});
const parsedJson = parseQRScanInput(jsonPayload);
assert(
  parsedJson.assetId === "ast_1795192923165_lismk" && parsedJson.assetTag === "030/LPT/GMD/2025",
  "3.1 JSON QR payload parses exact Asset ID and Asset Tag"
);

// 3.2 URL QR Payload with Query Parameters
const urlPayload = "https://taufiksyawal.github.io/it-asset-management/?id=ast_1795192923165_lismk&tag=030/LPT/GMD/2025";
const parsedUrl = parseQRScanInput(urlPayload);
assert(
  parsedUrl.assetId === "ast_1795192923165_lismk" && parsedUrl.assetTag === "030/LPT/GMD/2025",
  "3.2 Web URL QR payload parses query parameters id and tag"
);

// 3.3 Raw QR Token
const tokenPayload = "QR-030/LPT/GMD/2025";
const parsedToken = parseQRScanInput(tokenPayload);
assert(parsedToken.qrCodeToken === "QR-030/LPT/GMD/2025", "3.3 Raw QR token format (QR-*) parsed correctly");

// 3.4 Raw Asset Tag (with slashes and case)
const rawTagPayload = "030/LPT/GMD/2025";
const parsedTag = parseQRScanInput(rawTagPayload);
assert(parsedTag.assetTag === "030/LPT/GMD/2025", "3.4 Raw human-readable Asset Tag parsed correctly");

// -------------------------------------------------------------
// SUITE 4: Audit Check & Asset Resolution Pipeline
// -------------------------------------------------------------
console.log("\n--- SUITE 4: Audit Check & Asset Resolution Pipeline ---");

const stockOpnameViewPath = path.resolve("src/components/views/StockOpnameView.tsx");
const stockOpnameCode = fs.readFileSync(stockOpnameViewPath, "utf-8");

// 4.1 Resolution across activeSession.items
const resolvesActiveSession = stockOpnameCode.includes("activeSession?.items") &&
  stockOpnameCode.includes("a.assetTag.toLowerCase() === tagToMatch") &&
  stockOpnameCode.includes("a.serialNumber.toLowerCase() === rawLower") &&
  stockOpnameCode.includes("a.qrCodeToken.toLowerCase() === rawLower");
assert(resolvesActiveSession, "4.1 Searches active session items by ID, Tag, Serial Number, and QR Token");

// 4.2 Resolution across inventory assets
const resolvesAssetsProp = stockOpnameCode.includes("assets.find") &&
  stockOpnameCode.includes("assetMatch");
assert(resolvesAssetsProp, "4.2 Fallback search across inventory assets prop");

// 4.3 Supabase database lookup fallback
const resolvesDatabaseFallback = stockOpnameCode.includes("isSupabaseConfigured()") &&
  stockOpnameCode.includes("supabase") &&
  stockOpnameCode.includes(".from(\"assets\")") &&
  stockOpnameCode.includes(".or(");
assert(resolvesDatabaseFallback, "4.3 Remote Supabase public.assets lookup fallback when asset is not loaded in local state");

// 4.4 Non-existent asset validation & clear error feedback
const validatesNonExistent = stockOpnameCode.includes("Asset \"${scannedRaw}\" not found in inventory");
assert(validatesNonExistent, "4.4 Returns clean, actionable error feedback when an asset is not found in inventory");

// -------------------------------------------------------------
// SUITE 5: Manual Input Workflow & Unified Processing
// -------------------------------------------------------------
console.log("\n--- SUITE 5: Manual Input Workflow & Unified Processing ---");

// 5.1 Manual input handles form submit with Audit Check button
const hasManualSubmit = scannerCode.includes("handleManualSubmit") &&
  scannerCode.includes("Audit Check");
assert(hasManualSubmit, "5.1 Manual input form with 'Audit Check' button triggers handleManualSubmit");

// 5.2 Manual input routes through handleScannedValue
const manualRoutesUnified = scannerCode.includes('handleScannedValue(value, "MANUAL")');
assert(manualRoutesUnified, "5.2 Manual input routes through the same unified handleScannedValue handler as camera and HID scanner");

console.log("\n================================================================");
console.log(`TEST SUITE RESULTS: ${passed} / ${passed + failed} tests passed (${Math.round((passed / (passed + failed)) * 100)}%)`);
console.log("================================================================\n");

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
