// =====================================================================
// planConfig.ts — todos los números del plan.
// Cambia aquí cualquier valor y el calendario se recalcula solo.
// =====================================================================

export type Modo = 'solo' | 'coop'
export type Duracion = 30 | 60 | 90 | 120
export type Dificultad = 'facil' | 'moderada' | 'dificil'
/** Forma de repartir las flexiones: muchas series cortas o pocas series largas */
export type Estilo = 'series' | 'reps'

export interface ConfigDificultad {
  nombre: string
  emoji: string
  descripcion: string
  /** Días normales: la intensidad (sobre tu máximo) sube linealmente dentro de cada bloque de re-test */
  intensidadInicio: number
  intensidadFin: number
  /** Multiplicador de cada serie sobre la intensidad del día (una entrada = una serie) */
  series: number[]
  /** Estilo «pocas series, más reps»: 3 series más cerca de tu máximo */
  pocasSeries: { intensidadInicio: number; intensidadFin: number; series: number[] }
  /** Día suave: número de series y % del máximo */
  suave: { series: number; porcentaje: number }
  /** Comodines para marcar el día de ayer en todo el reto (el SQL usa los mismos: 5/3/1) */
  comodines: number
  /** ¿Fallar un día añade una serie castigo al día siguiente? */
  serieCastigo: boolean
}

export const planConfig = {
  /** Duraciones que se pueden elegir (el máximo, 120, también está limitado en el SQL) */
  duraciones: [30, 60, 90, 120] as Duracion[],

  /** Dificultades: cambian el volumen y las reglas */
  dificultades: {
    facil: {
      nombre: 'Fácil',
      emoji: '🌱',
      descripcion: 'Menos volumen para ir cogiendo el hábito. 5 comodines y sin serie castigo si fallas.',
      intensidadInicio: 0.45,
      intensidadFin: 0.62,
      series: [1, 1, 0.9, 0.8],
      pocasSeries: { intensidadInicio: 0.62, intensidadFin: 0.82, series: [1, 1, 0.9] },
      suave: { series: 3, porcentaje: 0.4 },
      comodines: 5,
      serieCastigo: false,
    },
    moderada: {
      nombre: 'Moderada',
      emoji: '🔥',
      descripcion: 'Volumen que sube poco a poco. 3 comodines y serie castigo si fallas.',
      intensidadInicio: 0.55,
      intensidadFin: 0.75,
      series: [1, 1, 0.9, 0.9, 0.8],
      pocasSeries: { intensidadInicio: 0.72, intensidadFin: 0.92, series: [1, 1, 0.9] },
      suave: { series: 3, porcentaje: 0.45 },
      comodines: 3,
      serieCastigo: true,
    },
    dificil: {
      nombre: 'Difícil',
      emoji: '💀',
      descripcion: 'Mucho volumen, cerca de tu máximo. 1 solo comodín y serie castigo si fallas.',
      intensidadInicio: 0.62,
      intensidadFin: 0.82,
      series: [1, 1, 1, 0.9, 0.9, 0.8],
      pocasSeries: { intensidadInicio: 0.8, intensidadFin: 1, series: [1, 1, 0.9] },
      suave: { series: 4, porcentaje: 0.5 },
      comodines: 1,
      serieCastigo: true,
    },
  } satisfies Record<Dificultad, ConfigDificultad>,

  /** Estilos de entrenamiento (cada persona elige el suyo y lo puede cambiar cuando quiera) */
  estilos: {
    series: { nombre: 'Muchas series', emoji: '🔁', descripcion: 'Más series con menos flexiones cada una (4-6 series).' },
    reps: { nombre: 'Pocas series', emoji: '💪', descripcion: '3 series con más flexiones cada una, más cerca de tu máximo.' },
  } satisfies Record<Estilo, { nombre: string; emoji: string; descripcion: string }>,

  /** Cada cuántos días hay re-test (15 → días 15, 30, 45 …) */
  cadaCuantosRetest: 15,

  /** Cada cuántos días hay un día suave (7 → días 7, 14, 21 …) */
  cadaCuantosSuave: 7,

  /** Día de re-test: series de calentamiento antes del test */
  calentamientoTest: { series: 2, porcentaje: 0.4 },

  /** Serie castigo al día siguiente de fallar: % del máximo */
  castigo: { porcentaje: 0.6 },

  /** Mínimo de reps de cualquier serie */
  minimoReps: 1,

  /** Hucha del viaje: euros por día fallado si no se ha cambiado en Perfil */
  hucha: { eurosPorFalloDefecto: 2 },

  /** Descanso entre series (segundos). Se puede ajustar en el temporizador. */
  descanso: { segundos: 90, minimo: 15, maximo: 300, paso: 15 },

  /**
   * Variantes que se desbloquean al llegar a un máximo en un test.
   * Una vez desbloqueadas, salen en Hoy como serie extra opcional
   * (no cuenta para completar el día). Reps = máximo actual × porcentaje.
   */
  variantes: [
    {
      codigo: 'diamante',
      nombre: 'Diamante 💎',
      desbloqueo: 25,
      porcentaje: 0.3,
      como: 'Manos juntas bajo el pecho, índices y pulgares formando un diamante.',
    },
    {
      codigo: 'declinadas',
      nombre: 'Declinadas 🪑',
      desbloqueo: 35,
      porcentaje: 0.35,
      como: 'Pies sobre una silla o el sofá, manos en el suelo.',
    },
    {
      codigo: 'arquero',
      nombre: 'Arquero 🏹',
      desbloqueo: 45,
      porcentaje: 0.15,
      como: 'Manos muy abiertas; bajas hacia un lado con el otro brazo estirado. Cuenta cada lado.',
    },
    {
      codigo: 'palmada',
      nombre: 'Con palmada 👏',
      desbloqueo: 55,
      porcentaje: 0.15,
      como: 'Empuja fuerte, despega las manos y da una palmada antes de caer.',
    },
  ],

  /** Lista de minicastigos que puede elegir el otro */
  minicastigos: [
    '20 sentadillas',
    '1 minuto de plancha',
    '30 jumping jacks',
    '15 burpees',
    'Pagar el próximo café ☕',
    'Foto de perfil elegida por el otro 24 h',
    'Mandar un audio cantando 🎤',
  ],
} as const

export type PlanConfig = typeof planConfig

/** Configuración de una dificultad (con moderada por defecto si llega algo raro) */
export const configDificultad = (d: string | null | undefined): ConfigDificultad =>
  planConfig.dificultades[(d as Dificultad) in planConfig.dificultades ? (d as Dificultad) : 'moderada']
