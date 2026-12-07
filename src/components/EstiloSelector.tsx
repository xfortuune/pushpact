import { planConfig, type Estilo } from '../config/planConfig'
import { planDelDia } from '../lib/plan'

/**
 * Elegir cómo repartir las flexiones: muchas series cortas o 3 series largas.
 * Enseña cómo quedaría el día 1 con tu máximo para que se vea la diferencia.
 */
export function EstiloSelector({
  valor,
  onCambio,
  max,
  dificultad,
  disabled = false,
}: {
  valor: Estilo
  onCambio: (e: Estilo) => void
  max: number | null | undefined
  dificultad: string
  disabled?: boolean
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(planConfig.estilos) as Estilo[]).map((e) => {
        const c = planConfig.estilos[e]
        const ejemplo = max ? planDelDia(1, max, dificultad, e).series : null
        const activa = valor === e
        return (
          <button
            key={e}
            type="button"
            disabled={disabled}
            onClick={() => onCambio(e)}
            className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] disabled:opacity-50 ${
              activa ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-panel'
            }`}
          >
            <span className="text-2xl">{c.emoji}</span>
            <span className="font-semibold">{c.nombre}</span>
            <span className="text-xs text-zinc-400">{c.descripcion}</span>
            {ejemplo && (
              <span className="mt-1 rounded-lg bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-300">
                {ejemplo.length}×: {ejemplo.join(' · ')}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
