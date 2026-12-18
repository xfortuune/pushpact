import { useState } from 'react'
import { planConfig } from '../config/planConfig'
import type { DailySet } from '../lib/types'

interface Props {
  serie: DailySet
  /** Índice visible (Serie 1, 2…) */
  numero: number
  bloqueada?: boolean
  onToggle: () => void
  onEditar: () => void
}

/** Una serie del día: toda la fila es un botón grande para marcarla */
export function SerieRow({ serie, numero, bloqueada, onToggle, onEditar }: Props) {
  const hecha = serie.completada
  const parcial = hecha && serie.reps_hechas < serie.reps_objetivo
  const castigo = serie.es_castigo
  const variante = planConfig.variantes.find((v) => v.codigo === serie.variante)
  const [verComo, setVerComo] = useState(false)

  const color = castigo
    ? hecha
      ? 'border-red-500 bg-red-500/20'
      : 'border-red-500/50 bg-red-500/5'
    : parcial
      ? 'border-orange bg-orange/15'
      : hecha
        ? 'border-lime bg-lime/15'
        : 'border-zinc-800 bg-panel'

  return (
    <div>
      <div className={`flex items-stretch overflow-hidden rounded-2xl border-2 transition ${color}`}>
        <button
          type="button"
          disabled={bloqueada}
          onClick={onToggle}
          className="flex flex-1 items-center gap-4 px-4 py-4 text-left active:scale-[0.99] disabled:opacity-50"
          aria-pressed={hecha}
        >
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl border-2 text-2xl font-bold transition ${
              hecha
                ? castigo
                  ? 'border-red-500 bg-red-500 text-ink'
                  : parcial
                    ? 'border-orange bg-orange text-ink'
                    : 'border-lime bg-lime text-ink'
                : 'border-zinc-600'
            }`}
          >
            {hecha ? '✓' : ''}
          </span>
          <span className="flex-1">
            <span
              className={`block text-sm font-semibold uppercase tracking-wide ${castigo ? 'text-red-400' : serie.es_deuda ? 'text-indigo-300' : 'text-zinc-400'}`}
            >
              {castigo ? '😈 Serie castigo' : serie.es_deuda ? '🌙 Deuda del turno de noche' : `Serie ${numero}`}
              {variante && <span className="ml-1.5 normal-case text-lime">· {variante.nombre}</span>}
            </span>
            <span className="font-display text-3xl leading-tight">
              {parcial ? (
                <>
                  {serie.reps_hechas}
                  <span className="text-xl text-zinc-500">/{serie.reps_objetivo}</span>
                </>
              ) : (
                serie.reps_objetivo
              )}{' '}
              <span className="font-sans text-base font-normal normal-case text-zinc-500">
                {variante ? `flexiones ${variante.nombre.split(' ')[0].toLowerCase()}` : 'flexiones'}
              </span>
            </span>
          </span>
        </button>
        <button
          type="button"
          disabled={bloqueada}
          onClick={onEditar}
          className="border-l border-zinc-800/80 px-5 text-xl text-zinc-400 active:bg-zinc-800 disabled:opacity-50"
          aria-label={`Editar reps de la serie ${numero}`}
        >
          ✏️
        </button>
      </div>
      {variante && (
        <button
          type="button"
          onClick={() => setVerComo((v) => !v)}
          className="mt-1 w-full px-2 text-left text-xs font-semibold text-zinc-500"
          aria-expanded={verComo}
        >
          {verComo ? `💡 ${variante.como}` : '💡 ¿Cómo se hace? ▼'}
        </button>
      )}
    </div>
  )
}
