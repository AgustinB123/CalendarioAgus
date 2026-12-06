import { createClient } from '@supabase/supabase-js'

/** Cliente con la clave de servicio: ignora RLS, así que solo puede existir en el servidor. */
export function createServiceClient(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
}
