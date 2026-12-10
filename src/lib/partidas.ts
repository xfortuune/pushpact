import { configDificultad } from '../config/planConfig'
import { diffDias, fechaDeDia } from './dates'
import { maxInicialDeTests, maxPrevistoConTests, planDelDia, type DiaPlan } from './plan'
import type { Reto, Test } from './types'

/**
 * Partidas sincronizadas: el entreno es de la persona y va por FECHA.
 * Cada partida ve ese entreno como "su" día (1..duración) según su fecha de inicio.
 */

/** Día de una partida en una fecha (<= 0: aún no ha empezado) */
export const diaDeFecha = (inicio: string, fecha: string) => diffDias(inicio, fecha) + 1

/** Fecha + n días */
export const sumarDias = (fecha: string, n: number) => fechaDeDia(fecha, n + 1)

/** Añade a cada fila con fecha el día que le corresponde en la partida */
export function conDia<T extends { fecha: string }>(filas: T[], inicio: string): (T & { dia: number })[] {
  return filas.map((f) => ({ ...f, dia: diaDeFecha(inicio, f.fecha) }))
}

export type TestBD = Omit<Test, 'dia'>

/**
 * Tests con su día en la partida. El primer test de cada persona es su test inicial
 * y cuenta como día 0 (o antes) aunque lo hiciera el mismo día que empezó.
 */
export function testsConDia(tests: TestBD[], inicio: string): Test[] {
  const primero = new Map<string, string>()
  for (const t of [...tests].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (!primero.has(t.user_id)) primero.set(t.user_id, t.fecha)
  }
  return tests
    .map((t) => {
      const dia = diaDeFecha(inicio, t.fecha)
      return { ...t, dia: primero.get(t.user_id) === t.fecha ? Math.min(0, dia) : dia }
    })
    .sort((a, b) => a.dia - b.dia)
}

/** Máximo vigente en una fecha: el del último test ANTES de esa fecha (o el inicial) */
export function maxParaFecha(fecha: string, tests: TestBD[]): number | null {
  const orden = [...tests].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const previos = orden.filter((t) => t.fecha < fecha)
  return (previos.at(-1) ?? orden[0])?.max_reps ?? null
}

/** Día del reto en que empieza una persona (1, o más si se unió a mitad) */
export const diaEntrada = (fechaInicio: string, desde?: string | null) =>
  desde ? Math.max(1, diaDeFecha(fechaInicio, desde)) : 1

/** Partidas en marcha en una fecha (para mí: desde el día que entré) */
export const partidasActivas = (retos: Reto[], fecha: string) =>
  retos.filter((r) => {
    const d = diaDeFecha(r.fecha_inicio, fecha)
    return d >= diaEntrada(r.fecha_inicio, r.desde) && d <= r.duracion
  })

export interface Entreno {
  /** El plan que toca hacer ese día */
  plan: DiaPlan
  /** La partida de la que sale el plan (la más exigente, o la del re-test) */
  reto: Reto
  /** Todas las partidas en marcha ese día: el entreno cuenta en todas */
  activas: Reto[]
  /** ¿Alguna de ellas pone serie castigo si fallas? */
  serieCastigo: boolean
  /** Máximo previsto de ese día en la partida de la que sale el plan */
  max: number
}

/**
 * El único entreno de un día, para todas tus partidas:
 * - si a alguna le toca re-test (y no has hecho uno en la última semana), re-test;
 * - si no, el plan más exigente (más flexiones) de tus partidas en marcha.
 * Las reps salen del máximo PREVISTO de cada partida, que sube día a día.
 */
export function entrenoDeFecha(fecha: string, retos: Reto[], tests: TestBD[], estilo: string): Entreno | null {
  const activas = partidasActivas(retos, fecha)
  if (tests.length === 0 || activas.length === 0) return null

  // Cada partida con su máximo previsto (sube cada día desde tu punto de partida en ella)
  const planes = activas.map((reto) => {
    const dia = diaDeFecha(reto.fecha_inicio, fecha)
    const suyos = testsConDia(tests, reto.fecha_inicio)
    const entrada = diaEntrada(reto.fecha_inicio, reto.desde)
    const max = maxPrevistoConTests(dia, suyos, reto.duracion, reto.dificultad, entrada) ?? 1
    const inicial = maxInicialDeTests(suyos, entrada) ?? max
    return { reto, max, plan: planDelDia(dia, max, reto.dificultad, estilo, reto.duracion, inicial, entrada) }
  })
  const testReciente = tests.some((t) => {
    const d = diffDias(t.fecha, fecha)
    return d > 0 && d <= 7
  })
  const conTest = planes.find((p) => p.plan.tipo === 'test')
  const normales = planes.filter((p) => p.plan.tipo !== 'test').sort((a, b) => b.plan.total - a.plan.total)
  const elegido = (conTest && !testReciente ? conTest : normales[0]) ?? planes[0]

  return {
    ...elegido,
    activas,
    serieCastigo: activas.some((r) => configDificultad(r.dificultad).serieCastigo),
  }
}
