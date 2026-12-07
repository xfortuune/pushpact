import { useCallback, useEffect, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { Castigo, DailySet, Profile } from '../lib/types'

export interface Companero {
  perfil: Profile
  hoy: DailySet[]
  ayer: DailySet[]
}

/**
 * Datos de los compañeros de reto (de 1 a 3) en tiempo real:
 * - las series de hoy y de ayer de cada uno
 * - los castigos del grupo
 * Cualquier cambio en Supabase llega por Realtime y se recarga al momento.
 * (La RLS ya solo deja ver a la gente de tu reto.)
 */
export function useCompaneros(dia: number) {
  const { session } = useAuth()
  const uid = session!.user.id
  const [perfiles, setPerfiles] = useState<Profile[]>([])
  const [series, setSeries] = useState<DailySet[]>([])
  const [castigos, setCastigos] = useState<Castigo[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const idsRef = useRef<string[]>([])

  const cargarPerfiles = useCallback(async () => {
    const { data } = await sb().from('profiles').select('*').neq('id', uid).order('created_at')
    const lista = (data as Profile[]) ?? []
    setPerfiles(lista)
    idsRef.current = lista.map((p) => p.id)
    return lista
  }, [uid])

  const cargarSeries = useCallback(async () => {
    const ids = idsRef.current
    if (ids.length === 0) {
      setSeries([])
      setCargando(false)
      return
    }
    const { data } = await sb()
      .from('daily_sets')
      .select('*')
      .in('user_id', ids)
      .in('dia', [dia - 1, dia])
      .order('numero_serie')
    setSeries((data as DailySet[]) ?? [])
    setCargando(false)
  }, [dia])

  const cargarCastigos = useCallback(async () => {
    const { data } = await sb().from('castigos').select('*').order('created_at', { ascending: false })
    setCastigos((data as Castigo[]) ?? [])
  }, [])

  useEffect(() => {
    // Nombre único: en desarrollo React monta los efectos dos veces
    const canal = sb().channel(`hoy-${uid}-${dia}-${Math.random().toString(36).slice(2)}`)

    void (async () => {
      await cargarPerfiles()
      void cargarCastigos()
      await cargarSeries()
    })()

    canal
      // Series: filtramos en cliente (los DELETE no traen user_id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_sets' }, (p) => {
        const fila = (p.new ?? p.old) as Partial<DailySet>
        if (fila.user_id === undefined || idsRef.current.includes(fila.user_id)) void cargarSeries()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'castigos' }, () => void cargarCastigos())
      // Si alguien se une o cambia algo de su perfil mientras miras la pantalla
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void cargarPerfiles().then(() => cargarSeries())
      })
      .subscribe()

    // Al volver a la app (desde segundo plano) refrescamos por si se perdió algún evento
    const alVolver = () => {
      if (document.visibilityState === 'visible') {
        void cargarPerfiles().then(() => cargarSeries())
        void cargarCastigos()
      }
    }
    document.addEventListener('visibilitychange', alVolver)

    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      void sb().removeChannel(canal)
    }
  }, [uid, dia, cargarPerfiles, cargarSeries, cargarCastigos])

  /** Poner un minicastigo a un compañero por el día que falló */
  const ponerCastigo = useCallback(
    async (userId: string, diaFallado: number, descripcion: string) => {
      setError('')
      const { error } = await sb()
        .from('castigos')
        .insert({ user_id: userId, dia: diaFallado, elegido_por: uid, descripcion: descripcion.trim() })
      if (error) setError(error.code === '23505' ? 'Ya tiene castigo para ese día' : error.message)
      await cargarCastigos()
    },
    [uid, cargarCastigos],
  )

  /** Marcar como cumplido un castigo que me han puesto */
  const cumplirCastigo = useCallback(
    async (id: number) => {
      setCastigos((l) => l.map((c) => (c.id === id ? { ...c, cumplido: true } : c)))
      const { error } = await sb().from('castigos').update({ cumplido: true }).eq('id', id)
      if (error) setError(error.message)
      await cargarCastigos()
    },
    [cargarCastigos],
  )

  /** Mandar un "🔥 vamos" a un compañero */
  const animar = useCallback(
    async (userId: string, emoji = '🔥') => {
      const { error } = await sb().from('cheers').insert({ from_user: uid, to_user: userId, emoji })
      if (error) setError(error.message)
      return !error
    },
    [uid],
  )

  const companeros: Companero[] = perfiles.map((perfil) => ({
    perfil,
    hoy: series.filter((s) => s.user_id === perfil.id && s.dia === dia),
    ayer: series.filter((s) => s.user_id === perfil.id && s.dia === dia - 1),
  }))

  return {
    animar,
    cargando,
    error,
    companeros,
    /** Nombre de cada persona del grupo (para los castigos) */
    nombres: Object.fromEntries(perfiles.map((p) => [p.id, p.nombre])) as Record<string, string>,
    /** Castigos que me han puesto a mí */
    misCastigos: castigos.filter((c) => c.user_id === uid),
    /** Castigos de cada compañero */
    castigosDe: (userId: string) => castigos.filter((c) => c.user_id === userId),
    ponerCastigo,
    cumplirCastigo,
  }
}
