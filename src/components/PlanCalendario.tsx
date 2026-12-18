import { useState } from 'react'
import { nombreVariante, planCompleto, type DiaPlan } from '../lib/plan'
import { fechaDeDia } from '../lib/dates'
import type { EstadoDia } from '../lib/estadoDia'
import { PlanCamino } from './PlanCamino'

const ESTILO: Record<DiaPlan['tipo'], string> = {
  normal: 'bg-lime/15 text-lime',
  suave: 'bg-sky-400/15 text-sky-300',
  test: 'bg-orange/20 text-orange',
}

/** Casilla de un día ya jugado: el estado manda sobre el tipo de día */
const ESTILO_ESTADO: Partial<Record<EstadoDia, string>> = {
  completado: 'bg-lime text-ink',
  parcial: 'bg-orange text-ink',
  fallado: 'bg-red-500/70 text-white',
  ausente: 'border border-dashed border-zinc-700 text-zinc-600',
  descanso: 'bg-sky-400/60 text-ink',
}

type Vista = 'camino' | 'calendario'
const CLAVE_VISTA = 'pushpact:vista'

const diaSemana = (iso: string) =>
  new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )

/**
 * El plan del camino elegido, en dos vistas:
 * - Camino: sendero estilo Duolingo, un nodo por día, por semanas.
 * - Calendario: cuadrícula de 7 columnas con el total de cada día.
 * Toca un día para ver sus series. Con `estados` pinta los días ya hechos.
 */
export function PlanCalendario({
  max,
  duracion,
  dificultad,
  estilo = 'series',
  fechaInicio,
  estados: estadosProp,
  diaHoy,
  entrada = 1,
}: {
  max: number
  duracion: number
  dificultad: string
  estilo?: string
  fechaInicio?: string
  /** Estado de cada día (índice = día − 1), para pintar el progreso */
  estados?: EstadoDia[]
  /** Día del camino que es hoy */
  diaHoy?: number
  /** Día en que empieza esta persona (si se unió a mitad, su curva arranca ahí) */
  entrada?: number
}) {
  const plan = planCompleto(max, duracion, dificultad, estilo, entrada)
  // Sin progreso (vista previa) pero entrando a mitad: los días de antes salen como «aún no estabas»
  const estados: EstadoDia[] | undefined =
    estadosProp ?? (entrada > 1 ? plan.map((d) => (d.dia < entrada ? 'ausente' : 'futuro')) : undefined)
  const hoy = diaHoy && diaHoy >= 1 && diaHoy <= duracion ? diaHoy : undefined
  const [vista, setVista] = useState<Vista>(() =>
    localStorage.getItem(CLAVE_VISTA) === 'calendario' ? 'calendario' : 'camino',
  )
  const [diaSel, setDiaSel] = useState<number | null>(hoy ?? 1)
  const sel: DiaPlan | null = plan.find((d) => d.dia === diaSel) ?? null
  const total = plan.reduce((a, d) => a + d.total, 0)

  const cambiarVista = (v: Vista) => {
    setVista(v)
    localStorage.setItem(CLAVE_VISTA, v)
  }
  const detalle = sel && <DetalleDia d={sel} fechaInicio={fechaInicio} estado={estados?.[sel.dia - 1]} />

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Dato valor={duracion} texto="días" />
        <Dato valor={total.toLocaleString('es-ES')} texto="flexiones aprox." />
        <Dato valor={plan.filter((d) => d.tipo === 'test').length} texto="re-tests" />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-zinc-900 p-1 text-sm font-semibold" role="tablist">
        {(
          [
            ['camino', '🗺️ Camino'],
            ['calendario', '📅 Calendario'],
          ] as const
        ).map(([v, texto]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            onClick={() => cambiarVista(v)}
            className={`rounded-lg py-2 transition ${vista === v ? 'bg-zinc-100 text-ink' : 'text-zinc-400'}`}
          >
            {texto}
          </button>
        ))}
      </div>

      {vista === 'camino' ? (
        <PlanCamino plan={plan} estados={estados} diaHoy={hoy} sel={diaSel} onSel={setDiaSel} detalle={detalle} />
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Calendario del reto">
            {plan.map((d) => {
              const e = estados?.[d.dia - 1]
              return (
                <button
                  key={d.dia}
                  type="button"
                  onClick={() => setDiaSel(d.dia)}
                  aria-label={`Día ${d.dia}: ${d.total} flexiones`}
                  className={`flex aspect-square flex-col items-center justify-center rounded-md leading-none transition ${
                    (e && ESTILO_ESTADO[e]) ?? ESTILO[d.tipo]
                  } ${sel?.dia === d.dia ? 'ring-2 ring-white' : hoy === d.dia ? 'ring-2 ring-lime/70' : ''}`}
                >
                  <span className="text-[9px] opacity-70">{d.dia}</span>
                  <span className="font-display text-sm">
                    {e === 'completado' ? '✓' : e === 'fallado' ? '✕' : e === 'ausente' ? '–' : e === 'descanso' ? '😎' : d.tipo === 'test' ? '🎯' : d.total}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <Leyenda color="bg-lime/40" texto="Normal" />
            <Leyenda color="bg-sky-400/40" texto="Suave" />
            <Leyenda color="bg-orange/50" texto="Re-test" />
            {estadosProp && <Leyenda color="bg-lime" texto="Hecho" />}
          </div>

          {detalle && <div className="mt-3">{detalle}</div>}
        </>
      )}

      <p className="mt-2 text-xs text-zinc-600">
        Punto de partida: {max} flexiones{entrada > 1 ? ` (desde el día ${entrada})` : ''}. El plan sube un poco cada día y los re-tests lo ajustan a cómo vas.
      </p>
    </div>
  )
}

function DetalleDia({ d, fechaInicio, estado }: { d: DiaPlan; fechaInicio?: string; estado?: EstadoDia }) {
  return (
    <div className="card text-sm">
      <div className="mb-2 flex justify-between font-semibold">
        <span>
          Día {d.dia}
          {fechaInicio && <span className="font-normal text-zinc-500"> · {diaSemana(fechaDeDia(fechaInicio, d.dia))}</span>}
        </span>
        <span className="text-zinc-400">
          {estado === 'ausente'
            ? 'Aún no estabas'
            : estado === 'descanso'
            ? 'Descanso 😎'
            : estado === 'completado'
            ? 'Hecho ✓'
            : estado === 'fallado'
              ? 'Fallado ✕'
              : d.tipo === 'test'
                ? 'Re-test 🎯'
                : d.tipo === 'suave'
                  ? 'Suave 🧘'
                  : 'Normal'}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {d.series.map((r, i) => (
          <span key={i} className="rounded-lg bg-zinc-800 px-2.5 py-1 font-display text-lg">
            {r}
            {d.variantes[i] && <span className="ml-1 font-sans text-xs text-lime">{nombreVariante(d.variantes[i])}</span>}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        {d.tipo === 'test'
          ? 'Calentamiento y después tu test de máximo: el plan se ajusta a tu nueva marca.'
          : `${d.series.length} series · ${d.total} flexiones · máximo previsto ≈ ${Math.round(d.maxBase)}`}
      </p>
    </div>
  )
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-3 rounded-sm ${color}`} /> {texto}
    </span>
  )
}

function Dato({ valor, texto }: { valor: string | number; texto: string }) {
  return (
    <div className="rounded-xl bg-panel px-2 py-2">
      <div className="font-display text-2xl leading-none">{valor}</div>
      <div className="text-[11px] text-zinc-500">{texto}</div>
    </div>
  )
}
