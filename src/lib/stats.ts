
import { estadoDia, type EstadoDia } from './estadoDia'
import type { DailySet , Pase } from './types'
import { ampliadoVigente, paseCubreDia } from './pases'
import { diaDeFecha } from './partidas'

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
/** `entrada`: día en que empezó esa persona (si se unió a mitad, los días anteriores quedan como «ausente») */
/** Pases de una persona indexados por día de la partida */
export const pasesPorDia = (pases: Pase[], fechaInicio: string) =>
  new Map(pases.map((p) => [diaDeFecha(fechaInicio, p.fecha), p] as const))

export function calcularEstadisticas(
  sets: DailySet[],
  diaHoy: number,
  duracion: number,
  entrada = 1,
  /** Pases por día (chill / nocturno) */
  pases: Map<number, Pase> = new Map(),
): Estadisticas {
  const porDia = new Map<number, DailySet[]>()
  for (const s of sets) {
    const l = porDia.get(s.dia) ?? []
    l.push(s)
    porDia.set(s.dia, l)
  }

  const estados: EstadoDia[] = []
  const reps: Estadisticas['reps'] = []
  for (let dia = 1; dia <= duracion; dia++) {
    const del = porDia.get(dia) ?? []
    reps.push({
      hechas: del.reduce((a, s) => a + s.reps_hechas, 0),
      objetivo: del.reduce((a, s) => a + s.reps_objetivo, 0),
    })
    const pase = pases.get(dia)
    let e: EstadoDia = dia < entrada ? 'ausente' : dia > diaHoy ? 'futuro' : estadoDia(del, dia === diaHoy)
    if (e !== 'completado' && e !== 'ausente' && e !== 'futuro') {
      if (paseCubreDia(pase)) e = 'descanso'
      else if (dia === diaHoy - 1 && ampliadoVigente(pase)) e = 'pendiente' // turno de noche: hasta las 14:00
    }
    estados.push(e)
  }

  // Racha máxima (los días «ausente» no rompen ni suman)
  let rachaMax = 0
  let actual = 0
  for (const e of estados) {
    if (e === 'ausente') continue
    actual = e === 'completado' || e === 'descanso' ? actual + 1 : 0
    rachaMax = Math.max(rachaMax, actual)
  }

  // Racha actual: hacia atrás desde hoy (si hoy aún está pendiente, no la rompe)
  let rachaActual = 0
  let d = Math.min(diaHoy, duracion)
  if (estados[d - 1] === 'pendiente') d--
  while (d >= 1 && (estados[d - 1] === 'completado' || estados[d - 1] === 'descanso')) {
    rachaActual++
    d--
  }

  return {
    estados,
    reps,
    rachaActual,
    rachaMax,
    totalFlexiones: sets.reduce((a, s) => a + s.reps_hechas, 0),
    diasCompletados: estados.filter((e) => e === 'completado' || e === 'descanso').length,
  }
}
