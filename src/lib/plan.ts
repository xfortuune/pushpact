import { planConfig as cfg } from '../config/planConfig'

export type TipoDia = 'normal' | 'suave' | 'test'

export interface DiaPlan {
  dia: number
  tipo: TipoDia
  /** Máximo usado para calcular este día */
  maxBase: number
  /** Reps objetivo de cada serie (sin contar la serie castigo) */
  series: number[]
  total: number
}

export interface TestRegistro {
  dia: number
  max_reps: number
}

const reps = (x: number) => Math.max(cfg.minimoReps, Math.round(x))

export const esDiaTest = (dia: number) => dia % cfg.cadaCuantosRetest === 0
export const esDiaSuave = (dia: number) => !esDiaTest(dia) && dia % cfg.cadaCuantosSuave === 0

/**
 * Máximo vigente para un día: el del último test hecho ANTES de ese día.
 * El re-test del día 15 cuenta a partir del día 16.
 */
export function maxParaDia(dia: number, tests: TestRegistro[]): number | null {
  const previos = tests.filter((t) => t.dia < dia).sort((a, b) => b.dia - a.dia)
  return previos[0]?.max_reps ?? null
}

/** Calcula el plan de un día a partir de un máximo */
export function planDelDia(dia: number, maxBase: number): DiaPlan {
  let tipo: TipoDia = 'normal'
  let series: number[]

  if (esDiaTest(dia)) {
    tipo = 'test'
    series = Array.from({ length: cfg.calentamientoTest.series }, () =>
      reps(maxBase * cfg.calentamientoTest.porcentaje),
    )
  } else if (esDiaSuave(dia)) {
    tipo = 'suave'
    series = Array.from({ length: cfg.suave.series }, () => reps(maxBase * cfg.suave.porcentaje))
  } else {
    // Posición dentro del bloque: 1 … (cadaCuantosRetest - 1)
    const pos = ((dia - 1) % cfg.cadaCuantosRetest) + 1
    const pasos = cfg.cadaCuantosRetest - 2 // 13 con bloques de 15
    const t = pasos > 0 ? (pos - 1) / pasos : 0
    const intensidad = cfg.intensidadInicio + (cfg.intensidadFin - cfg.intensidadInicio) * Math.min(1, t)
    series = cfg.series.map((m) => reps(maxBase * intensidad * m))
  }

  return { dia, tipo, maxBase, series, total: series.reduce((a, b) => a + b, 0) }
}

/** Plan de un día usando los tests reales del usuario */
export function planConTests(dia: number, tests: TestRegistro[]): DiaPlan | null {
  const max = maxParaDia(dia, tests)
  return max == null ? null : planDelDia(dia, max)
}

/** Reps de la serie castigo (al día siguiente de fallar) */
export const repsCastigo = (maxBase: number) => reps(maxBase * cfg.castigo.porcentaje)

/** Plan completo de 120 días con un máximo fijo (para previsualizar) */
export function planCompleto(maxInicial: number): DiaPlan[] {
  return Array.from({ length: cfg.totalDias }, (_, i) => planDelDia(i + 1, maxInicial))
}
