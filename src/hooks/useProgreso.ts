import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { todasLasSeries } from '../lib/datos'
import { conDia, diaDeFecha, diaEntrada, testsConDia, type TestBD } from '../lib/partidas'
import { useAuth } from './useAuth'
import type { DailySet, Extra, Pase, Profile, Test } from '../lib/types'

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

/** Todos los datos de la gente de la partida que estás viendo, para la pantalla Progreso */
export function useProgreso() {
  const { reto } = useAuth()
  const retoId = reto?.id ?? ''
  const inicio = reto?.fecha_inicio ?? '2000-01-01'
  const duracion = reto?.duracion ?? 0
  const [perfiles, setPerfiles] = useState<Profile[]>([])
  const [series, setSeries] = useState<DailySet[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [pesos, setPesos] = useState<Peso[]>([])
  const [ganadas, setGanadas] = useState<InsigniaGanada[]>([])
  /** Día en que empezó cada persona (1, o más si se unió a mitad) */
  const [entradas, setEntradas] = useState<Record<string, number>>({})
  const [pases, setPases] = useState<Pase[]>([])
  const [extras, setExtras] = useState<Pick<Extra, 'user_id' | 'reps'>[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    if (!retoId) return
    try {
      const { data: m } = await sb().from('partidas').select('user_id, desde').eq('reto_id', retoId)
      const miembros = (m as { user_id: string; desde: string | null }[]) ?? []
      const ids = miembros.map((x) => x.user_id)
      setEntradas(Object.fromEntries(miembros.map((x) => [x.user_id, diaEntrada(inicio, x.desde)])))
      const [p, s, t, w, i, e, pa] = await Promise.all([
        sb().from('profiles').select('*').in('id', ids).order('created_at'),
        todasLasSeries(),
        sb().from('tests').select('*').in('user_id', ids).order('fecha'),
        sb().from('weights').select('*').in('user_id', ids).order('fecha'),
        sb().from('insignias').select('*').eq('reto_id', retoId),
        sb().from('extras').select('user_id, reps, fecha').in('user_id', ids),
        sb().from('pases').select('*').in('user_id', ids),
      ])
      // Solo lo que cae dentro de esta partida
      const dentro = (f: string) => {
        const d = diaDeFecha(inicio, f)
        return d >= 1 && d <= duracion
      }
      setExtras(((e.data as Pick<Extra, 'user_id' | 'reps' | 'fecha'>[]) ?? []).filter((x) => dentro(x.fecha)))
      setGanadas((i.data as InsigniaGanada[]) ?? [])
      setPases(((pa.data as Pase[]) ?? []).filter((x) => dentro(x.fecha)))
      setPerfiles((p.data as Profile[]) ?? [])
      setSeries(conDia(s.filter((x) => ids.includes(x.user_id) && dentro(x.fecha)), inicio))
      setTests(testsConDia((t.data as TestBD[]) ?? [], inicio))
      setPesos(((w.data as Peso[]) ?? []).map((x) => ({ ...x, peso: Number(x.peso) })))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCargando(false)
    }
  }, [retoId, inicio, duracion])

  useEffect(() => {
    setCargando(true)
    void cargar()
    const alVolver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  return { cargando, error, perfiles, series, tests, pesos, ganadas, extras, entradas, pases, recargar: cargar }
}
