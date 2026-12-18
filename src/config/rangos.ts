/**
 * Rangos por músculo, al estilo de las ligas competitivas.
 *
 * Cada flexión hecha (series del plan y extras, de todas tus partidas, para siempre)
 * da XP a cada músculo según la variante (lo calcula la función `rangos` de Supabase):
 *   normal → 1 XP a cada músculo · diamante → mucho tríceps · declinadas → mucho hombro
 *   arquero → mucho pecho · palmada → explosiva, un poco de todo.
 * El rango general sale del total de flexiones.
 *
 * Para cambiar la dificultad de subir, toca los umbrales (`desde`): son XP acumulados.
 * Del Hierro al Diamante hay 4 divisiones (IV → I); de Maestro hacia arriba, ninguna.
 */

export type Musculo = 'pecho' | 'triceps' | 'hombros' | 'core'

export const MUSCULOS: { codigo: Musculo; nombre: string; emoji: string }[] = [
  { codigo: 'pecho', nombre: 'Pecho', emoji: '🦍' },
  { codigo: 'triceps', nombre: 'Tríceps', emoji: '💪' },
  { codigo: 'hombros', nombre: 'Hombros', emoji: '🏔️' },
  { codigo: 'core', nombre: 'Core', emoji: '🧱' },
]

export interface Tier {
  nombre: string
  emoji: string
  /** XP desde el que empieza el rango */
  desde: number
  /** Color del emblema */
  color: string
  divisiones: boolean
}

export const TIERS: Tier[] = [
  { nombre: 'Hierro', emoji: '⚙️', desde: 0, color: '#8b8f98', divisiones: true },
  { nombre: 'Bronce', emoji: '🥉', desde: 300, color: '#c98a5a', divisiones: true },
  { nombre: 'Plata', emoji: '🥈', desde: 800, color: '#c9d2dc', divisiones: true },
  { nombre: 'Oro', emoji: '🥇', desde: 1600, color: '#f2c94c', divisiones: true },
  { nombre: 'Platino', emoji: '💠', desde: 3000, color: '#4fd1c5', divisiones: true },
  { nombre: 'Esmeralda', emoji: '❇️', desde: 5000, color: '#34d399', divisiones: true },
  { nombre: 'Diamante', emoji: '💎', desde: 8000, color: '#7dd3fc', divisiones: true },
  { nombre: 'Maestro', emoji: '🔮', desde: 12000, color: '#c084fc', divisiones: false },
  { nombre: 'Gran Maestro', emoji: '👹', desde: 17000, color: '#f87171', divisiones: false },
  { nombre: 'Aspirante', emoji: '👑', desde: 25000, color: '#fde047', divisiones: false },
]

const ROMANOS = ['IV', 'III', 'II', 'I']

export interface Rango {
  tier: Tier
  /** 'IV' | 'III' | 'II' | 'I', o null si el rango no tiene divisiones */
  division: string | null
  /** Nombre completo: "Oro II" */
  nombre: string
  /** Posición absoluta (para comparar rangos: más alto = mejor) */
  nivel: number
  /** Progreso hasta el siguiente escalón (0..1); 1 en el último */
  progreso: number
  /** XP que faltan para el siguiente escalón (null en el último) */
  faltan: number | null
  /** Nombre del siguiente escalón */
  siguiente: string | null
}

/** Escalones (cada división es uno) con su XP de inicio */
interface Escalon {
  tier: Tier
  division: string | null
  desde: number
}
const ESCALONES: Escalon[] = TIERS.flatMap((t, i): Escalon[] => {
  if (!t.divisiones) return [{ tier: t, division: null, desde: t.desde }]
  const hasta = TIERS[i + 1]?.desde ?? t.desde * 2
  const paso = (hasta - t.desde) / ROMANOS.length
  return ROMANOS.map((d, j) => ({ tier: t, division: d, desde: Math.round(t.desde + paso * j) }))
})

const nombreEscalon = (e: Escalon) => (e.division ? `${e.tier.nombre} ${e.division}` : e.tier.nombre)

/** Rango para una cantidad de XP */
export function rangoDeXp(xp: number): Rango {
  let i = 0
  while (i + 1 < ESCALONES.length && xp >= ESCALONES[i + 1].desde) i++
  const e = ESCALONES[i]
  const sig = ESCALONES[i + 1]
  return {
    tier: e.tier,
    division: e.division,
    nombre: nombreEscalon(e),
    nivel: i,
    progreso: sig ? Math.min(1, (xp - e.desde) / (sig.desde - e.desde)) : 1,
    faltan: sig ? Math.max(0, sig.desde - xp) : null,
    siguiente: sig ? nombreEscalon(sig) : null,
  }
}
