import { supabase, isSupabaseConfigured } from "@/frontend/lib/supabase";
import { PhysicalCondition } from "@/shared/types";

export interface OfflineScanItem {
  id: string;
  sessionId: string;
  assetId: string;
  location: string;
  condition: PhysicalCondition;
  employeeId?: string | null;
  notes?: string | null;
  timestamp: string;
}

const DB_NAME = "itams_offline_audit";
const DB_VERSION = 1;
const STORE_NAME = "scan_queue";
export const OFFLINE_QUEUE_EVENT = "itams:offline-queue-changed";

function notifyQueueChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB not available"));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Enqueue a scan item when offline
 */
export async function enqueueOfflineScan(scan: Omit<OfflineScanItem, "id" | "timestamp">): Promise<OfflineScanItem> {
  const item: OfflineScanItem = {
    ...scan,
    id: `scan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString(),
  };

  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(item);

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    notifyQueueChanged();
    return item;
  } catch (err) {
    console.error("Failed to enqueue offline scan:", err);
    throw err;
  }
}

/**
 * Get all queued offline scans
 */
export async function getOfflineScans(): Promise<OfflineScanItem[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return [];
  }
}

/**
 * Get queued offline scans for a specific session
 */
export async function getOfflineScansForSession(sessionId: string): Promise<OfflineScanItem[]> {
  const all = await getOfflineScans();
  return all.filter((item) => item.sessionId === sessionId);
}

/**
 * Remove a successfully synced item
 */
export async function removeOfflineScan(id: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    notifyQueueChanged();
  } catch (err) {
    console.warn("Failed to remove offline scan item:", err);
  }
}

let syncInFlight: Promise<{ synced: number; failed: number; permanentFailed: number }> | null = null;

function isPermanentSyncError(statusOrCode?: number | string, message?: string): boolean {
  if (statusOrCode === 400 || statusOrCode === 404) return true;
  const msg = (message || "").toLowerCase();
  return (
    msg.includes("completed") ||
    msg.includes("cancelled") ||
    msg.includes("not found") ||
    msg.includes("already been reconciled")
  );
}

/**
 * Synchronize all queued offline scans (mutex-protected, supports Supabase RPC & PostgreSQL API)
 */
export async function syncOfflineScans(
  onProgress?: (synced: number, total: number) => void
): Promise<{ synced: number; failed: number; permanentFailed: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, failed: 0, permanentFailed: 0 };
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const items = await getOfflineScans();
    if (items.length === 0) return { synced: 0, failed: 0, permanentFailed: 0 };

    let synced = 0;
    let failed = 0;
    let permanentFailed = 0;

    for (const item of items) {
      try {
        const noteText = item.notes
          ? `${item.notes} (Synced from offline scan)`
          : "Synced from offline audit";

        if (isSupabaseConfigured()) {
          let { error } = await supabase.rpc("record_stock_opname_scan", {
            p_session_id: item.sessionId,
            p_asset_id: item.assetId,
            p_location: item.location,
            p_condition: item.condition,
            p_employee_id: item.employeeId || null,
            p_notes: noteText,
            p_scanned_at: item.timestamp,
          });

          if (
            error &&
            (error.code === "PGRST202" ||
              error.message?.toLowerCase().includes("could not find the function"))
          ) {
            const retry = await supabase.rpc("record_stock_opname_scan", {
              p_session_id: item.sessionId,
              p_asset_id: item.assetId,
              p_location: item.location,
              p_condition: item.condition,
              p_employee_id: item.employeeId || null,
              p_notes: noteText,
            });
            error = retry.error;
          }

          if (!error) {
            await removeOfflineScan(item.id);
            synced++;
            if (onProgress) onProgress(synced, items.length);
          } else if (isPermanentSyncError(error.code, error.message)) {
            console.error("Permanent offline sync error, discarding unrecoverable scan:", item.id, error);
            await removeOfflineScan(item.id);
            failed++;
            permanentFailed++;
          } else {
            console.error("Failed to sync item:", item.id, error);
            failed++;
          }
        } else {
          const res = await fetch(`/api/stock-opname/sessions/${item.sessionId}/scan`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              assetId: item.assetId,
              actualLocation: item.location,
              actualCondition: item.condition,
              actualEmployeeId: item.employeeId || null,
              notes: noteText,
              scannedAt: item.timestamp,
            }),
          });

          if (res.ok) {
            await removeOfflineScan(item.id);
            synced++;
            if (onProgress) onProgress(synced, items.length);
          } else {
            const json = await res.json().catch(() => ({}));
            if (isPermanentSyncError(res.status, json.error)) {
              console.error("Permanent API offline sync error, discarding scan:", item.id, json.error);
              await removeOfflineScan(item.id);
              failed++;
              permanentFailed++;
            } else {
              console.error("API offline sync failed:", item.id, json.error);
              failed++;
            }
          }
        }
      } catch (err) {
        console.error("Sync error for item:", item.id, err);
        failed++;
      }
    }

    return { synced, failed, permanentFailed };
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

/**
 * Setup auto-sync on browser online event
 */
export function registerAutoSyncListener(callback?: (result: { synced: number; failed: number }) => void) {
  if (typeof window === "undefined") return () => {};

  const handleOnline = async () => {
    console.log("Device is online. Attempting to sync offline scans...");
    const res = await syncOfflineScans();
    if (callback) callback(res);
  };

  window.addEventListener("online", handleOnline);
  return () => window.removeEventListener("online", handleOnline);
}

