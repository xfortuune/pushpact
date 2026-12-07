import { useCallback, useEffect, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import { maxParaDia, planDelDia, repsCastigo } from '../lib/plan'
import { diaCompleto } from '../lib/estadoDia'
import { configDificultad } from '../config/planConfig'
import type { DailySet } from '../lib/types'

type Fila = Omit<DailySet, 'updated_at'>

/** Filas objetivo de un día según el plan (+ serie castigo si toca) */
function filasDelPlan(
  uid: string,
  dia: number,
  maxBase: number,
  conCastigo: boolean,
  dificultad: string,
  estilo: string,
): Fila[] {
  const plan = planDelDia(dia, maxBase, dificultad, estilo)
  const filas: Fila[] = plan.series.map((reps, i) => ({
    user_id: uid,
    dia,
    numero_serie: i + 1,
    reps_objetivo: reps,
    reps_hechas: 0,
    completada: false,
    es_castigo: false,
  }))
  if (conCastigo) {
    filas.push({
      user_id: uid,
      dia,
      numero_serie: filas.length + 1,
      reps_objetivo: repsCastigo(maxBase),
      reps_hechas: 0,
      completada: false,
      es_castigo: true,
    })
  }
  return filas
}

const ordenar = (s: DailySet[]) => [...s].sort((a, b) => a.numero_serie - b.numero_serie)

/**
 * Series de hoy y de ayer del usuario actual.
 * - Crea las series de hoy la primera vez que se abre el día.
 * - Añade la serie castigo si ayer no se completó (y la quita si lo recuperas con comodín).
 * - Guarda cada cambio al instante (con actualización optimista).
 */
export function useDia(dia: number) {
  const { session, tests, reto, profile } = useAuth()
  const dif = configDificultad(reto?.dificultad)
  const difRef = useRef(dif)
  difRef.current = dif
  const difNombre = useRef<string>('moderada')
  difNombre.current = reto?.dificultad ?? 'moderada'
  const estilo = profile?.estilo ?? 'series'
  const estiloRef = useRef(estilo)
  estiloRef.current = estilo
  const uid = session!.user.id
  const [hoy, setHoy] = useState<DailySet[]>([])
  const [ayer, setAyer] = useState<DailySet[]>([])
  const [comodines, setComodines] = useState<number[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const testsRef = useRef(tests)
  testsRef.current = tests

  const cargar = useCallback(async () => {
    setError('')
    const [sets, com] = await Promise.all([
      sb().from('daily_sets').select('*').eq('user_id', uid).in('dia', [dia - 1, dia]),
      sb().from('comodines').select('dia').eq('user_id', uid),
    ])
    if (sets.error) return setError(sets.error.message)
    let filasHoy = (sets.data as DailySet[]).filter((s) => s.dia === dia)
    const filasAyer = (sets.data as DailySet[]).filter((s) => s.dia === dia - 1)
    const ayerOk = dia === 1 || diaCompleto(filasAyer)

    const maxBase = maxParaDia(dia, testsRef.current)
    // Si cambiaste de estilo y aún no has empezado hoy, se rehace el día con el estilo nuevo
    if (filasHoy.length > 0 && maxBase != null && !filasHoy.some((s) => s.completada || s.reps_hechas > 0)) {
      const esperado = planDelDia(dia, maxBase, difNombre.current, estilo).series
      const actual = ordenar(filasHoy.filter((s) => !s.es_castigo)).map((s) => s.reps_objetivo)
      if (esperado.join() !== actual.join()) {
        const del = await sb().from('daily_sets').delete().eq('user_id', uid).eq('dia', dia)
        if (del.error) return setError(del.error.message)
        filasHoy = []
      }
    }

    if (filasHoy.length === 0 && maxBase != null) {
      // Primera vez que se abre hoy: crear las series del plan
      const nuevas = filasDelPlan(
        uid,
        dia,
        maxBase,
        !ayerOk && difRef.current.serieCastigo,
        difNombre.current,
        estilo,
      )
      const ins = await sb()
        .from('daily_sets')
        .upsert(nuevas, { onConflict: 'user_id,dia,numero_serie', ignoreDuplicates: true })
        .select()
      if (ins.error) return setError(ins.error.message)
      const re = await sb().from('daily_sets').select('*').eq('user_id', uid).eq('dia', dia)
      filasHoy = (re.data as DailySet[]) ?? []
    } else if (ayerOk && filasHoy.some((s) => s.es_castigo)) {
      // Ayer se recuperó con comodín: fuera la serie castigo
      await sb().from('daily_sets').delete().eq('user_id', uid).eq('dia', dia).eq('es_castigo', true)
      filasHoy = filasHoy.filter((s) => !s.es_castigo)
    }

    setHoy(ordenar(filasHoy))
    setAyer(ordenar(filasAyer))
    setComodines(((com.data as { dia: number }[]) ?? []).map((c) => c.dia))
    setCargando(false)
  }, [uid, dia, estilo])

  useEffect(() => {
    void cargar()
  }, [cargar])

  /** Guarda un cambio en una serie (de hoy o de ayer) al instante */
  const guardarSerie = useCallback(
    async (serie: DailySet, cambios: Pick<DailySet, 'reps_hechas' | 'completada'>) => {
      const setter = serie.dia === dia ? setHoy : setAyer
      const actualizar = (lista: DailySet[], valores: Partial<DailySet>) =>
        lista.map((s) => (s.numero_serie === serie.numero_serie ? { ...s, ...valores } : s))

      setter((l) => actualizar(l, cambios)) // optimista
      const { error } = await sb()
        .from('daily_sets')
        .update({ ...cambios, updated_at: new Date().toISOString() })
        .eq('user_id', uid)
        .eq('dia', serie.dia)
        .eq('numero_serie', serie.numero_serie)
      if (error) {
        setter((l) => actualizar(l, { reps_hechas: serie.reps_hechas, completada: serie.completada }))
        setError('No se ha podido guardar. ¿Tienes conexión?')
      } else if (serie.dia === dia - 1) {
        // Si con esto ayer queda completo, recargar para quitar la serie castigo
        void cargar()
      }
    },
    [uid, dia, cargar],
  )

  /** Marca / desmarca una serie como hecha con todas sus reps */
  const alternar = useCallback(
    (serie: DailySet) =>
      guardarSerie(
        serie,
        serie.completada
          ? { completada: false, reps_hechas: 0 }
          : { completada: true, reps_hechas: serie.reps_objetivo },
      ),
    [guardarSerie],
  )

  /** Guarda cuántas reps se hicieron de verdad en una serie */
  const ponerReps = useCallback(
    (serie: DailySet, reps: number) => guardarSerie(serie, { completada: true, reps_hechas: reps }),
    [guardarSerie],
  )

  /** Gasta un comodín para poder completar el día de ayer */
  const usarComodin = useCallback(async () => {
    setError('')
    const { error } = await sb().from('comodines').insert({ user_id: uid, dia: dia - 1 })
    if (error) return setError(error.message)
    const maxAyer = maxParaDia(dia - 1, testsRef.current)
    if (ayer.length === 0 && maxAyer != null) {
      // Ayer ni se abrió la app: crear sus series (sin castigo)
      const ins = await sb()
        .from('daily_sets')
        .upsert(filasDelPlan(uid, dia - 1, maxAyer, false, difNombre.current, estiloRef.current), {
          onConflict: 'user_id,dia,numero_serie',
          ignoreDuplicates: true,
        })
      if (ins.error) setError(ins.error.message)
    }
    await cargar()
  }, [uid, dia, ayer.length, cargar])

  const ayerCompleto = dia === 1 || diaCompleto(ayer)
  const comodinesRestantes = Math.max(0, dif.comodines - comodines.length)

  return {
    cargando,
    error,
    hoy,
    ayer,
    hoyCompleto: diaCompleto(hoy),
    ayerCompleto,
    /** Ayer quedó sin hacer y aún se puede recuperar */
    puedeUsarComodin: !cargando && dia > 1 && !ayerCompleto && !comodines.includes(dia - 1) && comodinesRestantes > 0,
    /** Comodín ya gastado para ayer: se pueden marcar sus series */
    ayerDesbloqueado: comodines.includes(dia - 1),
    comodinesRestantes,
    alternar,
    ponerReps,
    usarComodin,
    recargar: cargar,
  }
}
