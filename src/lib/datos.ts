import { sb } from './supabase'
import type { DailySet } from './types'

export type SerieBD = Omit<DailySet, 'dia'>

/**
 * Todas las series (de un usuario o de todos los que ves), con su fecha.
 * Supabase devuelve como mucho 1000 filas por consulta, así que pedimos por páginas.
 */
export async function todasLasSeries(userId?: string): Promise<SerieBD[]> {
  const pagina = 1000
  const todas: SerieBD[] = []
  for (let desde = 0; ; desde += pagina) {
    let q = sb().from('daily_sets').select('*')
    if (userId) q = q.eq('user_id', userId)
    const { data, error } = await q
      .order('fecha')
      .order('numero_serie')
      .range(desde, desde + pagina - 1)
    if (error) throw error
    todas.push(...((data as SerieBD[]) ?? []))
    if (!data || data.length < pagina) return todas
  }
}

/** Avisa a quien escuche (p. ej. las insignias) de que hay progreso nuevo */
export const EVENTO_PROGRESO = 'pushpact:progreso'
export const avisarProgreso = () => window.dispatchEvent(new Event(EVENTO_PROGRESO))
