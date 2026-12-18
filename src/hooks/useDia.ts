import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from './useAuth'
import { repsCastigo } from '../lib/plan'
import { diaCompleto } from '../lib/estadoDia'
import { fechaDeDia } from '../lib/dates'
import { conDia, entrenoDeFecha, sumarDias, type Entreno } from '../lib/partidas'
import {
  ampliadoVigente,
  chillRestante,
  nocturnoParaAyerPosible,
  nocturnosRestantes,
  paseCubreDia,
} from '../lib/pases'
import { comprimirFoto } from '../lib/fotos'
import { configDificultad, planConfig } from '../config/planConfig'
import type { DailySet, Pase, Reto } from '../lib/types'

type FilaBD = Omit<DailySet, 'updated_at' | 'dia'>

/** Filas objetivo del entreno de una fecha (+ serie castigo si toca, + series de turnos de noche repartidos) */
function filasDelEntreno(uid: string, fecha: string, e: Entreno, conCastigo: boolean, deudas: number[] = []): FilaBD[] {
  const base = { user_id: uid, fecha, reps_hechas: 0, completada: false, es_castigo: false, es_deuda: false, variante: null }
  const filas: FilaBD[] = e.plan.series.map((reps, i) => ({
    ...base,
    numero_serie: i + 1,
    reps_objetivo: reps,
    variante: e.plan.variantes[i] ?? null,
  }))
  if (conCastigo) {
    filas.push({ ...base, numero_serie: filas.length + 1, reps_objetivo: repsCastigo(e.max), es_castigo: true })
  }
  for (const d of deudas) filas.push({ ...base, numero_serie: filas.length + 1, reps_objetivo: d, es_deuda: true })
  return filas
}

const ordenar = (s: DailySet[]) => [...s].sort((a, b) => a.numero_serie - b.numero_serie)
const empezado = (s: DailySet[]) => s.some((x) => x.completada || x.reps_hechas > 0)

/** Reps que quedan de un día que se repartió por turno de noche, en cada uno de los días siguientes */
function deudaDe(pase: Pase | undefined, e: Entreno | null, filas: DailySet[]): number | null {
  if (pase?.modo !== 'repartir' || !e) return null
  const hechas = filas.reduce((a, s) => a + s.reps_hechas, 0)
  const falta = Math.max(0, e.plan.total - hechas)
  return falta > 0 ? Math.ceil(falta / planConfig.pases.diasReparto) : null
}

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
 * - Añade la serie castigo si ayer no se completó (y la quita si lo recuperas con comodín o chill pass).
 * - Pases: chill pass (descansas ese día) y nocturno (hasta las 14:00 del día siguiente, o repartido
 *   en los 2 días siguientes como series extra).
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
  const fechaAnteayer = sumarDias(fechaHoy, -2)

  const entreno = useMemo(() => entrenoDeFecha(fechaHoy, retos, testsBD, estilo), [fechaHoy, retos, testsBD, estilo])
  const entrenoAyer = useMemo(
    () => entrenoDeFecha(fechaAyer, retos, testsBD, estilo),
    [fechaAyer, retos, testsBD, estilo],
  )
  const entrenoAnteayer = useMemo(
    () => entrenoDeFecha(fechaAnteayer, retos, testsBD, estilo),
    [fechaAnteayer, retos, testsBD, estilo],
  )
  const refs = useRef({ entreno, entrenoAyer, entrenoAnteayer, retos })
  refs.current = { entreno, entrenoAyer, entrenoAnteayer, retos }
  // Para recargar cuando cambia el plan del día (estilo, nuevas partidas, re-test…)
  const firma = `${entreno?.plan.series.join()}${entreno?.plan.variantes.join()}|${entreno?.serieCastigo}|${entrenoAyer ? 1 : 0}`

  const [hoy, setHoy] = useState<DailySet[]>([])
  const [ayer, setAyer] = useState<DailySet[]>([])
  const [comodines, setComodines] = useState<ComodinBD[]>([])
  const [pases, setPases] = useState<Pase[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setError('')
    const { entreno, entrenoAyer, entrenoAnteayer, retos } = refs.current
    const [sets, com, pa] = await Promise.all([
      sb().from('daily_sets').select('*').eq('user_id', uid).in('fecha', [fechaAnteayer, fechaAyer, fechaHoy]),
      sb().from('comodines').select('reto_id, dia').eq('user_id', uid),
      sb().from('pases').select('*').eq('user_id', uid).gte('fecha', sumarDias(fechaHoy, -8)),
    ])
    if (sets.error) return setError(sets.error.message)
    const misPases = (pa.data as Pase[]) ?? []
    const paseDe = (f: string) => misPases.find((p) => p.fecha === f)
    const paseHoy = paseDe(fechaHoy)
    const paseAyer = paseDe(fechaAyer)

    const filas = conDia((sets.data as Omit<DailySet, 'dia'>[]) ?? [], inicio)
    let filasHoy = filas.filter((s) => s.fecha === fechaHoy)
    let filasAyer = filas.filter((s) => s.fecha === fechaAyer)
    const filasAnteayer = filas.filter((s) => s.fecha === fechaAnteayer)

    const ayerAmpliado = ampliadoVigente(paseAyer, fechaHoy)
    // Ayer cuenta como fallado solo si alguna partida estaba en marcha y no lo cubre un pase
    const ayerOk = !entrenoAyer || diaCompleto(filasAyer) || paseCubreDia(paseAyer) || ayerAmpliado
    const conCastigo = !ayerOk && !!entreno?.serieCastigo
    // Turnos de noche repartidos de ayer y anteayer: una serie extra cada uno
    const deudas = [
      deudaDe(paseAyer, entrenoAyer, filasAyer),
      deudaDe(paseDe(fechaAnteayer), entrenoAnteayer, filasAnteayer),
    ].filter((d): d is number => d != null)

    if (paseCubreDia(paseHoy)) {
      // Hoy descansas (chill pass o turno de noche repartido): fuera las series que no has empezado
      if (filasHoy.length > 0 && !empezado(filasHoy)) {
        const del = await sb().from('daily_sets').delete().eq('user_id', uid).eq('fecha', fechaHoy)
        if (del.error) return setError(del.error.message)
        filasHoy = []
      }
    } else {
      // Si aún no has empezado hoy y el entreno ha cambiado (estilo, partidas, pases…), se rehace
      if (entreno && filasHoy.length > 0 && !empezado(filasHoy)) {
        const esperado =
          entreno.plan.series.map((r, i) => `${r}${entreno.plan.variantes[i] ?? ''}`).join() +
          (conCastigo ? '+c' : '') +
          deudas.map((d) => `+d${d}`).join('')
        const actual =
          ordenar(filasHoy.filter((s) => !s.es_castigo && !s.es_deuda))
            .map((s) => `${s.reps_objetivo}${s.variante ?? ''}`)
            .join() +
          (filasHoy.some((s) => s.es_castigo) ? '+c' : '') +
          ordenar(filasHoy.filter((s) => s.es_deuda))
            .map((s) => `+d${s.reps_objetivo}`)
            .join('')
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
          .upsert(filasDelEntreno(uid, fechaHoy, entreno, conCastigo, deudas), {
            onConflict: 'user_id,fecha,numero_serie',
            ignoreDuplicates: true,
          })
        if (ins.error) return setError(ins.error.message)
        const re = await sb().from('daily_sets').select('*').eq('user_id', uid).eq('fecha', fechaHoy)
        filasHoy = conDia((re.data as Omit<DailySet, 'dia'>[]) ?? [], inicio)
      } else if (ayerOk && filasHoy.some((s) => s.es_castigo)) {
        // Ayer se recuperó (comodín o chill pass): fuera la serie castigo
        await sb().from('daily_sets').delete().eq('user_id', uid).eq('fecha', fechaHoy).eq('es_castigo', true)
        filasHoy = filasHoy.filter((s) => !s.es_castigo)
      }
    }

    // Turno de noche con horario ampliado: las series de ayer siguen abiertas hasta las 14:00
    if (ayerAmpliado && filasAyer.length === 0 && entrenoAyer) {
      const ins = await sb()
        .from('daily_sets')
        .upsert(filasDelEntreno(uid, fechaAyer, entrenoAyer, false), {
          onConflict: 'user_id,fecha,numero_serie',
          ignoreDuplicates: true,
        })
      if (ins.error) return setError(ins.error.message)
      const re = await sb().from('daily_sets').select('*').eq('user_id', uid).eq('fecha', fechaAyer)
      filasAyer = conDia((re.data as Omit<DailySet, 'dia'>[]) ?? [], inicio)
    }

    setHoy(ordenar(filasHoy))
    setAyer(ordenar(filasAyer))
    setPases(misPases)
    setComodines(((com.data as ComodinBD[]) ?? []).filter((c) => retos.some((r) => r.id === c.reto_id)))
    setCargando(false)
  }, [uid, fechaHoy, fechaAyer, fechaAnteayer, inicio, firma]) // eslint-disable-line react-hooks/exhaustive-deps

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

  /** Chill pass: hoy o ayer cuentan como hechos (1 por semana, de lunes a domingo) */
  const usarChill = useCallback(
    async (fecha: string) => {
      setError('')
      const { error } = await sb().from('pases').insert({ user_id: uid, fecha, tipo: 'chill' })
      if (error) return setError(error.code === '23505' ? 'Ese día ya tiene un pase.' : 'Ya has usado tu chill pass de esa semana.')
      await cargar()
    },
    [uid, cargar],
  )

  /** Pase nocturno: sube la foto del cuadrante y elige cómo hacer las flexiones de ese día */
  const usarNocturno = useCallback(
    async (fecha: string, modo: 'ampliado' | 'repartir', foto: File) => {
      setError('')
      let ruta: string | null = null
      try {
        const blob = await comprimirFoto(foto)
        ruta = `${uid}/${fecha}-${Date.now()}.jpg`
        const up = await sb().storage.from('cuadrantes').upload(ruta, blob, { contentType: 'image/jpeg' })
        if (up.error) throw up.error
        const { error } = await sb().from('pases').insert({ user_id: uid, fecha, tipo: 'nocturno', modo, foto: ruta })
        if (error) throw new Error(error.code === '23505' ? 'Ese día ya tiene un pase.' : 'Ya has usado tus 3 pases nocturnos de esa semana.')
        await cargar()
        return true
      } catch (e) {
        if (ruta) await sb().storage.from('cuadrantes').remove([ruta])
        setError(e instanceof Error ? e.message : 'No se ha podido subir el cuadrante')
        return false
      }
    },
    [uid, cargar],
  )

  /** Deshacer el pase de hoy (por si te equivocaste): vuelven las series */
  const quitarPaseHoy = useCallback(async () => {
    const p = pases.find((x) => x.fecha === fechaHoy)
    if (!p) return
    setError('')
    const { error } = await sb().from('pases').delete().eq('user_id', uid).eq('fecha', fechaHoy)
    if (error) return setError(error.message)
    if (p.foto) await sb().storage.from('cuadrantes').remove([p.foto])
    await cargar()
  }, [uid, fechaHoy, pases, cargar])

  const paseHoy = pases.find((p) => p.fecha === fechaHoy) ?? null
  const paseAyer = pases.find((p) => p.fecha === fechaAyer) ?? null
  const descansaHoy = paseCubreDia(paseHoy)
  const ayerAmpliado = ampliadoVigente(paseAyer, fechaHoy)
  const ayerCompleto = dia === 1 || diaCompleto(ayer) || paseCubreDia(paseAyer)
  const deEstaPartida = comodines.filter((c) => c.reto_id === reto?.id)
  const comodinesRestantes = Math.max(0, dif.comodines - deEstaPartida.length)
  // El comodín de cualquier partida desbloquea el entreno de ayer (es el mismo en todas)
  const ayerConComodin = comodines.some((c) => fechaComodin(c, retos) === fechaAyer)
  const ayerSinHacer = !cargando && dia > 1 && !!entrenoAyer && !ayerCompleto && !paseAyer

  return {
    cargando,
    error,
    hoy,
    ayer,
    /** El entreno de hoy: de qué partida sale el plan y en cuántas cuenta */
    entreno,
    entrenoAyer,
    hoyCompleto: diaCompleto(hoy) || descansaHoy,
    ayerCompleto,
    /** Ayer quedó sin hacer y aún se puede recuperar */
    puedeUsarComodin: ayerSinHacer && !ayerConComodin && comodinesRestantes > 0,
    /** Comodín gastado o turno de noche ampliado: se pueden marcar las series de ayer */
    ayerDesbloqueado: ayerConComodin || ayerAmpliado,
    comodinesRestantes,
    alternar,
    ponerReps,
    usarComodin,
    recargar: cargar,
    // ---- Pases ----
    paseHoy,
    paseAyer,
    /** Hoy no toca entrenar: chill pass o turno de noche repartido */
    descansaHoy,
    /** Turno de noche de ayer con horario ampliado y aún antes de las 14:00 */
    ayerAmpliado,
    chillRestanteHoy: chillRestante(pases, fechaHoy),
    nocturnosRestantesHoy: nocturnosRestantes(pases, fechaHoy),
    puedeChillHoy: !cargando && !!entreno && !paseHoy && !diaCompleto(hoy) && chillRestante(pases, fechaHoy) > 0,
    puedeChillAyer: ayerSinHacer && !ayerConComodin && chillRestante(pases, fechaAyer) > 0,
    puedeNocturnoHoy: !cargando && !!entreno && !paseHoy && !diaCompleto(hoy) && nocturnosRestantes(pases, fechaHoy) > 0,
    puedeNocturnoAyer:
      ayerSinHacer && !ayerConComodin && nocturnoParaAyerPosible() && nocturnosRestantes(pases, fechaAyer) > 0,
    fechaHoy,
    fechaAyer,
    usarChill,
    usarNocturno,
    quitarPaseHoy,
  }
}
