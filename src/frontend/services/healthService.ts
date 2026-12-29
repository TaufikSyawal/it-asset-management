import { isSupabaseConfigured, supabase } from "@/frontend/lib/supabase";

export interface DatabaseHealthStatus {
  connected: boolean;
  type: "supabase" | "local";
  assetCount?: number;
  tablesReady?: boolean;
  error?: string;
  isPaused?: boolean;
}

export function isCloudDatabaseMode(): boolean {
  return isSupabaseConfigured();
}

export async function checkDatabaseHealth(options?: {
  includeAssetCount?: boolean;
}): Promise<DatabaseHealthStatus> {
  if (isSupabaseConfigured()) {
    try {
      if (options?.includeAssetCount) {
        const { count, error } = await supabase
          .from("assets_view")
          .select("id", { count: "exact", head: true })
          .eq("is_archived", false);

        return {
          connected: !error,
          type: "supabase",
          assetCount: count || 0,
          error: error?.message,
        };
      }

      const { error, status } = await supabase
        .from("companies")
        .select("id", { count: "exact", head: true });

      if (error) {
        const isPaused =
          status === 503 || error.message.toLowerCase().includes("paused");
        return {
          connected: false,
          type: "supabase",
          error: error.message,
          isPaused,
        };
      }

      return {
        connected: true,
        type: "supabase",
      };
    } catch (err: any) {
      return {
        connected: false,
        type: "supabase",
        error: err.message,
      };
    }
  }

  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    return {
      ...data,
      connected: Boolean(data.connected && data.tablesReady),
      type: "local",
    };
  } catch (err: any) {
    return {
      connected: false,
      type: "local",
      error:
        process.env.NODE_ENV === "production"
          ? "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured."
          : err.message,
    };
  }
}
