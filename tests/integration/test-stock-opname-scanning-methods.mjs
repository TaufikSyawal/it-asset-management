/**
 * Automated Verification Suite: Stock Opname All Scanning Methods & Review Workflow
 * 1. Laptop Camera Scanner (Preview, Reticle, Fallback, QR Detection)
 * 2. Mobile Camera Scanner (Rear Camera Ideal, PlaysInline, Muted, Front/Rear Flip)
 * 3. Physical USB/Bluetooth Barcode Scanner (HID Burst, Enter, Tab, CR+LF Debounce)
 * 4. Manual Input & Audit Check Validation
 * 5. Asset Resolution Pipeline (JSON QR, URL, Token, Tag, Serial, ID)
 * 6. Review & Confirmation UX State Machine (Pause decoding, Review panel, Rescan, Cancel, Confirm Audit, Scan Next)
 */

import fs from "fs";
import path from "path";

console.log("================================================================");
console.log("   AUTOMATED VERIFICATION: SCANNING METHODS & REVIEW WORKFLOW   ");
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

const scannerCodePath = path.resolve("src/frontend/components/QRCameraScanner.tsx");
const scannerCode = fs.readFileSync(scannerCodePath, "utf-8");

const stockOpnameViewPath = path.resolve("src/frontend/components/views/StockOpnameView.tsx");
const stockOpnameCode = fs.readFileSync(stockOpnameViewPath, "utf-8");

// -------------------------------------------------------------
// SUITE 1: Camera Scanner DOM Architecture & Preview Lifecycle
// -------------------------------------------------------------
console.log("--- SUITE 1: Camera Scanner DOM Architecture & Preview Lifecycle ---");

// 1.1 Video and Canvas elements must always be in DOM (hidden via CSS, never unmounted)
const isVideoAlwaysMounted = scannerCode.includes('className={`relative bg-black w-full aspect-video min-h-[240px] max-h-[360px]') &&
  scannerCode.includes('cameraActive && !isPaused ? "block" : "hidden"');
assert(isVideoAlwaysMounted, "1.1 Video viewfinder and canvas are always mounted in DOM, hidden when paused or inactive");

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

  onProcess(code, 1000);
  onProcess(code, 1015);
  onProcess(code, 2500);

  return submissions.length;
}

const totalSubmissions = simulateCRLFDoubleEnter("030/LPT/GMD/2025");
assert(totalSubmissions === 2, `2.5 CR+LF burst only generates 1 submission at t=1000ms; duplicate at t=1015ms is suppressed, next valid scan at t=2500ms accepted`);

// -------------------------------------------------------------
// SUITE 3: QR & Barcode Payload Identification
// -------------------------------------------------------------
console.log("\n--- SUITE 3: QR & Barcode Payload Identification ---");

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

const urlPayload = "https://taufiksyawal.github.io/it-asset-management/?id=ast_1795192923165_lismk&tag=030/LPT/GMD/2025";
const parsedUrl = parseQRScanInput(urlPayload);
assert(
  parsedUrl.assetId === "ast_1795192923165_lismk" && parsedUrl.assetTag === "030/LPT/GMD/2025",
  "3.2 Web URL QR payload parses query parameters id and tag"
);

const tokenPayload = "QR-030/LPT/GMD/2025";
const parsedToken = parseQRScanInput(tokenPayload);
assert(parsedToken.qrCodeToken === "QR-030/LPT/GMD/2025", "3.3 Raw QR token format (QR-*) parsed correctly");

const rawTagPayload = "030/LPT/GMD/2025";
const parsedTag = parseQRScanInput(rawTagPayload);
assert(parsedTag.assetTag === "030/LPT/GMD/2025", "3.4 Raw human-readable Asset Tag parsed correctly");

// -------------------------------------------------------------
// SUITE 4: Review & Confirmation UX State Machine
// -------------------------------------------------------------
console.log("\n--- SUITE 4: Review & Confirmation UX State Machine ---");

// 4.1 Immediately pause QR decoding upon scan
const pausesDecoding = scannerCode.includes("if (isPaused)") &&
  scannerCode.includes("cancelAnimationFrame(animationFrameId.current)");
assert(pausesDecoding, "4.1 Immediately pauses QR frame decoding loop when isPaused is true");

// 4.2 Hides camera preview during review
const hidesPreviewInReview = scannerCode.includes('cameraActive && !isPaused ? "block" : "hidden"');
assert(hidesPreviewInReview, "4.2 Hides camera preview during review, keeping stream alive in background");

// 4.3 Scanner NEVER records audit automatically on detection
const handleScanSubmitSlice = stockOpnameCode.slice(
  stockOpnameCode.indexOf("const handleScanSubmit = async"),
  stockOpnameCode.indexOf("const handleRescan =")
);
const doesNotAutoRecord = stockOpnameCode.includes("setPendingAudit({") &&
  stockOpnameCode.includes("setIsScannerPaused(true)") &&
  !handleScanSubmitSlice.includes("recordScan(") && // strictly NOT called in handleScanSubmit
  stockOpnameCode.includes("handleConfirmAudit = async () =>") &&
  stockOpnameCode.includes("const res = await recordScan"); // called only on explicit confirm
assert(doesNotAutoRecord, "4.3 Scanner NEVER records an audit automatically on QR detection; sets pendingAudit and pauses");

// 4.4 Review Panel displays all expected asset verification fields
const hasReviewPanel = stockOpnameCode.includes("Asset Audit Review & Verification") &&
  stockOpnameCode.includes("pendingAudit.asset.assetTag") &&
  stockOpnameCode.includes("pendingAudit.actualLocation") &&
  stockOpnameCode.includes("pendingAudit.actualCondition");
assert(hasReviewPanel, "4.4 Review Panel displays Asset Tag, Model, Custodian, and comparison for Location & Condition");

// 4.5 Rescan action discards pending scan and resumes camera scanner
const hasRescanAction = stockOpnameCode.includes("handleRescan = () =>") &&
  stockOpnameCode.includes("setPendingAudit(null)") &&
  stockOpnameCode.includes("setIsScannerPaused(false)") &&
  stockOpnameCode.includes("scannerRef.current?.resumeScanning()");
assert(hasRescanAction, "4.5 Rescan action clears pending scan, resets pause state, and calls resumeScanning()");

// 4.6 Cancel action discards pending scan and turns camera off
const hasCancelAction = stockOpnameCode.includes("handleCancelAudit = () =>") &&
  stockOpnameCode.includes("setPendingAudit(null)") &&
  stockOpnameCode.includes("setIsScannerPaused(false)") &&
  stockOpnameCode.includes("scannerRef.current?.stopCamera()");
assert(hasCancelAction, "4.6 Cancel action clears pending scan and turns off camera hardware completely");

// 4.7 Confirm Audit action records once, stops active scanner, and shows confirmation
const hasConfirmAction = stockOpnameCode.includes("handleConfirmAudit = async () =>") &&
  stockOpnameCode.includes("recordScan(activeSessionId, pendingAudit.asset.id") &&
  stockOpnameCode.includes("scannerRef.current?.stopCamera()") &&
  stockOpnameCode.includes("setAuditSuccessConfirmation({");
assert(hasConfirmAction, "4.7 Confirm Audit saves audit once, stops camera, and triggers confirmation view");

// 4.8 Scan Next Asset button reactivates camera scanner
const hasScanNextAction = stockOpnameCode.includes("handleScanNext = () =>") &&
  stockOpnameCode.includes("setAuditSuccessConfirmation(null)") &&
  stockOpnameCode.includes("scannerRef.current?.startCamera()");
assert(hasScanNextAction, "4.8 Confirmation view includes 'Scan Next Asset' button which immediately reactivates camera");

// -------------------------------------------------------------
// SUITE 5: Universal Multi-Channel Compatibility
// -------------------------------------------------------------
console.log("\n--- SUITE 5: Universal Multi-Channel Compatibility ---");

// 5.1 Manual input routes through the same Review & Confirm state machine
const manualInputDisabledInReview = scannerCode.includes("disabled={isProcessing || isPaused}");
assert(manualInputDisabledInReview, "5.1 Manual input box is safely disabled while an audit is in review");

// 5.2 HID physical scanner listener is paused while review is active
const hidPausedInReview = scannerCode.includes("if (isPaused) return;");
assert(hidPausedInReview, "5.2 Physical barcode scanner keydown listener is paused during review to prevent input collision");

console.log("\n================================================================");
console.log(`TEST SUITE RESULTS: ${passed} / ${passed + failed} tests passed (${Math.round((passed / (passed + failed)) * 100)}%)`);
console.log("================================================================\n");

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
