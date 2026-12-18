import type { EstadoDia } from '../lib/estadoDia'
import { esDiaTest } from '../lib/plan'

export const COLOR_ESTADO: Record<EstadoDia, string> = {
  completado: 'bg-lime',
  parcial: 'bg-orange',
  fallado: 'bg-red-500/80',
  pendiente: 'bg-zinc-700',
  futuro: 'bg-zinc-800/60',
  ausente: 'bg-transparent border border-dashed border-zinc-700',
  descanso: 'bg-sky-400/60',
}

export const TEXTO_ESTADO: Record<EstadoDia, string> = {
  completado: 'Completado',
  parcial: 'Parcial',
  fallado: 'Fallado',
  pendiente: 'En curso',
  futuro: 'Por llegar',
  ausente: 'Aún no estaba',
  descanso: 'Descanso (pase)',
}

interface Props {
  nombre: string
  estados: EstadoDia[]
  diaHoy: number
  seleccionado: number | null
  onSeleccionar: (dia: number) => void
}

/** Cuadrícula de todos los días del reto: una fila por semana, una casilla por día */
export function DayGrid({ nombre, estados, diaHoy, seleccionado, onSeleccionar }: Props) {
  return (
    <div>
      <div className="mb-2 truncate text-center text-sm font-semibold">{nombre}</div>
      <div className="grid grid-cols-7 gap-[3px]" role="grid" aria-label={`Calendario de ${nombre}`}>
        {estados.map((e, i) => {
          const dia = i + 1
          const esHoy = dia === diaHoy
          const sel = dia === seleccionado
          return (
            <button
              key={dia}
              type="button"
              onClick={() => onSeleccionar(dia)}
              aria-label={`Día ${dia}: ${TEXTO_ESTADO[e]}`}
              className={`relative aspect-square rounded-[4px] transition ${COLOR_ESTADO[e]} ${
                sel ? 'ring-2 ring-white ring-offset-1 ring-offset-ink' : esHoy ? 'ring-2 ring-lime/70' : ''
              }`}
            >
              {esDiaTest(dia) && e === 'futuro' && (
                <span className="absolute inset-0 m-auto size-1.5 rounded-full bg-orange/80" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function LeyendaGrid() {
  const items: EstadoDia[] = ['completado', 'descanso', 'parcial', 'fallado', 'futuro']
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
      {items.map((e) => (
        <span key={e} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-[3px] ${COLOR_ESTADO[e]}`} />
          {TEXTO_ESTADO[e]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="relative size-3 rounded-[3px] bg-zinc-800">
          <span className="absolute inset-0 m-auto size-1.5 rounded-full bg-orange/80" />
        </span>
        Re-test
      </span>
    </div>
  )
}
