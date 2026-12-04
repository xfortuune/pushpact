import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { Castigo, DailySet, Profile } from '../lib/types'

/**
 * Datos del compañero de reto en tiempo real:
 * - sus series de hoy y de ayer
 * - los castigos (los que le pones tú y los que te pone él)
 * Cualquier cambio en Supabase llega por Realtime y se recarga al momento.
 */
export function useAmigo(dia: number) {
  const { session } = useAuth()
  const uid = session!.user.id
  const [amigo, setAmigo] = useState<Profile | null>(null)
  const [hoy, setHoy] = useState<DailySet[]>([])
  const [ayer, setAyer] = useState<DailySet[]>([])
  const [castigos, setCastigos] = useState<Castigo[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  // Buscar al amigo (el otro perfil)
  const cargarAmigo = useCallback(async () => {
    const { data } = await sb().from('profiles').select('*').neq('id', uid).limit(1).maybeSingle()
    setAmigo((data as Profile) ?? null)
    if (!data) setCargando(false)
    return (data as Profile) ?? null
  }, [uid])

  const cargarSeries = useCallback(
    async (amigoId: string) => {
      const { data } = await sb()
        .from('daily_sets')
        .select('*')
        .eq('user_id', amigoId)
        .in('dia', [dia - 1, dia])
        .order('numero_serie')
      const filas = (data as DailySet[]) ?? []
      setHoy(filas.filter((s) => s.dia === dia))
      setAyer(filas.filter((s) => s.dia === dia - 1))
      setCargando(false)
    },
    [dia],
  )

  const cargarCastigos = useCallback(async () => {
    const { data } = await sb().from('castigos').select('*').order('created_at', { ascending: false })
    setCastigos((data as Castigo[]) ?? [])
  }, [])

  useEffect(() => {
    let amigoId: string | null = null
    // Nombre único: en desarrollo React monta los efectos dos veces
    const canal = sb().channel(`hoy-${uid}-${dia}-${Math.random().toString(36).slice(2)}`)

    void (async () => {
      const a = await cargarAmigo()
      void cargarCastigos()
      if (!a) return
      amigoId = a.id
      await cargarSeries(a.id)
    })()

    canal
      // Series: filtramos en cliente (los DELETE no traen user_id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_sets' }, (p) => {
        const fila = (p.new ?? p.old) as Partial<DailySet>
        if (amigoId && (fila.user_id === amigoId || fila.user_id === undefined)) void cargarSeries(amigoId)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'castigos' }, () => void cargarCastigos())
      // Si el amigo se registra mientras miras la pantalla
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, () => {
        void cargarAmigo().then((a) => {
          if (a) {
            amigoId = a.id
            void cargarSeries(a.id)
          }
        })
      })
      .subscribe()

    // Al volver a la app (desde segundo plano) refrescamos por si se perdió algún evento
    const alVolver = () => {
      if (document.visibilityState === 'visible' && amigoId) {
        void cargarSeries(amigoId)
        void cargarCastigos()
      }
    }
    document.addEventListener('visibilitychange', alVolver)

    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      void sb().removeChannel(canal)
    }
  }, [uid, dia, cargarAmigo, cargarSeries, cargarCastigos])

  /** Poner un minicastigo al amigo por el día que falló */
  const ponerCastigo = useCallback(
    async (diaFallado: number, descripcion: string) => {
      if (!amigo) return
      setError('')
      const { error } = await sb()
        .from('castigos')
        .insert({ user_id: amigo.id, dia: diaFallado, elegido_por: uid, descripcion: descripcion.trim() })
      if (error) setError(error.code === '23505' ? 'Ya tiene castigo para ese día' : error.message)
      await cargarCastigos()
    },
    [amigo, uid, cargarCastigos],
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

  /** Mandar un "🔥 vamos" al amigo */
  const animar = useCallback(
    async (emoji = '🔥') => {
      if (!amigo) return false
      const { error } = await sb().from('cheers').insert({ from_user: uid, to_user: amigo.id, emoji })
      if (error) setError(error.message)
      return !error
    },
    [amigo, uid],
  )

  return {
    animar,
    cargando,
    error,
    amigo,
    hoy,
    ayer,
    /** Castigos que me han puesto a mí */
    misCastigos: castigos.filter((c) => c.user_id === uid),
    /** Castigos que le he puesto yo al amigo */
    castigosAmigo: castigos.filter((c) => amigo && c.user_id === amigo.id),
    ponerCastigo,
    cumplirCastigo,
  }
}
