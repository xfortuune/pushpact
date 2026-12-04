import { insignias } from '../config/insignias'
import type { InsigniaGanada } from '../hooks/useProgreso'
import type { Profile } from '../lib/types'

interface Props {
  personas: Profile[]
  ganadas: InsigniaGanada[]
  colorDe: (p: Profile) => string
}

/** Las insignias del reto y quién tiene cada una */
export function InsigniasGrid({ personas, ganadas, colorDe }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {insignias.map((ins) => {
        const quien = personas.filter((p) => ganadas.some((g) => g.user_id === p.id && g.codigo === ins.codigo))
        const alguno = quien.length > 0
        return (
          <div key={ins.codigo} className={`card flex flex-col items-center text-center ${alguno ? '' : 'opacity-50'}`}>
            <div className={`text-4xl ${alguno ? '' : 'grayscale'}`}>{ins.emoji}</div>
            <div className="mt-1 font-semibold leading-tight">{ins.nombre}</div>
            <div className="mt-0.5 text-xs text-zinc-500">{ins.descripcion}</div>
            <div className="mt-2 flex min-h-5 flex-wrap justify-center gap-1">
              {quien.length === 0 ? (
                <span className="text-xs text-zinc-600">🔒 Bloqueada</span>
              ) : (
                quien.map((p) => (
                  <span key={p.id} className="flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-xs">
                    <span className="size-1.5 rounded-full" style={{ background: colorDe(p) }} />
                    {p.nombre}
                  </span>
                ))
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
