import { createClient } from "@supabase/supabase-js";
import { env } from "./env";

export function createUserClient(accessToken: string) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error("Supabase não configurado. Preencha SUPABASE_URL e SUPABASE_ANON_KEY no arquivo backend/.env.");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

let authClient: ReturnType<typeof createClient> | undefined;

export function getAuthClient() {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error("Supabase não configurado. Preencha SUPABASE_URL e SUPABASE_ANON_KEY no arquivo backend/.env.");
  }
  authClient ??= createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return authClient;
}
