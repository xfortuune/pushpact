// =====================================================================
// Insignias por hitos. Para añadir una nueva: un objeto más en la lista.
// `codigo` se guarda en la tabla `insignias`; no lo cambies una vez en uso.
// (Si añades una, añade también su nombre en feed_insignia() de schema.sql)
// =====================================================================
import type { Estadisticas } from '../lib/stats'
import type { Test } from '../lib/types'

export interface ContextoInsignias {
  stats: Estadisticas
  /** Tests del usuario ordenados por día (0 = inicial) */
  tests: Test[]
}

export interface Insignia {
  codigo: string
  emoji: string
  nombre: string
  descripcion: string
  conseguida: (c: ContextoInsignias) => boolean
}

export const insignias: Insignia[] = [
  {
    codigo: 'racha_7',
    emoji: '🔥',
    nombre: 'Semana perfecta',
    descripcion: '7 días seguidos completados',
    conseguida: ({ stats }) => stats.rachaMax >= 7,
  },
  {
    codigo: 'mil_flexiones',
    emoji: '💯',
    nombre: 'Club de los 1.000',
    descripcion: '1.000 flexiones acumuladas',
    conseguida: ({ stats }) => stats.totalFlexiones >= 1000,
  },
  {
    codigo: 'primer_retest',
    emoji: '📈',
    nombre: 'Más fuerte',
    descripcion: 'Superar tu máximo en un re-test',
    conseguida: ({ tests }) =>
      tests.some((t, i) => t.dia > 0 && i > 0 && t.max_reps > Math.max(...tests.slice(0, i).map((x) => x.max_reps))),
  },
  {
    codigo: 'mitad',
    emoji: '⛰️',
    nombre: 'Mitad del camino',
    descripcion: 'Completar el día de la mitad del reto',
    conseguida: ({ stats }) => {
      const mitad = Math.floor(stats.estados.length / 2)
      return mitad > 0 && stats.estados[mitad - 1] === 'completado'
    },
  },
  {
    codigo: 'final',
    emoji: '🏆',
    nombre: 'Reto completado',
    descripcion: 'Completar el último día del reto',
    conseguida: ({ stats }) => stats.estados.at(-1) === 'completado',
  },
]

export const insigniaPorCodigo = (codigo: string) => insignias.find((i) => i.codigo === codigo)
