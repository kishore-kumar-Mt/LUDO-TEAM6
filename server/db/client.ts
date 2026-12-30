import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from '../src/config.js';

let supabaseClient: SupabaseClient | null = null;

/**
 * Returns the backend-only Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Never expose this client or key to frontend code.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!config.supabase) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return supabaseClient;
}

export async function probeSupabaseGuestSchema(sb: SupabaseClient): Promise<{ ok: boolean; reason?: string }> {
  try {
    const tables = ['rooms', 'room_players', 'chat_messages', 'matches', 'match_results'] as const;
    for (const table of tables) {
      const { error } = await sb.from(table).select('*').limit(1);
      if (error) {
        return { ok: false, reason: `${table}: ${error.message}` };
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: (err as Error).message };
  }
}
