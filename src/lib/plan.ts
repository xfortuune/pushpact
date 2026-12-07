import { planConfig as cfg, configDificultad, type ConfigDificultad, type Estilo } from '../config/planConfig'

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

/** Calcula el plan de un día a partir de un máximo, la dificultad del reto y tu estilo */
export function planDelDia(
  dia: number,
  maxBase: number,
  dificultad: string | ConfigDificultad,
  estilo: Estilo | string = 'series',
): DiaPlan {
  const dif = typeof dificultad === 'string' ? configDificultad(dificultad) : dificultad
  let tipo: TipoDia = 'normal'
  let series: number[]

  if (esDiaTest(dia)) {
    tipo = 'test'
    series = Array.from({ length: cfg.calentamientoTest.series }, () =>
      reps(maxBase * cfg.calentamientoTest.porcentaje),
    )
  } else if (esDiaSuave(dia)) {
    tipo = 'suave'
    series = Array.from({ length: dif.suave.series }, () => reps(maxBase * dif.suave.porcentaje))
  } else {
    // Posición dentro del bloque: 1 … (cadaCuantosRetest - 1)
    const pos = ((dia - 1) % cfg.cadaCuantosRetest) + 1
    const pasos = cfg.cadaCuantosRetest - 2 // 13 con bloques de 15
    const t = pasos > 0 ? (pos - 1) / pasos : 0
    const c = estilo === 'reps' ? dif.pocasSeries : dif
    const intensidad = c.intensidadInicio + (c.intensidadFin - c.intensidadInicio) * Math.min(1, t)
    series = c.series.map((m) => reps(maxBase * intensidad * m))
  }

  return { dia, tipo, maxBase, series, total: series.reduce((a, b) => a + b, 0) }
}

/** Reps de la serie castigo (al día siguiente de fallar) */
export const repsCastigo = (maxBase: number) => reps(maxBase * cfg.castigo.porcentaje)

/**
 * Calendario completo del reto con un máximo fijo (para previsualizar).
 * Es una estimación: tras cada re-test el plan se ajusta a tu nuevo máximo.
 */
export function planCompleto(maxInicial: number, duracion: number, dificultad: string, estilo: string = 'series'): DiaPlan[] {
  return Array.from({ length: duracion }, (_, i) => planDelDia(i + 1, maxInicial, dificultad, estilo))
}
