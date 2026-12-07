import type { Castigo } from '../lib/types'

interface Props {
  castigos: Castigo[]
  nombres: Record<string, string>
  onCumplir: (id: number) => void
}

/** Castigos pendientes que te han puesto tus compañeros */
export function MiCastigo({ castigos, nombres, onCumplir }: Props) {
  if (castigos.length === 0) return null
  return (
    <div className="mt-5 space-y-3">
      {castigos.map((c) => (
        <div key={c.id} className="rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-4">
          <div className="text-xs font-semibold uppercase tracking-widest text-red-400">
            😈 Castigo de {nombres[c.elegido_por] ?? 'tu compañero'} · día {c.dia}
          </div>
          <div className="mt-1 font-display text-3xl">{c.descripcion}</div>
          <button
            className="mt-3 w-full rounded-2xl bg-red-500 px-4 py-3 font-bold text-ink active:scale-[0.98]"
            onClick={() => onCumplir(c.id)}
          >
            Hecho, castigo cumplido ✅
          </button>
        </div>
      ))}
    </div>
  )
}
