import { planConfig } from '../config/planConfig'
import { TIMEZONE } from '../config/retoConfig'
import { diffDias, hoyISO } from './dates'
import type { Pase } from './types'

const cfg = planConfig.pases

/** Lunes de la semana de una fecha 'YYYY-MM-DD' */
export function lunesDe(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const dow = (dt.getUTCDay() + 6) % 7 // 0 = lunes
  dt.setUTCDate(dt.getUTCDate() - dow)
  return dt.toISOString().slice(0, 10)
}

/** Pases de un tipo usados en la semana (lunes a domingo) de una fecha */
export const pasesEnSemana = (pases: Pase[], tipo: Pase['tipo'], fecha: string) =>
  pases.filter((p) => p.tipo === tipo && lunesDe(p.fecha) === lunesDe(fecha)).length

export const chillRestante = (pases: Pase[], fecha: string) =>
  Math.max(0, cfg.chillPorSemana - pasesEnSemana(pases, 'chill', fecha))
export const nocturnosRestantes = (pases: Pase[], fecha: string) =>
  Math.max(0, cfg.nocturnosPorSemana - pasesEnSemana(pases, 'nocturno', fecha))

/** Hora actual en España (0..23,99) */
export function horaEspana(): number {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date())
  const h = Number(p.find((x) => x.type === 'hour')?.value ?? 0) % 24
  const m = Number(p.find((x) => x.type === 'minute')?.value ?? 0)
  return h + m / 60
}

/** El pase hace que el día cuente como hecho sin entrenar (chill, o nocturno repartiendo) */
export const paseCubreDia = (p?: Pase | null) => !!p && (p.tipo === 'chill' || p.modo === 'repartir')

/** Pase nocturno ampliado de ayer que aún da tiempo a terminar (antes de las 14:00 de hoy) */
export const ampliadoVigente = (p?: Pase | null, hoy = hoyISO()) =>
  !!p && p.tipo === 'nocturno' && p.modo === 'ampliado' && diffDias(p.fecha, hoy) === 1 && horaEspana() < cfg.horaLimite

/** ¿Aún se puede pedir un pase nocturno para ayer? (antes de las 14:00) */
export const nocturnoParaAyerPosible = () => horaEspana() < cfg.horaLimite

/** Texto corto para enseñar un pase */
export function textoPase(p: Pase): string {
  if (p.tipo === 'chill') return '😎 Chill pass'
  return p.modo === 'ampliado' ? '🌙 Turno de noche · hasta las 14:00' : '🌙 Turno de noche · flexiones repartidas'
}
