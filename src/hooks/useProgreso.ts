import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { todasLasSeries } from '../lib/datos'
import type { DailySet, Extra, Profile, Test } from '../lib/types'

export interface Peso {
  user_id: string
  fecha: string
  peso: number
}

export interface InsigniaGanada {
  user_id: string
  codigo: string
  conseguida_at: string
}

/** Todos los datos de los dos para la pantalla Progreso */
export function useProgreso() {
  const [perfiles, setPerfiles] = useState<Profile[]>([])
  const [series, setSeries] = useState<DailySet[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [pesos, setPesos] = useState<Peso[]>([])
  const [ganadas, setGanadas] = useState<InsigniaGanada[]>([])
  const [extras, setExtras] = useState<Pick<Extra, 'user_id' | 'reps'>[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      const [p, s, t, w, i, e] = await Promise.all([
        sb().from('profiles').select('*').order('created_at'),
        todasLasSeries(),
        sb().from('tests').select('*').order('dia'),
        sb().from('weights').select('*').order('fecha'),
        sb().from('insignias').select('*'),
        sb().from('extras').select('user_id, reps'),
      ])
      setExtras((e.data as Pick<Extra, 'user_id' | 'reps'>[]) ?? [])
      setGanadas((i.data as InsigniaGanada[]) ?? [])
      setPerfiles((p.data as Profile[]) ?? [])
      setSeries(s)
      setTests((t.data as Test[]) ?? [])
      setPesos(((w.data as Peso[]) ?? []).map((x) => ({ ...x, peso: Number(x.peso) })))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
    const alVolver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  return { cargando, error, perfiles, series, tests, pesos, ganadas, extras, recargar: cargar }
}
