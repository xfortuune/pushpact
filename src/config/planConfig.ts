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
  /**
   * Días normales: cada serie = máximo PREVISTO de ese día × intensidad × multiplicador de la serie.
   * El máximo previsto sube cada día desde tu punto de partida hasta tu punto de partida × crecimiento.
   */
  intensidad: number
  /** Cuánto se multiplica tu máximo al final de un camino largo (90-120 días) */
  crecimiento: number
  /** Multiplicador de cada serie sobre la intensidad del día (una entrada = una serie) */
  series: number[]
  /** Estilo «pocas series, más reps»: 3 series más cerca de tu máximo */
  pocasSeries: { intensidad: number; series: number[] }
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
      descripcion: 'Tu máximo ×2 al final del camino. 5 comodines y sin serie castigo si fallas.',
      intensidad: 0.5,
      crecimiento: 2,
      series: [1, 1, 0.9, 0.8],
      pocasSeries: { intensidad: 0.75, series: [1, 1, 0.9] },
      suave: { series: 3, porcentaje: 0.4 },
      comodines: 5,
      serieCastigo: false,
    },
    moderada: {
      nombre: 'Moderada',
      emoji: '🔥',
      descripcion: 'Tu máximo ×3 al final del camino. 3 comodines y serie castigo si fallas.',
      intensidad: 0.6,
      crecimiento: 3,
      series: [1, 1, 0.9, 0.9, 0.8],
      pocasSeries: { intensidad: 0.85, series: [1, 1, 0.9] },
      suave: { series: 3, porcentaje: 0.45 },
      comodines: 3,
      serieCastigo: true,
    },
    dificil: {
      nombre: 'Difícil',
      emoji: '💀',
      descripcion: 'Tu máximo ×4 al final del camino. 1 solo comodín y serie castigo si fallas.',
      intensidad: 0.68,
      crecimiento: 4,
      series: [1, 1, 1, 0.9, 0.9, 0.8],
      pocasSeries: { intensidad: 0.92, series: [1, 1, 0.9] },
      suave: { series: 4, porcentaje: 0.5 },
      comodines: 1,
      serieCastigo: true,
    },
  } satisfies Record<Dificultad, ConfigDificultad>,

  /** Estilos de entrenamiento (cada persona elige el suyo y lo puede cambiar cuando quiera) */
  estilos: {
    series: { nombre: 'Muchas series', emoji: '🔁', descripcion: 'Más series con menos flexiones cada una (4-6 series).' },
    reps: { nombre: 'Pocas series', emoji: '💪', descripcion: '3 series duras, casi a tu máximo desde el primer día.' },
  } satisfies Record<Estilo, { nombre: string; emoji: string; descripcion: string }>,

  /**
   * Parte del crecimiento que se alcanza según la duración (un mes no da para triplicar).
   * Ej.: moderada (×3) en 60 días → ×3; en 120 días → 1 + 2 × 1,4 = ×3,8.
   */
  gananciaPorDuracion: { 30: 0.7, 60: 1, 90: 1.2, 120: 1.4 } as Record<Duracion, number>,

  /** Curva del máximo previsto: < 1 sube más al principio y se suaviza al final */
  curva: 0.75,

  /** Las series se acercan a tu máximo a medida que avanzas: + esto a la intensidad al final del camino */
  subidaIntensidad: 0.1,
  /** Tope de intensidad (parte del máximo previsto de ese día) */
  intensidadMax: 0.95,

  /**
   * Re-test por debajo de lo previsto: el plan baja solo esta parte de la diferencia
   * (0,5 = a medias). Si sale mejor de lo previsto, sube del todo.
   */
  ajusteRetestPeor: 0.5,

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
   * Pases (los límites de verdad están también en Supabase, en la política «usar_pase»).
   * - Chill pass: 1 día de descanso por semana (lunes a domingo), para hoy o para ayer.
   * - Nocturno: turno de noche con foto del cuadrante, máx. 3 por semana. O horario ampliado
   *   (hasta las `horaLimite` del día siguiente) o repartir las flexiones en `diasReparto` días.
   */
  pases: { chillPorSemana: 1, nocturnosPorSemana: 3, horaLimite: 14, diasReparto: 2 },

  /**
   * Variantes de flexión.
   * - En el plan: a partir de `entraEn` (parte del camino hecha) sustituyen alguna serie del día;
   *   reps = reps de esa serie × `factorSerie`. Cuentan para completar el día.
   * - Extra opcional: se desbloquean al llegar a `desbloqueo` en un test (reps = máximo × porcentaje).
   */
  variantes: [
    {
      codigo: 'diamante',
      entraEn: 0.25,
      factorSerie: 0.7,
      nombre: 'Diamante 💎',
      desbloqueo: 25,
      porcentaje: 0.3,
      como: 'Manos juntas bajo el pecho, índices y pulgares formando un diamante.',
    },
    {
      codigo: 'declinadas',
      entraEn: 0.45,
      factorSerie: 0.8,
      nombre: 'Declinadas 🪑',
      desbloqueo: 35,
      porcentaje: 0.35,
      como: 'Pies sobre una silla o el sofá, manos en el suelo.',
    },
    {
      codigo: 'arquero',
      entraEn: 0.65,
      factorSerie: 0.45,
      nombre: 'Arquero 🏹',
      desbloqueo: 45,
      porcentaje: 0.15,
      como: 'Manos muy abiertas; bajas hacia un lado con el otro brazo estirado. Cuenta cada lado.',
    },
    {
      codigo: 'palmada',
      entraEn: 0.85,
      factorSerie: 0.45,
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
