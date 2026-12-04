import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null si faltan las variables de entorno (se muestra una pantalla de ayuda) */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null

/** Para usar dentro de la app, donde ya sabemos que está configurado */
export function sb(): SupabaseClient {
  if (!supabase) throw new Error('Supabase no está configurado')
  return supabase
}
