import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import { todasLasSeries, EVENTO_PROGRESO } from '../lib/datos'
import { calcularEstadisticas, pasesPorDia } from '../lib/stats'
import type { Pase } from '../lib/types'
import { diaDelReto } from '../lib/dates'
import { conDia, diaDeFecha, diaEntrada, testsConDia, type TestBD } from '../lib/partidas'
import { insignias, type Insignia } from '../config/insignias'
import { MUSCULOS, rangoDeXp, type Rango } from '../config/rangos'
import { cargarRangos } from './useRangos'

export interface Cheer {
  id: number
  from_user: string
  to_user: string
  emoji: string
  visto_at: string | null
  created_at: string
}

/** Ánimos que me han mandado y aún no he visto (en tiempo real) */
export function useCheersRecibidos() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [pendientes, setPendientes] = useState<Cheer[]>([])

  const cargar = useCallback(async () => {
    const { data } = await sb()
      .from('cheers')
      .select('*')
      .eq('to_user', uid)
      .is('visto_at', null)
      .order('created_at')
    setPendientes((data as Cheer[]) ?? [])
  }, [uid])

  useEffect(() => {
    void cargar()
    const canal = sb()
      .channel(`cheers-${uid}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cheers', filter: `to_user=eq.${uid}` },
        (p) => {
          setPendientes((l) => [...l, p.new as Cheer])
          navigator.vibrate?.([80, 60, 80])
        },
      )
      .subscribe()
    const alVolver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      void sb().removeChannel(canal)
    }
  }, [uid, cargar])

  /** Marca todos como vistos */
  const marcarVistos = useCallback(async () => {
    const ids = pendientes.map((c) => c.id)
    setPendientes([])
    if (ids.length) await sb().from('cheers').update({ visto_at: new Date().toISOString() }).in('id', ids)
  }, [pendientes])

  return { pendientes, marcarVistos }
}

/**
 * Comprueba qué insignias has conseguido y guarda las nuevas.
 * Se ejecuta al abrir la app, al volver a ella y cada vez que hay progreso (día completado, re-test).
 */
export function useRevisarInsignias() {
  const { session, reto } = useAuth()
  const uid = session!.user.id
  const [nuevas, setNuevas] = useState<Insignia[]>([])

  const revisar = useCallback(async () => {
    if (!reto) return
    try {
      const [series, tests, ya, pa] = await Promise.all([
        todasLasSeries(uid),
        sb().from('tests').select('*').eq('user_id', uid).order('fecha'),
        sb().from('insignias').select('codigo').eq('user_id', uid).eq('reto_id', reto.id),
        sb().from('pases').select('*').eq('user_id', uid),
      ])
      const tengo = new Set(((ya.data as { codigo: string }[]) ?? []).map((x) => x.codigo))
      // Las insignias son de cada partida: solo cuenta lo que cae dentro de ella
      const dentro = series.filter((s) => {
        const d = diaDeFecha(reto.fecha_inicio, s.fecha)
        return d >= 1 && d <= reto.duracion
      })
      const stats = calcularEstadisticas(
        conDia(dentro, reto.fecha_inicio),
        diaDelReto(reto.fecha_inicio),
        reto.duracion,
        diaEntrada(reto.fecha_inicio, reto.desde),
        pasesPorDia((pa.data as Pase[]) ?? [], reto.fecha_inicio),
      )
      const ctx = { stats, tests: testsConDia((tests.data as TestBD[]) ?? [], reto.fecha_inicio) }
      const ganadas = insignias.filter((i) => !tengo.has(i.codigo) && i.conseguida(ctx))
      if (ganadas.length === 0) return
      const { error } = await sb()
        .from('insignias')
        .upsert(
          ganadas.map((i) => ({ user_id: uid, reto_id: reto.id, codigo: i.codigo })),
          { onConflict: 'user_id,reto_id,codigo', ignoreDuplicates: true },
        )
      if (!error) setNuevas((l) => [...l, ...ganadas])
    } catch {
      // Sin conexión: ya se revisará la próxima vez
    }
  }, [uid, reto])

  useEffect(() => {
    void revisar()
    const alVolver = () => document.visibilityState === 'visible' && void revisar()
    const alProgresar = () => void revisar()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener(EVENTO_PROGRESO, alProgresar)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener(EVENTO_PROGRESO, alProgresar)
    }
  }, [revisar])

  const descartar = useCallback(() => setNuevas((l) => l.slice(1)), [])
  return { nueva: nuevas[0] ?? null, descartar }
}

export interface SubidaRango {
  /** "General", "Pecho", "Tríceps"… */
  que: string
  emoji: string
  rango: Rango
}

/**
 * Avisa cuando subes de rango (general o de algún músculo).
 * Guarda en este móvil el último rango visto; la primera vez solo lo apunta.
 */
export function useSubidaRango() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [subidas, setSubidas] = useState<SubidaRango[]>([])

  const revisar = useCallback(async () => {
    try {
      const xp = (await cargarRangos([uid]))[uid]
      if (!xp) return
      const actuales: { que: string; emoji: string; rango: Rango }[] = [
        { que: 'General', emoji: '🏆', rango: rangoDeXp(xp.flexiones) },
        ...MUSCULOS.map((m) => ({ que: m.nombre, emoji: m.emoji, rango: rangoDeXp(xp[m.codigo]) })),
      ]
      const clave = `pushpact:rangos:${uid}`
      const antes = JSON.parse(localStorage.getItem(clave) ?? 'null') as Record<string, number> | null
      localStorage.setItem(clave, JSON.stringify(Object.fromEntries(actuales.map((a) => [a.que, a.rango.nivel]))))
      if (!antes) return
      const nuevas = actuales.filter((a) => a.rango.nivel > (antes[a.que] ?? a.rango.nivel))
      if (nuevas.length) setSubidas((l) => [...l, ...nuevas])
    } catch {
      /* sin conexión: ya se revisará */
    }
  }, [uid])

  useEffect(() => {
    void revisar()
    window.addEventListener(EVENTO_PROGRESO, revisar)
    return () => window.removeEventListener(EVENTO_PROGRESO, revisar)
  }, [revisar])

  return { subida: subidas[0] ?? null, descartar: () => setSubidas((l) => l.slice(1)) }
}
