import { planConfig as cfg, configDificultad, type ConfigDificultad, type Duracion, type Estilo } from '../config/planConfig'

export type TipoDia = 'normal' | 'suave' | 'test'

export interface DiaPlan {
  dia: number
  tipo: TipoDia
  /** Máximo previsto usado para calcular este día */
  maxBase: number
  /** Reps objetivo de cada serie (sin contar la serie castigo) */
  series: number[]
  /** Variante de cada serie (null = flexión normal) */
  variantes: (string | null)[]
  total: number
}

export interface TestRegistro {
  dia: number
  max_reps: number
}

const reps = (x: number) => Math.max(cfg.minimoReps, Math.round(x))

export const esDiaTest = (dia: number) => dia % cfg.cadaCuantosRetest === 0
export const esDiaSuave = (dia: number) => !esDiaTest(dia) && dia % cfg.cadaCuantosSuave === 0

/**
 * Máximo REAL vigente para un día: el del último test hecho ANTES de ese día.
 * El re-test del día 15 cuenta a partir del día 16.
 */
export function maxParaDia(dia: number, tests: TestRegistro[]): number | null {
  const previos = tests.filter((t) => t.dia < dia).sort((a, b) => b.dia - a.dia)
  return previos[0]?.max_reps ?? null
}

// ---------------------------------------------------------------------
// Progresión: el máximo PREVISTO sube cada día del camino
// `entrada` = día del reto en que empiezas tú (1, o más si te uniste a mitad):
// tu curva va de ese día al final, con la subida que dan los días que te quedan.
// ---------------------------------------------------------------------

/** Parte del crecimiento que dan N días de camino (interpola gananciaPorDuracion; 0 días → 0) */
function gananciaDeDias(dias: number): number {
  const puntos: [number, number][] = [
    [0, 0],
    ...Object.entries(cfg.gananciaPorDuracion)
      .map(([d, g]) => [Number(d), g] as [number, number])
      .sort((a, b) => a[0] - b[0]),
  ]
  for (let i = 1; i < puntos.length; i++) {
    const [d0, g0] = puntos[i - 1]
    const [d1, g1] = puntos[i]
    if (dias <= d1) return g0 + ((g1 - g0) * (dias - d0)) / (d1 - d0)
  }
  return puntos.at(-1)![1]
}

/** Cuánto llevas de TU camino (0 el día que empiezas, 1 el último día) */
export function progresoCamino(dia: number, duracion: number, entrada = 1): number {
  const tramo = duracion - entrada
  return tramo > 0 ? Math.min(1, Math.max(0, (dia - entrada) / tramo)) : 1
}

/** Multiplicador final del máximo para una dificultad y los días que juegas (p. ej. moderada 60 días → ×3) */
export function crecimientoFinal(dificultad: string | ConfigDificultad, duracion: number, entrada = 1): number {
  const dif = typeof dificultad === 'string' ? configDificultad(dificultad) : dificultad
  const dias = duracion - entrada + 1
  const parte = entrada === 1 ? (cfg.gananciaPorDuracion[duracion as Duracion] ?? gananciaDeDias(dias)) : gananciaDeDias(dias)
  return 1 + (dif.crecimiento - 1) * parte
}

/** Curva sin ajustar: cuánto se multiplica el máximo de partida en el día `dia` (tu primer día = ×1) */
export function factorCurva(dia: number, duracion: number, dificultad: string | ConfigDificultad, entrada = 1): number {
  const t = progresoCamino(dia, duracion, entrada)
  return 1 + (crecimientoFinal(dificultad, duracion, entrada) - 1) * Math.pow(t, cfg.curva)
}

/**
 * Máximo previsto de un día del camino.
 * - `maxInicial`: tu punto de partida (el test de antes de empezar).
 * - `retest`: el último re-test hecho dentro del camino ANTES de ese día (si hay).
 *   Si salió mejor de lo previsto, la curva sube del todo; si salió peor, baja a medias.
 */
export function maxPrevisto(
  dia: number,
  maxInicial: number,
  duracion: number,
  dificultad: string | ConfigDificultad,
  retest?: TestRegistro | null,
  entrada = 1,
): number {
  let ajuste = 1
  if (retest && retest.dia > limiteInicial(entrada)) {
    const previsto = maxInicial * factorCurva(retest.dia, duracion, dificultad, entrada)
    const real =
      retest.max_reps >= previsto
        ? retest.max_reps
        : previsto + (retest.max_reps - previsto) * cfg.ajusteRetestPeor
    ajuste = real / previsto
  }
  return maxInicial * factorCurva(dia, duracion, dificultad, entrada) * ajuste
}

/** Hasta qué día un test cuenta como punto de partida: antes del día 1, o tu día de entrada si llegaste a mitad */
const limiteInicial = (entrada: number) => (entrada > 1 ? entrada : 0)

/** Tu punto de partida en la partida: el último test hasta que empiezas (o el primero que haya) */
function testInicial(tests: TestRegistro[], entrada = 1): TestRegistro | undefined {
  const antes = tests.filter((t) => t.dia <= limiteInicial(entrada)).sort((a, b) => b.dia - a.dia)[0]
  return antes ?? [...tests].sort((a, b) => a.dia - b.dia)[0]
}

/** Máximo de partida a partir de tus tests (con su día en esta partida) */
export const maxInicialDeTests = (tests: TestRegistro[], entrada = 1) => testInicial(tests, entrada)?.max_reps ?? null

/** Máximo previsto de un día a partir de tus tests (con su día en esta partida) */
export function maxPrevistoConTests(
  dia: number,
  tests: TestRegistro[],
  duracion: number,
  dificultad: string | ConfigDificultad,
  entrada = 1,
): number | null {
  const inicial = testInicial(tests, entrada)
  if (!inicial) return null
  const retest = tests
    .filter((t) => t.dia > limiteInicial(entrada) && t.dia < dia)
    .sort((a, b) => b.dia - a.dia)[0]
  return maxPrevisto(dia, inicial.max_reps, duracion, dificultad, retest, entrada)
}

// ---------------------------------------------------------------------
// Plan de un día
// ---------------------------------------------------------------------

/** Qué series del día pasan a ser variantes según lo avanzado de tu camino `t` (de la última hacia atrás) */
function variantesDelDia(numSeries: number, t: number): (string | null)[] {
  const activas = cfg.variantes
    .filter((v) => t >= v.entraEn)
    .map((v) => v.codigo)
    .reverse() // la más nueva primero
  const caben = Math.min(activas.length, Math.floor(numSeries / 2) || (numSeries >= 3 ? 1 : 0))
  const res: (string | null)[] = Array.from({ length: numSeries }, () => null)
  for (let i = 0; i < caben; i++) res[numSeries - 1 - i] = activas[i]
  return res
}

/**
 * Plan de un día del camino.
 * @param maxBase máximo PREVISTO para ese día (ver maxPrevisto)
 */
export function planDelDia(
  dia: number,
  maxBase: number,
  dificultad: string | ConfigDificultad,
  estilo: Estilo | string = 'series',
  duracion = 60,
  /** Tu punto de partida (por defecto, el máximo del día) */
  maxInicial = maxBase,
  /** Día del reto en que empezaste tú */
  entrada = 1,
): DiaPlan {
  const dif = typeof dificultad === 'string' ? configDificultad(dificultad) : dificultad
  let tipo: TipoDia = 'normal'
  let series: number[]
  let variantes: (string | null)[]

  if (esDiaTest(dia)) {
    tipo = 'test'
    series = Array.from({ length: cfg.calentamientoTest.series }, () =>
      reps(maxBase * cfg.calentamientoTest.porcentaje),
    )
    variantes = series.map(() => null)
  } else if (esDiaSuave(dia)) {
    tipo = 'suave'
    series = Array.from({ length: dif.suave.series }, () => reps(maxBase * dif.suave.porcentaje))
    variantes = series.map(() => null)
  } else {
    const c = estilo === 'reps' ? dif.pocasSeries : dif
    const t = progresoCamino(dia, duracion, entrada)
    variantes = variantesDelDia(c.series.length, t)
    const intensidad = Math.min(cfg.intensidadMax, c.intensidad + cfg.subidaIntensidad * t)
    series = c.series.map((m, i) => {
      const v = cfg.variantes.find((x) => x.codigo === variantes[i])
      // Pocas series: cada serie parte de tu máximo inicial (p. ej. 3×15) y suma parte de lo que has subido
      const base =
        estilo === 'reps'
          ? maxInicial + Math.max(0, maxBase - maxInicial) * intensidad * m
          : maxBase * intensidad * m
      return reps(base * (v?.factorSerie ?? 1))
    })
  }

  return { dia, tipo, maxBase, series, variantes, total: series.reduce((a, b) => a + b, 0) }
}

/** Reps de la serie castigo (al día siguiente de fallar) */
export const repsCastigo = (maxBase: number) => reps(maxBase * cfg.castigo.porcentaje)

/**
 * Calendario completo del camino desde un máximo de partida (para previsualizar).
 * Es una previsión: tras cada re-test el plan se ajusta a cómo vas de verdad.
 * Con `entrada` > 1 (te uniste a mitad), tu curva empieza ese día.
 */
export function planCompleto(
  maxInicial: number,
  duracion: number,
  dificultad: string,
  estilo: string = 'series',
  entrada = 1,
): DiaPlan[] {
  return Array.from({ length: duracion }, (_, i) =>
    planDelDia(
      i + 1,
      maxPrevisto(i + 1, maxInicial, duracion, dificultad, null, entrada),
      dificultad,
      estilo,
      duracion,
      maxInicial,
      entrada,
    ),
  )
}


/** Nombre visible de una variante */
export const nombreVariante = (codigo: string | null | undefined) =>
  cfg.variantes.find((v) => v.codigo === codigo)?.nombre ?? null
