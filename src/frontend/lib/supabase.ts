import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = (): boolean => {
  return (
    typeof supabaseUrl === "string" &&
    supabaseUrl.trim().length > 0 &&
    !supabaseUrl.includes("placeholder") &&
    typeof supabaseAnonKey === "string" &&
    supabaseAnonKey.trim().length > 0 &&
    !supabaseAnonKey.includes("placeholder")
  );
};

// ------------------------------------------------------------------------------
// Invite / password recovery links
// An invite or recovery email link signs the user in with "#...&type=invite|recovery"
// in the URL hash. supabase-js reads and clears that hash when the client is created,
// so the type is captured here, BEFORE createClient. The flag is kept in sessionStorage
// so a page reload does not drop the user into the app without a password.
// ------------------------------------------------------------------------------
export type AuthLinkType = "invite" | "recovery";
const AUTH_LINK_TYPE_KEY = "itams_auth_link_type";

function captureAuthLinkType(): AuthLinkType | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const type = params.get("type");
    if (params.get("access_token") && (type === "invite" || type === "recovery")) {
      window.sessionStorage.setItem(AUTH_LINK_TYPE_KEY, type);
      return type;
    }
    const stored = window.sessionStorage.getItem(AUTH_LINK_TYPE_KEY);
    return stored === "invite" || stored === "recovery" ? stored : null;
  } catch {
    return null;
  }
}

let authLinkType: AuthLinkType | null = captureAuthLinkType();

/** "invite" or "recovery" while the user must still set a password, else null. */
export const getAuthLinkType = (): AuthLinkType | null => authLinkType;

export const clearAuthLinkType = (): void => {
  authLinkType = null;
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(AUTH_LINK_TYPE_KEY);
  } catch {
    /* ignore */
  }
};

// Client for Supabase operations (Auth, PostgreSQL via PostgREST, Private Storage, RPCs)
export const supabase = createClient(
  isSupabaseConfigured() ? supabaseUrl : "https://placeholder-project.supabase.co",
  isSupabaseConfigured() ? supabaseAnonKey : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

