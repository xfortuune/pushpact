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
