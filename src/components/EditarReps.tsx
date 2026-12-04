import { useState } from 'react'
import type { DailySet } from '../lib/types'
import { Stepper } from './Stepper'

interface Props {
  serie: DailySet
  onGuardar: (reps: number) => void
  onCerrar: () => void
}

/** Hoja inferior para decir cuántas reps hiciste de verdad */
export function EditarReps({ serie, onGuardar, onCerrar }: Props) {
  const [reps, setReps] = useState(serie.completada ? serie.reps_hechas : serie.reps_objetivo)

  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/70" onClick={onCerrar}>
      <div
        className="mx-auto w-full max-w-md rounded-t-3xl border-t border-zinc-800 bg-panel px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-3xl">¿Cuántas hiciste?</h2>
        <p className="mb-6 text-zinc-400">Objetivo: {serie.reps_objetivo} flexiones</p>
        <Stepper value={reps} onChange={setReps} min={0} max={500} label="flexiones" />
        <div className="mt-8 flex flex-col gap-3">
          <button className="btn-primary" onClick={() => onGuardar(reps)}>
            Guardar
          </button>
          <button className="btn-ghost" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
