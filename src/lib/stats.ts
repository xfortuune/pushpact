import { planConfig } from '../config/planConfig'
import { estadoDia, type EstadoDia } from './estadoDia'
import type { DailySet } from './types'

export interface Estadisticas {
  /** Estado de cada día, índice 0 = día 1 */
  estados: EstadoDia[]
  /** Reps hechas y objetivo por día, índice 0 = día 1 */
  reps: { hechas: number; objetivo: number }[]
  rachaActual: number
  rachaMax: number
  totalFlexiones: number
  diasCompletados: number
}

/** Calcula todo lo de la pantalla Progreso para un usuario */
export function calcularEstadisticas(sets: DailySet[], diaHoy: number): Estadisticas {
  const porDia = new Map<number, DailySet[]>()
  for (const s of sets) {
    const l = porDia.get(s.dia) ?? []
    l.push(s)
    porDia.set(s.dia, l)
  }

  const estados: EstadoDia[] = []
  const reps: Estadisticas['reps'] = []
  for (let dia = 1; dia <= planConfig.totalDias; dia++) {
    const del = porDia.get(dia) ?? []
    reps.push({
      hechas: del.reduce((a, s) => a + s.reps_hechas, 0),
      objetivo: del.reduce((a, s) => a + s.reps_objetivo, 0),
    })
    estados.push(dia > diaHoy ? 'futuro' : estadoDia(del, dia === diaHoy))
  }

  // Racha máxima
  let rachaMax = 0
  let actual = 0
  for (const e of estados) {
    actual = e === 'completado' ? actual + 1 : 0
    rachaMax = Math.max(rachaMax, actual)
  }

  // Racha actual: hacia atrás desde hoy (si hoy aún está pendiente, no la rompe)
  let rachaActual = 0
  let d = Math.min(diaHoy, planConfig.totalDias)
  if (estados[d - 1] === 'pendiente') d--
  while (d >= 1 && estados[d - 1] === 'completado') {
    rachaActual++
    d--
  }

  return {
    estados,
    reps,
    rachaActual,
    rachaMax,
    totalFlexiones: sets.reduce((a, s) => a + s.reps_hechas, 0),
    diasCompletados: estados.filter((e) => e === 'completado').length,
  }
}
