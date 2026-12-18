import type { DailySet } from './types'

/** 'ausente' = días antes de unirse a mitad del reto: ni cuentan ni fallan */
/** 'descanso' = chill pass o turno de noche repartido: cuenta como hecho */
export type EstadoDia = 'completado' | 'parcial' | 'fallado' | 'pendiente' | 'futuro' | 'ausente' | 'descanso'

/**
 * Un día está completado cuando todas sus series están marcadas
 * y la suma de reps hechas llega al objetivo del día (puedes repartirlas entre series).
 * Es la misma regla que usa el trigger del feed en schema.sql.
 */
export function diaCompleto(sets: DailySet[]): boolean {
  if (sets.length === 0) return false
  const hechas = sets.reduce((a, s) => a + s.reps_hechas, 0)
  const objetivo = sets.reduce((a, s) => a + s.reps_objetivo, 0)
  return sets.every((s) => s.completada) && hechas >= objetivo
}

/** Estado de un día ya pasado o en curso */
export function estadoDia(sets: DailySet[], esHoy: boolean): EstadoDia {
  if (diaCompleto(sets)) return 'completado'
  if (sets.some((s) => s.completada)) return esHoy ? 'pendiente' : 'parcial'
  return esHoy ? 'pendiente' : 'fallado'
}
