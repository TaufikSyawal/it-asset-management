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
import {
  getOfflineScansForSession,
  syncOfflineScans,
  OFFLINE_QUEUE_EVENT,
} from "@/frontend/services/offlineSyncService";

export interface QRCameraScannerHandle {
  startCamera: () => void;
  stopCamera: () => void;
  resumeScanning: () => void;
  isCameraActive: () => boolean;
}

interface QRCameraScannerProps {
  onScan: (scannedText: string, isOffline?: boolean) => Promise<{ success: boolean; message?: string }>;
  onOfflineSynced?: () => void;
  isProcessing?: boolean;
  isPaused?: boolean;
  activeSessionId?: string;
  defaultLocation?: string;
  placeholder?: string;
}

const QRCameraScanner = forwardRef<QRCameraScannerHandle, QRCameraScannerProps>(
  function QRCameraScanner(
    {
      onScan,
      onOfflineSynced,
      isProcessing = false,
      isPaused = false,
      activeSessionId,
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
    const [offlineQueueCount, setOfflineQueueCount] = useState(0);
    const [isSyncing, setIsSyncing] = useState(false);

    // Lifecycle, Video & Processing Refs
    const mountedRef = useRef(true);
    const cameraRequestIdRef = useRef(0);
    const audioCtxRef = useRef<AudioContext | null>(null);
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

    // Play audio beep via shared Web Audio API context (zero audio file dependencies)
    const playBeep = useCallback((freq = 880, duration = 0.08) => {
      if (!soundEnabled || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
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

    const onScanRef = useRef(onScan);
    useEffect(() => {
      onScanRef.current = onScan;
    }, [onScan]);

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

        try {
          const result = await onScanRef.current(trimmed);
          if (result.success) {
            playBeep(1046, 0.12); // High confirmation chime on success
            setScanFeedback({ type: "success", msg: result.message || `Scanned: ${trimmed}` });
          } else {
            playBeep(330, 0.18); // Low buzz on discrepancy/error
            setScanFeedback({ type: "error", msg: result.message || `Scan issue: ${trimmed}` });
          }
        } catch (err: any) {
          setScanFeedback({ type: "error", msg: err.message || "Failed to process scan" });
        }

        // Clear feedback after 4 seconds
        setTimeout(() => {
          setScanFeedback((curr) => (curr?.msg.includes(trimmed) ? null : curr));
        }, 4000);
      },
      [isProcessing, isPaused, playBeep, triggerHaptic]
    );

    // Auto-focus input on mount & listen for hardware HID barcode scanner input
    useEffect(() => {
      const currentFocused = document.activeElement;
      const isTypingElsewhere =
        currentFocused instanceof HTMLInputElement ||
        currentFocused instanceof HTMLTextAreaElement ||
        currentFocused instanceof HTMLSelectElement;
      if (!isPaused && !isTypingElsewhere) {
        inputRef.current?.focus();
      }

      const handleGlobalKeyDown = (e: KeyboardEvent) => {
        // If reviewing an audit or paused, do not capture barcode keystrokes
        if (isPaused) return;

        const activeEl = document.activeElement;
        if (activeEl === inputRef.current) return;

        const isOtherInput = activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;
        
        // If user is focused on a different form field (e.g., search modal, notes), ignore global barcode capture
        if (isOtherInput) return;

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
          // If long pause (> 150ms), reset buffer for new scan
          if (interval > 150) {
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

    // Subscribe to unified IndexedDB offline queue for the active session
    const refreshOfflineCount = useCallback(async () => {
      if (!activeSessionId) {
        setOfflineQueueCount(0);
        return;
      }
      const items = await getOfflineScansForSession(activeSessionId);
      if (mountedRef.current) {
        setOfflineQueueCount(items.length);
      }
    }, [activeSessionId]);

    useEffect(() => {
      refreshOfflineCount();
      if (typeof window === "undefined") return;
      const handleQueueChange = () => {
        refreshOfflineCount();
      };
      window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
      return () => window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    }, [refreshOfflineCount]);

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
      const reqId = ++cameraRequestIdRef.current;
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

        // Guard against unmount or superseded camera request while getUserMedia was pending
        if (!mountedRef.current || reqId !== cameraRequestIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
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
            if (video.readyState < 1) {
              await new Promise<void>((resolve) => {
                let settled = false;
                const done = () => {
                  if (settled) return;
                  settled = true;
                  video.onloadedmetadata = null;
                  resolve();
                };
                const timer = setTimeout(done, 3000);
                video.onloadedmetadata = async () => {
                  clearTimeout(timer);
                  try {
                    await video.play();
                  } catch (e) {
                    console.warn("video.play() failed on loadedmetadata:", e);
                  }
                  done();
                };
              });
            }
          }
        }

        if (!mountedRef.current || reqId !== cameraRequestIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          if (streamRef.current === stream) streamRef.current = null;
          return;
        }

        setCameraActive(true);
        setCameraLoading(false);
        if (!isPaused) {
          startScanLoop();
        }
      } catch (err: any) {
        if (!mountedRef.current || reqId !== cameraRequestIdRef.current) return;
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
      cameraRequestIdRef.current++;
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
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        stopCamera();
        audioCtxRef.current?.close().catch(() => {});
        audioCtxRef.current = null;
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

    // Sync unified IndexedDB offline queue
    const syncOfflineQueue = async () => {
      if (offlineQueueCount === 0 || isSyncing) return;
      setIsSyncing(true);

      try {
        const res = await syncOfflineScans();
        await refreshOfflineCount();

        if (res.synced > 0) {
          setScanFeedback({
            type: "success",
            msg: `Successfully synchronized ${res.synced} offline scan(s) to database.`,
          });
          playBeep(1046, 0.1);
          onOfflineSynced?.();
        } else if (res.permanentFailed > 0) {
          setScanFeedback({
            type: "error",
            msg: `${res.permanentFailed} offline scan(s) could not be applied because the session was closed or asset was removed.`,
          });
          playBeep(330, 0.18);
        } else if (res.failed > 0) {
          setScanFeedback({
            type: "error",
            msg: `${res.failed} offline scan(s) failed to sync. Check connection and retry.`,
          });
          playBeep(330, 0.18);
        }
      } finally {
        if (mountedRef.current) setIsSyncing(false);
      }
    };

    return (
      <div className="flex flex-col gap-3">
        {/* Offline Queue Notice */}
        {offlineQueueCount > 0 && (
          <div className="px-3.5 py-2.5 bg-[#FEF3C7] border border-[#B45309]/30 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-[#B45309] shrink-0" />
              <span>
                <strong>{offlineQueueCount} offline scan{offlineQueueCount > 1 ? "s" : ""} queued</strong> in local IndexedDB.
              </span>
            </div>
            <button
              type="button"
              onClick={syncOfflineQueue}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 bg-[#B45309] text-white text-xs font-medium rounded hover:bg-[#92400E] disabled:opacity-50 transition-colors"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{isSyncing ? "Syncing..." : "Sync to database"}</span>
            </button>
          </div>
        )}

        {/* Primary Scanner Action Row */}
        <form onSubmit={handleManualSubmit} className="flex flex-wrap items-center gap-2.5">
          {cameraActive ? (
            <button
              type="button"
              onClick={stopCamera}
              disabled={isPaused}
              className="h-9 px-3.5 rounded-md border border-[#E5E5E5] bg-white text-[#171717] text-[13px] font-medium hover:bg-[#F5F5F5] disabled:opacity-50 inline-flex items-center gap-2 transition-colors shrink-0 whitespace-nowrap"
            >
              <CameraOff className="w-4 h-4 text-[#525252]" />
              <span>Stop camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startCamera()}
              disabled={cameraLoading || isPaused}
              className="h-9 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium disabled:opacity-75 inline-flex items-center gap-2 transition-colors shrink-0 whitespace-nowrap"
            >
              {cameraLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Starting camera...</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  <span>Start QR camera scanner</span>
                </>
              )}
            </button>
          )}

          {(hasMultipleCameras || cameraActive) && !isPaused && (
            <button
              type="button"
              onClick={toggleFacingMode}
              disabled={cameraLoading}
              className="h-9 px-2.5 rounded-md border border-[#E5E5E5] bg-white text-[#525252] text-xs font-medium hover:bg-[#F5F5F5] hover:text-[#171717] disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors shrink-0"
              title={`Switch camera (currently: ${facingMode === "environment" ? "Rear" : "Front"})`}
            >
              <SwitchCamera className="w-4 h-4" />
              <span className="hidden sm:inline">
                {facingMode === "environment" ? "Rear" : "Front"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="w-9 h-9 rounded-md border border-[#E5E5E5] bg-white text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] inline-flex items-center justify-center transition-colors shrink-0"
            title={soundEnabled ? "Mute audio confirmation" : "Enable audio confirmation"}
            aria-label={soundEnabled ? "Mute audio confirmation" : "Enable audio confirmation"}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#737373]" />
            )}
          </button>

          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  e.stopPropagation();
                  const val = manualInput.trim();
                  if (val && !isPaused) {
                    setManualInput("");
                    handleScannedValue(val, "HID");
                  }
                }
              }}
              placeholder={
                isPaused
                  ? "Audit in review — click Confirm or Rescan above"
                  : placeholder
              }
              disabled={isProcessing || isPaused}
              className="w-full h-9 pl-9 pr-3 text-[13px] font-mono tabular-nums bg-white border border-[#E5E5E5] rounded-md text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 disabled:opacity-60 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={!manualInput.trim() || isProcessing || isPaused}
            className="h-9 px-4 rounded-md bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#171717] text-[13px] font-medium disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
          >
            <span>Verify tag</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#525252]" />
          </button>
        </form>

        {/* Camera Viewfinder Area: KEPT ALWAYS MOUNTED IN DOM; HIDDEN WHEN PAUSED OR INACTIVE */}
        <div
          className={`relative bg-[#171717] w-full aspect-video min-h-[240px] max-h-[360px] rounded-lg items-center justify-center overflow-hidden ${
            cameraActive && !isPaused ? "flex" : "hidden"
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
            <div className="relative w-56 h-56 border border-white/50 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
              <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-white rounded-tl" />
              <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-white rounded-tr" />
              <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-white rounded-bl" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-white rounded-br" />
            </div>
          </div>

          <div className="absolute bottom-3 text-center inset-x-0 pointer-events-none">
            <span className="bg-[#171717]/80 text-white text-xs font-medium px-3 py-1 rounded-full border border-white/15">
              Align QR code or barcode inside the frame
            </span>
          </div>
        </div>

        {/* Camera Error Notice */}
        {cameraError && !cameraActive && !isPaused && (
          <div
            role="alert"
            className="p-3 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-xs text-[#930012] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">Camera unavailable</p>
              <p>{cameraError}</p>
            </div>
          </div>
        )}

        {/* Live Scan Status Feedback Bar */}
        {scanFeedback && (
          <div
            role={scanFeedback.type === "error" ? "alert" : "status"}
            className={`px-3.5 py-2.5 rounded-md text-xs flex items-center gap-2 border ${
              scanFeedback.type === "success"
                ? "bg-[#EBF9F4] text-[#097350] border-[#097350]/30"
                : scanFeedback.type === "error"
                  ? "bg-[#FFEDEB] text-[#930012] border-[#E51227]/30"
                  : "bg-[#EEF2FC] text-[#3C61BE] border-[#3C61BE]/30"
            }`}
          >
            {scanFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 text-[#097350] shrink-0" />
            )}
            {scanFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0" />
            )}
            {scanFeedback.type === "info" && (
              <CloudUpload className="w-4 h-4 text-[#3C61BE] shrink-0" />
            )}
            <span className="font-medium">{scanFeedback.msg}</span>
          </div>
        )}

        {/* Quiet Helper Meta Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#737373]">
          <span>
            Supports USB/Bluetooth HID scanners (Enter/Tab), webcam QR scanning, or manual tag entry.
          </span>
          {isPaused ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-medium">
              <PauseCircle className="w-3.5 h-3.5" />
              Scanning paused for review
            </span>
          ) : (
            <span className="font-mono tabular-nums text-[#525252]">Auto-deduplicated</span>
          )}
        </div>
      </div>
    );
  }
);

export default QRCameraScanner;
