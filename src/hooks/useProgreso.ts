import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import type { DailySet, Profile, Test } from '../lib/types'

export interface Peso {
  user_id: string
  fecha: string
  peso: number
}

/** Supabase devuelve como mucho 1000 filas por consulta: pedimos por páginas */
async function todasLasSeries(): Promise<DailySet[]> {
  const pagina = 1000
  const todas: DailySet[] = []
  for (let desde = 0; ; desde += pagina) {
    const { data, error } = await sb()
      .from('daily_sets')
      .select('*')
      .order('dia')
      .order('numero_serie')
      .range(desde, desde + pagina - 1)
    if (error) throw error
    todas.push(...((data as DailySet[]) ?? []))
    if (!data || data.length < pagina) return todas
  }
}

/** Todos los datos de los dos para la pantalla Progreso */
export function useProgreso() {
  const [perfiles, setPerfiles] = useState<Profile[]>([])
  const [series, setSeries] = useState<DailySet[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [pesos, setPesos] = useState<Peso[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      const [p, s, t, w] = await Promise.all([
        sb().from('profiles').select('*').order('created_at'),
        todasLasSeries(),
        sb().from('tests').select('*').order('dia'),
        sb().from('weights').select('*').order('fecha'),
      ])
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

  return { cargando, error, perfiles, series, tests, pesos, recargar: cargar }
}
