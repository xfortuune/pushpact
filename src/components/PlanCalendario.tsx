import { useState } from 'react'
import { nombreVariante, planCompleto, type DiaPlan } from '../lib/plan'
import { fechaDeDia } from '../lib/dates'

const ESTILO: Record<DiaPlan['tipo'], string> = {
  normal: 'bg-lime/15 text-lime',
  suave: 'bg-sky-400/15 text-sky-300',
  test: 'bg-orange/20 text-orange',
}

const diaSemana = (iso: string) =>
  new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )

/**
 * Calendario de flexiones generado para el camino elegido.
 * Cada casilla: número de día y total de flexiones. Toca un día para ver sus series.
 */
export function PlanCalendario({
  max,
  duracion,
  dificultad,
  estilo = 'series',
  fechaInicio,
}: {
  max: number
  duracion: number
  dificultad: string
  estilo?: string
  fechaInicio?: string
}) {
  const plan = planCompleto(max, duracion, dificultad, estilo)
  const [diaSel, setDiaSel] = useState<number | null>(1)
  const sel: DiaPlan | null = plan.find((d) => d.dia === diaSel) ?? null
  const total = plan.reduce((a, d) => a + d.total, 0)

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Dato valor={duracion} texto="días" />
        <Dato valor={total.toLocaleString('es-ES')} texto="flexiones aprox." />
        <Dato valor={plan.filter((d) => d.tipo === 'test').length} texto="re-tests" />
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Calendario del reto">
        {plan.map((d) => (
          <button
            key={d.dia}
            type="button"
            onClick={() => setDiaSel(d.dia)}
            aria-label={`Día ${d.dia}: ${d.total} flexiones`}
            className={`flex aspect-square flex-col items-center justify-center rounded-md leading-none transition ${ESTILO[d.tipo]} ${
              sel?.dia === d.dia ? 'ring-2 ring-white' : ''
            }`}
          >
            <span className="text-[9px] opacity-70">{d.dia}</span>
            <span className="font-display text-sm">{d.tipo === 'test' ? '🎯' : d.total}</span>
          </button>
        ))}
      </div>

      <div className="mt-2 flex justify-center gap-4 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-lime/40" /> Normal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-sky-400/40" /> Suave
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-orange/50" /> Re-test
        </span>
      </div>

      {sel && (
        <div className="card mt-3 text-sm">
          <div className="mb-2 flex justify-between font-semibold">
            <span>
              Día {sel.dia}
              {fechaInicio && <span className="font-normal text-zinc-500"> · {diaSemana(fechaDeDia(fechaInicio, sel.dia))}</span>}
            </span>
            <span className="text-zinc-400">
              {sel.tipo === 'test' ? 'Re-test 🎯' : sel.tipo === 'suave' ? 'Suave 🧘' : 'Normal'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sel.series.map((r, i) => (
              <span key={i} className="rounded-lg bg-zinc-800 px-2.5 py-1 font-display text-lg">
                {r}
                {sel.variantes[i] && (
                  <span className="ml-1 font-sans text-xs text-lime">{nombreVariante(sel.variantes[i])}</span>
                )}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {sel.tipo === 'test'
              ? 'Calentamiento y después tu test de máximo: el plan se ajusta a tu nueva marca.'
              : `${sel.series.length} series · ${sel.total} flexiones · máximo previsto ≈ ${Math.round(sel.maxBase)}`}
          </p>
        </div>
      )}
      <p className="mt-2 text-xs text-zinc-600">
        Punto de partida: {max} flexiones. El plan sube un poco cada día y los re-tests lo ajustan a cómo vas.
      </p>
    </div>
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
