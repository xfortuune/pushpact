import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import { repsCastigo } from '../lib/plan'
import { diaCompleto } from '../lib/estadoDia'
import { fechaDeDia } from '../lib/dates'
import { conDia, entrenoDeFecha, sumarDias, type Entreno } from '../lib/partidas'
import { configDificultad } from '../config/planConfig'
import type { DailySet, Reto } from '../lib/types'

type FilaBD = Omit<DailySet, 'updated_at' | 'dia'>

/** Filas objetivo del entreno de una fecha (+ serie castigo si toca) */
function filasDelEntreno(uid: string, fecha: string, e: Entreno, conCastigo: boolean): FilaBD[] {
  const filas: FilaBD[] = e.plan.series.map((reps, i) => ({
    user_id: uid,
    fecha,
    numero_serie: i + 1,
    reps_objetivo: reps,
    reps_hechas: 0,
    completada: false,
    es_castigo: false,
    variante: e.plan.variantes[i] ?? null,
  }))
  if (conCastigo) {
    filas.push({
      user_id: uid,
      fecha,
      numero_serie: filas.length + 1,
      reps_objetivo: repsCastigo(e.max),
      reps_hechas: 0,
      completada: false,
      es_castigo: true,
      variante: null,
    })
  }
  return filas
}

const ordenar = (s: DailySet[]) => [...s].sort((a, b) => a.numero_serie - b.numero_serie)

interface ComodinBD {
  reto_id: string
  dia: number
}

/** Fecha a la que corresponde un comodín (día de su partida) */
const fechaComodin = (c: ComodinBD, retos: Reto[]) => {
  const r = retos.find((x) => x.id === c.reto_id)
  return r ? fechaDeDia(r.fecha_inicio, c.dia) : null
}

/**
 * Entreno de hoy y de ayer del usuario actual, visto desde la partida elegida.
 * - El entreno es UNO por fecha para todas tus partidas (el más exigente).
 * - Crea las series de hoy la primera vez que se abre el día.
 * - Añade la serie castigo si ayer no se completó (y la quita si lo recuperas con comodín).
 * - Guarda cada cambio al instante (con actualización optimista).
 */
export function useDia(dia: number) {
  const { session, testsBD, reto, retos, profile } = useAuth()
  const uid = session!.user.id
  const dif = configDificultad(reto?.dificultad)
  const estilo = profile?.estilo ?? 'series'
  const inicio = reto?.fecha_inicio ?? '2000-01-01'
  const fechaHoy = fechaDeDia(inicio, dia)
  const fechaAyer = sumarDias(fechaHoy, -1)

  const entreno = useMemo(() => entrenoDeFecha(fechaHoy, retos, testsBD, estilo), [fechaHoy, retos, testsBD, estilo])
  const entrenoAyer = useMemo(
    () => entrenoDeFecha(fechaAyer, retos, testsBD, estilo),
    [fechaAyer, retos, testsBD, estilo],
  )
  const refs = useRef({ entreno, entrenoAyer, retos })
  refs.current = { entreno, entrenoAyer, retos }
  // Para recargar cuando cambia el plan del día (estilo, nuevas partidas, re-test…)
  const firma = `${entreno?.plan.series.join()}${entreno?.plan.variantes.join()}|${entreno?.serieCastigo}|${entrenoAyer ? 1 : 0}`

  const [hoy, setHoy] = useState<DailySet[]>([])
  const [ayer, setAyer] = useState<DailySet[]>([])
  const [comodines, setComodines] = useState<ComodinBD[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setError('')
    const { entreno, entrenoAyer, retos } = refs.current
    const [sets, com] = await Promise.all([
      sb().from('daily_sets').select('*').eq('user_id', uid).in('fecha', [fechaAyer, fechaHoy]),
      sb().from('comodines').select('reto_id, dia').eq('user_id', uid),
    ])
    if (sets.error) return setError(sets.error.message)
    const filas = conDia((sets.data as Omit<DailySet, 'dia'>[]) ?? [], inicio)
    let filasHoy = filas.filter((s) => s.fecha === fechaHoy)
    const filasAyer = filas.filter((s) => s.fecha === fechaAyer)
    // Ayer cuenta como fallado solo si alguna partida estaba en marcha
    const ayerOk = !entrenoAyer || diaCompleto(filasAyer)
    const conCastigo = !ayerOk && !!entreno?.serieCastigo

    // Si aún no has empezado hoy y el entreno ha cambiado (estilo, partidas…), se rehace
    if (entreno && filasHoy.length > 0 && !filasHoy.some((s) => s.completada || s.reps_hechas > 0)) {
      const esperado =
        entreno.plan.series.map((r, i) => `${r}${entreno.plan.variantes[i] ?? ''}`).join() + (conCastigo ? '+c' : '')
      const actual =
        ordenar(filasHoy.filter((s) => !s.es_castigo))
          .map((s) => `${s.reps_objetivo}${s.variante ?? ''}`)
          .join() + (filasHoy.some((s) => s.es_castigo) ? '+c' : '')
      if (esperado !== actual) {
        const del = await sb().from('daily_sets').delete().eq('user_id', uid).eq('fecha', fechaHoy)
        if (del.error) return setError(del.error.message)
        filasHoy = []
      }
    }

    if (filasHoy.length === 0 && entreno) {
      // Primera vez que se abre hoy: crear las series del entreno
      const ins = await sb()
        .from('daily_sets')
        .upsert(filasDelEntreno(uid, fechaHoy, entreno, conCastigo), {
          onConflict: 'user_id,fecha,numero_serie',
          ignoreDuplicates: true,
        })
      if (ins.error) return setError(ins.error.message)
      const re = await sb().from('daily_sets').select('*').eq('user_id', uid).eq('fecha', fechaHoy)
      filasHoy = conDia((re.data as Omit<DailySet, 'dia'>[]) ?? [], inicio)
    } else if (ayerOk && filasHoy.some((s) => s.es_castigo)) {
      // Ayer se recuperó con comodín: fuera la serie castigo
      await sb().from('daily_sets').delete().eq('user_id', uid).eq('fecha', fechaHoy).eq('es_castigo', true)
      filasHoy = filasHoy.filter((s) => !s.es_castigo)
    }

    setHoy(ordenar(filasHoy))
    setAyer(ordenar(filasAyer))
    setComodines(((com.data as ComodinBD[]) ?? []).filter((c) => retos.some((r) => r.id === c.reto_id)))
    setCargando(false)
  }, [uid, fechaHoy, fechaAyer, inicio, firma]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void cargar()
  }, [cargar])

  /** Guarda un cambio en una serie (de hoy o de ayer) al instante */
  const guardarSerie = useCallback(
    async (serie: DailySet, cambios: Pick<DailySet, 'reps_hechas' | 'completada'>) => {
      const setter = serie.fecha === fechaHoy ? setHoy : setAyer
      const actualizar = (lista: DailySet[], valores: Partial<DailySet>) =>
        lista.map((s) => (s.numero_serie === serie.numero_serie ? { ...s, ...valores } : s))

      setter((l) => actualizar(l, cambios)) // optimista
      const { error } = await sb()
        .from('daily_sets')
        .update({ ...cambios, updated_at: new Date().toISOString() })
        .eq('user_id', uid)
        .eq('fecha', serie.fecha)
        .eq('numero_serie', serie.numero_serie)
      if (error) {
        setter((l) => actualizar(l, { reps_hechas: serie.reps_hechas, completada: serie.completada }))
        setError('No se ha podido guardar. ¿Tienes conexión?')
      } else if (serie.fecha === fechaAyer) {
        // Si con esto ayer queda completo, recargar para quitar la serie castigo
        void cargar()
      }
    },
    [uid, fechaHoy, fechaAyer, cargar],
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

  /** Gasta un comodín (de esta partida) para poder completar el día de ayer */
  const usarComodin = useCallback(async () => {
    if (!reto) return
    setError('')
    const { error } = await sb().from('comodines').insert({ user_id: uid, reto_id: reto.id, dia: dia - 1 })
    if (error) return setError(error.message)
    const e = refs.current.entrenoAyer
    if (ayer.length === 0 && e) {
      // Ayer ni se abrió la app: crear sus series (sin castigo)
      const ins = await sb()
        .from('daily_sets')
        .upsert(filasDelEntreno(uid, fechaAyer, e, false), {
          onConflict: 'user_id,fecha,numero_serie',
          ignoreDuplicates: true,
        })
      if (ins.error) setError(ins.error.message)
    }
    await cargar()
  }, [uid, reto, dia, fechaAyer, ayer.length, cargar])

  const ayerCompleto = dia === 1 || diaCompleto(ayer)
  const deEstaPartida = comodines.filter((c) => c.reto_id === reto?.id)
  const comodinesRestantes = Math.max(0, dif.comodines - deEstaPartida.length)
  // El comodín de cualquier partida desbloquea el entreno de ayer (es el mismo en todas)
  const ayerDesbloqueado = comodines.some((c) => fechaComodin(c, retos) === fechaAyer)

  return {
    cargando,
    error,
    hoy,
    ayer,
    /** El entreno de hoy: de qué partida sale el plan y en cuántas cuenta */
    entreno,
    hoyCompleto: diaCompleto(hoy),
    ayerCompleto,
    /** Ayer quedó sin hacer y aún se puede recuperar */
    puedeUsarComodin: !cargando && dia > 1 && !ayerCompleto && !ayerDesbloqueado && comodinesRestantes > 0,
    /** Comodín ya gastado para ayer: se pueden marcar sus series */
    ayerDesbloqueado,
    comodinesRestantes,
    alternar,
    ponerReps,
    usarComodin,
    recargar: cargar,
  }
}
