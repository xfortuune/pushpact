import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { EVENTO_PROGRESO } from '../lib/datos'
import type { Musculo } from '../config/rangos'

/** XP de cada músculo y flexiones totales de una persona */
export type XpPersona = Record<Musculo, number> & { flexiones: number }

const VACIO: XpPersona = { pecho: 0, triceps: 0, hombros: 0, core: 0, flexiones: 0 }

/** XP de cada persona (por id) a partir de todas sus flexiones guardadas */
export async function cargarRangos(ids: string[]): Promise<Record<string, XpPersona>> {
  if (ids.length === 0) return {}
  const { data, error } = await sb().rpc('rangos', { p_ids: ids })
  if (error) throw error
  const res: Record<string, XpPersona> = Object.fromEntries(ids.map((id) => [id, { ...VACIO }]))
  for (const f of (data as { user_id: string; musculo: Musculo; xp: number; flexiones: number }[]) ?? []) {
    const p = (res[f.user_id] ??= { ...VACIO })
    p[f.musculo] = f.xp
    p.flexiones = f.flexiones
  }
  return res
}

/** Rangos de varias personas; se recarga al volver a la app y al terminar un día */
export function useRangos(ids: string[]) {
  const clave = [...ids].sort().join(',')
  const [rangos, setRangos] = useState<Record<string, XpPersona>>({})

  const cargar = useCallback(async () => {
    try {
      setRangos(await cargarRangos(clave ? clave.split(',') : []))
    } catch {
      /* sin conexión: se queda lo que había */
    }
  }, [clave])

  useEffect(() => {
    void cargar()
    const alVolver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener(EVENTO_PROGRESO, cargar)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener(EVENTO_PROGRESO, cargar)
    }
  }, [cargar])

  return rangos
}
