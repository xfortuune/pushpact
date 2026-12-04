import { TIMEZONE } from '../config/retoConfig'
import { planConfig } from '../config/planConfig'

/** Fecha de hoy en España como 'YYYY-MM-DD' */
export function hoyISO(): string {
  // en-CA da formato YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())
}

/** Días entre dos fechas 'YYYY-MM-DD' (b - a) */
export function diffDias(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

/** Día del reto (1..120). <= 0 = aún no ha empezado; > 120 = terminado */
export function diaDelReto(fechaInicio: string, hoy = hoyISO()): number {
  return diffDias(fechaInicio, hoy) + 1
}

/** Fecha 'YYYY-MM-DD' de un día del reto */
export function fechaDeDia(fechaInicio: string, dia: number): string {
  const [y, m, d] = fechaInicio.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + dia - 1)).toISOString().slice(0, 10)
}

export const fechaFin = (fechaInicio: string) => fechaDeDia(fechaInicio, planConfig.totalDias)

export function formatoLargo(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}
