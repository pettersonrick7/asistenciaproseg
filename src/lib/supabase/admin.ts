import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseAdminConfig } from "@/lib/env";
import type { Database } from "@/types/database";

export function createAdminClient() {
  const { url, key } = getSupabaseAdminConfig();

  return createClient<Database>(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
