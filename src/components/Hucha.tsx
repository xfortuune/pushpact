import type { EstadoDia } from '../lib/estadoDia'
import { planConfig } from '../config/planConfig'

export interface PersonaHucha {
  id: string
  nombre: string
  color: string
  estados: EstadoDia[]
}

/** Días ya pasados que no se completaron (fallados o a medias). Hoy no cuenta. */
export const diasFallados = (estados: EstadoDia[]) => estados.filter((e) => e === 'fallado' || e === 'parcial').length

const euros = (n: number) =>
  n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 })

/** Hucha del viaje: cada día fallado mete dinero en el bote común */
export function Hucha({ personas, eurosPorFallo }: { personas: PersonaHucha[]; eurosPorFallo: number | null }) {
  const precio = eurosPorFallo ?? planConfig.hucha.eurosPorFalloDefecto
  const filas = personas.map((p) => ({ ...p, fallos: diasFallados(p.estados) }))
  const total = filas.reduce((a, f) => a + f.fallos * precio, 0)

  return (
    <div className="card">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-zinc-500">Bote acumulado</div>
          <div className="font-display text-6xl leading-none text-lime">{euros(total)}</div>
        </div>
        <div className="text-5xl" aria-hidden>
          🐷
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-400">
        {euros(precio)} por cada día sin completar. Se gasta todo en el viaje 🍻
      </p>
      <ul className="mt-4 space-y-2">
        {filas.map((f) => (
          <li key={f.id} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: f.color }} />
              {f.nombre}
              <span className="text-zinc-500">
                · {f.fallos} {f.fallos === 1 ? 'día fallado' : 'días fallados'}
              </span>
            </span>
            <span className="font-semibold tabular-nums">{euros(f.fallos * precio)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-zinc-600">Si recuperas el día de ayer con un comodín, se descuenta solo.</p>
    </div>
  )
}
