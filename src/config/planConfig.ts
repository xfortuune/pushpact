// =====================================================================
// planConfig.ts — todos los números del plan de 120 días.
// Cambia aquí cualquier valor y el plan se recalcula solo.
// =====================================================================

export const planConfig = {
  /** Duración total del reto */
  totalDias: 120,

  /** Cada cuántos días hay re-test (15 → días 15, 30, 45 … 120) */
  cadaCuantosRetest: 15,

  /** Cada cuántos días hay un día suave (7 → días 7, 14, 21 …) */
  cadaCuantosSuave: 7,

  /** Días normales: la intensidad (sobre tu máximo) sube linealmente dentro de cada bloque */
  intensidadInicio: 0.55,
  intensidadFin: 0.75,

  /** Multiplicador de cada serie sobre la intensidad del día (5 series) */
  series: [1, 1, 0.9, 0.9, 0.8],

  /** Día suave: número de series y % del máximo */
  suave: { series: 3, porcentaje: 0.45 },

  /** Día de re-test: series de calentamiento antes del test */
  calentamientoTest: { series: 2, porcentaje: 0.4 },

  /** Serie castigo al día siguiente de fallar: % del máximo */
  castigo: { porcentaje: 0.6 },

  /** Mínimo de reps de cualquier serie */
  minimoReps: 1,

  /** Comodines para marcar el día de ayer en todo el reto */
  comodines: 3,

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
