import { useCallback, useEffect, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import { fechaDeDia } from '../lib/dates'
import { conDia, diaEntrada } from '../lib/partidas'
import type { Castigo, DailySet, Pase, Profile } from '../lib/types'

export interface Companero {
  perfil: Profile
  /** Día del reto en que empezó (1, o más si se unió a mitad) */
  entrada: number
  paseHoy: Pase | null
  paseAyer: Pase | null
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
  const { session, reto } = useAuth()
  const uid = session!.user.id
  const retoId = reto?.id ?? ''
  const inicio = reto?.fecha_inicio ?? '2000-01-01'
  const fechaHoy = fechaDeDia(inicio, dia)
  const fechaAyer = fechaDeDia(inicio, dia - 1)
  const [perfiles, setPerfiles] = useState<Profile[]>([])
  const [series, setSeries] = useState<DailySet[]>([])
  const [castigos, setCastigos] = useState<Castigo[]>([])
  const [entradas, setEntradas] = useState<Record<string, number>>({})
  const [pases, setPases] = useState<Pase[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const idsRef = useRef<string[]>([])

  const cargarPerfiles = useCallback(async () => {
    // Los de esta partida (menos yo)
    const { data: miembros } = await sb()
      .from('partidas')
      .select('user_id, desde')
      .eq('reto_id', retoId)
      .neq('user_id', uid)
    const lista0 = (miembros as { user_id: string; desde: string | null }[]) ?? []
    const ids = lista0.map((m) => m.user_id)
    setEntradas(Object.fromEntries(lista0.map((m) => [m.user_id, diaEntrada(inicio, m.desde)])))
    const { data } = ids.length
      ? await sb().from('profiles').select('*').in('id', ids).order('created_at')
      : { data: [] }
    const lista = (data as Profile[]) ?? []
    setPerfiles(lista)
    idsRef.current = lista.map((p) => p.id)
    return lista
  }, [uid, retoId, inicio])

  const cargarSeries = useCallback(async () => {
    const ids = idsRef.current
    if (ids.length === 0) {
      setSeries([])
      setCargando(false)
      return
    }
    const [{ data }, pa] = await Promise.all([
      sb().from('daily_sets').select('*').in('user_id', ids).in('fecha', [fechaAyer, fechaHoy]).order('numero_serie'),
      sb().from('pases').select('*').in('user_id', ids).in('fecha', [fechaAyer, fechaHoy]),
    ])
    setSeries(conDia((data as Omit<DailySet, 'dia'>[]) ?? [], inicio))
    setPases((pa.data as Pase[]) ?? [])
    setCargando(false)
  }, [fechaHoy, fechaAyer, inicio])

  const cargarCastigos = useCallback(async () => {
    const { data } = await sb()
      .from('castigos')
      .select('*')
      .eq('reto_id', retoId)
      .order('created_at', { ascending: false })
    setCastigos((data as Castigo[]) ?? [])
  }, [retoId])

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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pases' }, () => void cargarSeries())
      // Si alguien se une a la partida mientras miras la pantalla
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partidas' }, () => {
        void cargarPerfiles().then(() => cargarSeries())
      })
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
  }, [uid, dia, retoId, cargarPerfiles, cargarSeries, cargarCastigos])

  /** Poner un minicastigo a un compañero por el día que falló */
  const ponerCastigo = useCallback(
    async (userId: string, diaFallado: number, descripcion: string) => {
      setError('')
      const { error } = await sb()
        .from('castigos')
        .insert({ reto_id: retoId, user_id: userId, dia: diaFallado, elegido_por: uid, descripcion: descripcion.trim() })
      if (error) setError(error.code === '23505' ? 'Ya tiene castigo para ese día' : error.message)
      await cargarCastigos()
    },
    [uid, retoId, cargarCastigos],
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
    entrada: entradas[perfil.id] ?? 1,
    paseHoy: pases.find((p) => p.user_id === perfil.id && p.fecha === fechaHoy) ?? null,
    paseAyer: pases.find((p) => p.user_id === perfil.id && p.fecha === fechaAyer) ?? null,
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
