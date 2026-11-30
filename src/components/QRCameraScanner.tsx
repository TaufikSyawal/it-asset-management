"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  SwitchCamera,
  Volume2,
  VolumeX,
  AlertCircle,
  CheckCircle2,
  Search,
  ArrowRight,
  WifiOff,
  CloudUpload,
  Loader2,
  PauseCircle,
} from "lucide-react";

export interface QRCameraScannerHandle {
  startCamera: () => void;
  stopCamera: () => void;
  resumeScanning: () => void;
  isCameraActive: () => boolean;
}

interface QRCameraScannerProps {
  onScan: (scannedText: string, isOffline?: boolean) => Promise<{ success: boolean; message?: string }>;
  isProcessing?: boolean;
  isPaused?: boolean;
  activeSessionId?: string;
  defaultLocation?: string;
  placeholder?: string;
}

export interface OfflineScanRecord {
  id: string;
  sessionId: string;
  rawInput: string;
  actualLocation?: string;
  actualCondition?: string;
  actualEmployeeId?: string;
  scannedAt: string;
}

const QRCameraScanner = forwardRef<QRCameraScannerHandle, QRCameraScannerProps>(
  function QRCameraScanner(
    {
      onScan,
      isProcessing = false,
      isPaused = false,
      activeSessionId,
      defaultLocation,
      placeholder = "Enter Asset Tag, Asset ID, or Serial Number...",
    },
    ref
  ) {
    const [cameraActive, setCameraActive] = useState(false);
    const [cameraLoading, setCameraLoading] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
    const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
    const [manualInput, setManualInput] = useState("");
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
    const [scanFeedback, setScanFeedback] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);
    const [offlineQueue, setOfflineQueue] = useState<OfflineScanRecord[]>([]);
    const [isSyncing, setIsSyncing] = useState(false);

    // Video & Processing Refs
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animationFrameId = useRef<number | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const lastScanTimestamp = useRef<number>(0);

    // Duplicate scan protection refs
    const lastProcessedCodeRef = useRef<string>("");
    const lastProcessedTimeRef = useRef<number>(0);

    // Input & Physical HID Barcode Scanner Refs
    const inputRef = useRef<HTMLInputElement | null>(null);
    const hidBufferRef = useRef<string>("");
    const lastKeyTimeRef = useRef<number>(0);

    // Storage key for conflict-safe offline queue
    const queueStorageKey = activeSessionId ? `opname_offline_queue_${activeSessionId}` : "opname_offline_queue_global";

    // Check for available video devices (detect front/back cameras)
    useEffect(() => {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            const videoInputs = devices.filter((d) => d.kind === "videoinput");
            setHasMultipleCameras(videoInputs.length > 1);
          })
          .catch(() => {});
      }
    }, []);

    // Play audio beep via Web Audio API (zero audio file dependencies)
    const playBeep = useCallback((freq = 880, duration = 0.08) => {
      if (!soundEnabled || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch {
        // ignore browser audio limitations
      }
    }, [soundEnabled]);

    // Trigger mobile vibration
    const triggerHaptic = useCallback(() => {
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate([70]);
        } catch {
          // ignore
        }
      }
    }, []);

    // Centralized submission handler with anti-duplicate guard
    const handleScannedValue = useCallback(
      async (rawString: string, source: "CAMERA" | "HID" | "MANUAL" = "MANUAL") => {
        const trimmed = rawString.trim();
        if (!trimmed || isProcessing || isPaused) return;

        // Anti-duplicate protection: Ignore exact same code within 1200ms
        // (Protects against scanner CR+LF double-enter, hardware key-bounce, or rapid double clicks)
        const now = Date.now();
        if (trimmed === lastProcessedCodeRef.current && now - lastProcessedTimeRef.current < 1200) {
          setScanFeedback({
            type: "info",
            msg: `Duplicate scan suppressed for "${trimmed}".`,
          });
          return;
        }

        lastProcessedCodeRef.current = trimmed;
        lastProcessedTimeRef.current = now;

        playBeep(880, 0.08);
        triggerHaptic();

        // Check online status
        const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

        if (!isOnline && activeSessionId) {
          // Queue offline
          const offlineRecord: OfflineScanRecord = {
            id: `off_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            sessionId: activeSessionId,
            rawInput: trimmed,
            actualLocation: defaultLocation,
            scannedAt: new Date().toISOString(),
          };
          const updated = [...offlineQueue, offlineRecord];
          setOfflineQueue(updated);
          try {
            localStorage.setItem(queueStorageKey, JSON.stringify(updated));
          } catch {
            // ignore
          }

          setScanFeedback({
            type: "info",
            msg: `Offline: Scan queued (${updated.length} pending sync). Will auto-submit when reconnected.`,
          });
          return;
        }

        try {
          const result = await onScan(trimmed);
          if (result.success) {
            playBeep(1046, 0.12); // High confirmation chime on success
            setScanFeedback({ type: "success", msg: result.message || `Scanned: ${trimmed}` });
          } else {
            playBeep(330, 0.18); // Low buzz on discrepancy/error
            setScanFeedback({ type: "error", msg: result.message || `Scan issue: ${trimmed}` });
          }
        } catch (err: any) {
          // Network failed during request -> save offline
          if (activeSessionId) {
            const offlineRecord: OfflineScanRecord = {
              id: `off_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              sessionId: activeSessionId,
              rawInput: trimmed,
              actualLocation: defaultLocation,
              scannedAt: new Date().toISOString(),
            };
            const updated = [...offlineQueue, offlineRecord];
            setOfflineQueue(updated);
            try {
              localStorage.setItem(queueStorageKey, JSON.stringify(updated));
            } catch {
              // ignore
            }
            setScanFeedback({
              type: "info",
              msg: `Network interruption: Scan safely queued locally (${updated.length} pending).`,
            });
          } else {
            setScanFeedback({ type: "error", msg: err.message || "Failed to submit scan" });
          }
        }

        // Clear feedback after 4 seconds
        setTimeout(() => {
          setScanFeedback((curr) => (curr?.msg.includes(trimmed) ? null : curr));
        }, 4000);
      },
      [isProcessing, isPaused, activeSessionId, defaultLocation, offlineQueue, queueStorageKey, onScan, playBeep, triggerHaptic]
    );

    // Auto-focus input on mount & listen for hardware HID barcode scanner input
    useEffect(() => {
      inputRef.current?.focus();

      const handleGlobalKeyDown = (e: KeyboardEvent) => {
        // If reviewing an audit or paused, do not capture barcode keystrokes
        if (isPaused) return;

        const activeEl = document.activeElement;
        const isOtherInput = activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;
        
        // If user is focused on a different form field (e.g., search modal, notes), ignore global barcode capture
        if (isOtherInput && activeEl !== inputRef.current) return;

        const now = Date.now();
        const interval = now - lastKeyTimeRef.current;
        lastKeyTimeRef.current = now;

        // Handle Enter or Tab terminator from physical barcode scanner
        if (e.key === "Enter" || e.key === "Tab") {
          if (hidBufferRef.current.trim().length >= 2) {
            e.preventDefault();
            const code = hidBufferRef.current.trim();
            hidBufferRef.current = "";
            handleScannedValue(code, "HID");
          } else {
            hidBufferRef.current = "";
          }
          return;
        }

        // Accumulate printable characters from scanner
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // If long pause (> 150ms) and focus is not on input, reset buffer for new scan
          if (interval > 150 && !activeEl) {
            hidBufferRef.current = e.key;
          } else {
            hidBufferRef.current += e.key;
          }
        }
      };

      window.addEventListener("keydown", handleGlobalKeyDown);
      return () => {
        window.removeEventListener("keydown", handleGlobalKeyDown);
      };
    }, [handleScannedValue, isPaused]);

    // Load offline queue from localStorage
    useEffect(() => {
      try {
        const stored = localStorage.getItem(queueStorageKey);
        if (stored) {
          setOfflineQueue(JSON.parse(stored));
        }
      } catch {
        // ignore
      }
    }, [queueStorageKey]);

    // Save offline queue helper
    const saveOfflineQueue = (queue: OfflineScanRecord[]) => {
      setOfflineQueue(queue);
      try {
        localStorage.setItem(queueStorageKey, JSON.stringify(queue));
      } catch {
        // ignore
      }
    };

    // Start Scan Processing Loop
    const startScanLoop = useCallback(() => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
      }

      const scanFrame = () => {
        // Immediately halt if review is active / paused
        if (isPaused) {
          return;
        }

        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (
          video &&
          canvas &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            try {
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
              });

              if (code && code.data && code.data.trim()) {
                const scannedText = code.data.trim();
                const now = Date.now();
                // Debounce: prevent triggering multiple scans within 1.5s for same code
                if (scannedText !== lastScannedCode || now - lastScanTimestamp.current > 1500) {
                  lastScanTimestamp.current = now;
                  setLastScannedCode(scannedText);
                  handleScannedValue(scannedText, "CAMERA");
                }
              }
            } catch {
              // Ignore transient frame-read errors during resizing/unmounting
            }
          }
        }

        animationFrameId.current = requestAnimationFrame(scanFrame);
      };

      animationFrameId.current = requestAnimationFrame(scanFrame);
    }, [handleScannedValue, lastScannedCode, isPaused]);

    // Handle isPaused changes (pause or resume decoding loop)
    useEffect(() => {
      if (isPaused) {
        if (animationFrameId.current) {
          cancelAnimationFrame(animationFrameId.current);
          animationFrameId.current = null;
        }
      } else if (cameraActive && streamRef.current) {
        startScanLoop();
      }
    }, [isPaused, cameraActive, startScanLoop]);

    // Start Camera Stream
    const startCamera = async (targetFacingMode?: "environment" | "user") => {
      const mode = targetFacingMode || facingMode;
      setCameraError(null);
      setCameraLoading(true);

      // Stop existing stream if any
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Camera API is not supported in this browser environment. Please use manual entry or a hardware scanner.");
        }

        // Step 1: Request media stream with progressive fallback
        let stream: MediaStream;
        try {
          // Ideal: Environment/Rear camera with 720p HD resolution
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } catch (firstErr) {
          console.warn("High-res camera constraint failed, attempting basic facingMode fallback:", firstErr);
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: mode },
            });
          } catch (secondErr) {
            console.warn("FacingMode constraint failed, falling back to default camera:", secondErr);
            stream = await navigator.mediaDevices.getUserMedia({ video: true });
          }
        }

        streamRef.current = stream;

        // Step 2: Bind stream to video element (which is always mounted in the DOM)
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute("playsinline", "true");
          video.setAttribute("webkit-playsinline", "true");
          video.muted = true;

          try {
            await video.play();
          } catch (playErr) {
            console.warn("video.play() promise delayed or pending metadata:", playErr);
            // Wait for loadedmetadata event
            await new Promise<void>((resolve) => {
              video.onloadedmetadata = async () => {
                try {
                  await video.play();
                } catch (e) {
                  console.warn("video.play() failed on loadedmetadata:", e);
                }
                resolve();
              };
            });
          }
        }

        setCameraActive(true);
        setCameraLoading(false);
        if (!isPaused) {
          startScanLoop();
        }
      } catch (err: any) {
        console.warn("Camera access failed:", err);
        let errMsg = "Camera access error. Please ensure permissions are granted or use manual entry below.";
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          errMsg = "Camera permission was denied. Please allow camera access in your browser settings, or use manual entry below.";
        } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
          errMsg = "No camera was detected on this device. Please use manual entry or a USB/Bluetooth barcode scanner.";
        } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
          errMsg = "Camera is currently in use by another application. Please close other camera tabs/apps and try again.";
        }
        setCameraError(errMsg);
        setCameraActive(false);
        setCameraLoading(false);
      }
    };

    // Switch between front and rear cameras (Mobile/Tablet)
    const toggleFacingMode = () => {
      const nextMode = facingMode === "environment" ? "user" : "environment";
      setFacingMode(nextMode);
      if (cameraActive) {
        startCamera(nextMode);
      }
    };

    // Stop Camera Stream
    const stopCamera = () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setCameraActive(false);
      setCameraLoading(false);
    };

    // Cleanup on unmount
    useEffect(() => {
      return () => {
        stopCamera();
      };
    }, []);

    // Expose imperative handle methods to parent component
    useImperativeHandle(ref, () => ({
      startCamera: () => startCamera(),
      stopCamera: () => stopCamera(),
      resumeScanning: () => {
        if (cameraActive && streamRef.current) {
          startScanLoop();
        } else {
          startCamera();
        }
      },
      isCameraActive: () => cameraActive,
    }));

    // Manual input submission
    const handleManualSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!manualInput.trim() || isPaused) return;
      const value = manualInput.trim();
      setManualInput("");
      handleScannedValue(value, "MANUAL");
    };

    // Sync offline queue
    const syncOfflineQueue = async () => {
      if (offlineQueue.length === 0 || isSyncing) return;
      setIsSyncing(true);

      let syncedCount = 0;
      const remainingQueue: OfflineScanRecord[] = [];

      for (const item of offlineQueue) {
        try {
          const res = await onScan(item.rawInput, true);
          if (res.success) {
            syncedCount++;
          } else {
            remainingQueue.push(item);
          }
        } catch {
          remainingQueue.push(item);
        }
      }

      saveOfflineQueue(remainingQueue);
      setIsSyncing(false);

      if (syncedCount > 0) {
        setScanFeedback({
          type: "success",
          msg: `Successfully synchronized ${syncedCount} offline scans to PostgreSQL.`,
        });
        playBeep(1046, 0.1);
      }
    };

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Scanner Header Controls */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/75">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-slate-900 text-white shadow-2xs">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">QR & Barcode Multi-Scanner</h3>
              <p className="text-[11px] text-slate-500">
                Laptop webcam, mobile rear camera, and USB/Bluetooth HID scanners
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Pause indicator badge */}
            {isPaused && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-semibold">
                <PauseCircle className="w-3.5 h-3.5" />
                Scanning Paused for Review
              </span>
            )}

            {/* Flip / Switch Camera button (when device has front+rear cameras or camera is running) */}
            {(hasMultipleCameras || cameraActive) && !isPaused && (
              <button
                type="button"
                onClick={toggleFacingMode}
                disabled={cameraLoading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 transition-colors shadow-2xs"
                title={`Switch camera (currently: ${facingMode === "environment" ? "Rear" : "Front"})`}
              >
                <SwitchCamera className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden sm:inline">
                  {facingMode === "environment" ? "Rear Camera" : "Front Camera"}
                </span>
              </button>
            )}

            {/* Sound toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2 rounded-lg border text-xs font-medium transition-colors ${
                soundEnabled
                  ? "bg-slate-100 text-slate-700 border-slate-200"
                  : "bg-white text-slate-400 border-slate-200"
              }`}
              title={soundEnabled ? "Mute audio confirmation" : "Enable audio confirmation"}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* Camera toggle */}
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                disabled={isPaused}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 transition-colors shadow-2xs"
              >
                <CameraOff className="w-3.5 h-3.5 text-slate-500" />
                Turn Off Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startCamera()}
                disabled={cameraLoading || isPaused}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-75 transition-colors shadow-2xs"
              >
                {cameraLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Starting Camera...
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5" />
                    Start Camera Scanner
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Offline Queue Notice */}
        {offlineQueue.length > 0 && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-xs text-amber-800">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>{offlineQueue.length} offline scans queued</strong> in local storage.
              </span>
            </div>
            <button
              type="button"
              onClick={syncOfflineQueue}
              disabled={isSyncing}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-600 text-white text-[11px] font-bold rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors"
            >
              <CloudUpload className="w-3 h-3" />
              {isSyncing ? "Syncing..." : "Sync to Database"}
            </button>
          </div>
        )}

        {/* Camera Viewfinder Area: KEPT ALWAYS MOUNTED IN DOM; HIDDEN WHEN PAUSED OR INACTIVE */}
        <div
          className={`relative bg-black w-full aspect-video min-h-[240px] max-h-[360px] flex items-center justify-center overflow-hidden transition-all ${
            cameraActive && !isPaused ? "block" : "hidden"
          }`}
        >
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            autoPlay
            muted
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Scanner Targeting Reticle */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative w-56 h-56 border-2 border-brand-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
              {/* Corner brackets */}
              <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-brand-400 rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-brand-400 rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-brand-400 rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-brand-400 rounded-br-lg" />

              {/* Laser animation bar */}
              <div className="absolute inset-x-2 top-0 h-0.5 bg-gradient-to-r from-transparent via-brand-400 to-transparent animate-bounce" />
            </div>
          </div>

          <div className="absolute bottom-2 text-center inset-x-0 pointer-events-none">
            <span className="bg-black/60 backdrop-blur-xs text-white text-[11px] font-medium px-3 py-1 rounded-full border border-white/10">
              Align QR Code or Barcode inside the square
            </span>
          </div>
        </div>

        {/* Camera Error Notice */}
        {cameraError && !cameraActive && !isPaused && (
          <div className="p-4 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-rose-900">Camera Notice</p>
              <p className="text-rose-700 leading-relaxed">{cameraError}</p>
            </div>
          </div>
        )}

        {/* Live Scan Status Feedback Bar */}
        {scanFeedback && (
          <div
            className={`px-4 py-2.5 text-xs flex items-center gap-2 border-b transition-all ${
              scanFeedback.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : scanFeedback.type === "error"
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-blue-50 text-blue-800 border-blue-200"
            }`}
          >
            {scanFeedback.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            {scanFeedback.type === "error" && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
            {scanFeedback.type === "info" && <CloudUpload className="w-4 h-4 text-blue-600 shrink-0" />}
            <span className="font-medium">{scanFeedback.msg}</span>
          </div>
        )}

        {/* Manual Input & Hardware HID Scanner Dock */}
        <div className="p-3.5 sm:p-4 bg-white">
          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row items-center gap-2">
            <div className="relative flex-1 w-full">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400" />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                onKeyDown={(e) => {
                  // Support hardware barcode scanners that terminate with Tab or Enter directly into input
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    const val = manualInput.trim();
                    if (val && !isPaused) {
                      setManualInput("");
                      handleScannedValue(val, "HID");
                    }
                  }
                }}
                placeholder={isPaused ? "Audit in review... click Confirm or Rescan above" : placeholder}
                disabled={isProcessing || isPaused}
                className="block w-full pl-9 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-brand-500 focus:bg-white disabled:opacity-60 transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={!manualInput.trim() || isProcessing || isPaused}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-colors shadow-2xs"
            >
              <span>Audit Check</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5">
            <span>Supports: USB barcode scanners, Bluetooth handhelds (HID Enter/Tab), QR camera, or manual typing.</span>
            <span className="font-mono text-slate-500">Auto-deduplicated</span>
          </div>
        </div>
      </div>
    );
  }
);

export default QRCameraScanner;
