import { MUSCULOS, rangoDeXp, type Rango } from '../config/rangos'
import type { XpPersona } from '../hooks/useRangos'

/** Emblema de un rango: insignia de color con su icono y nombre */
export function EmblemaRango({ rango, pequeno = false }: { rango: Rango; pequeno?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold ${
        pequeno ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ background: `${rango.tier.color}22`, color: rango.tier.color, boxShadow: `inset 0 0 0 1px ${rango.tier.color}55` }}
      title={rango.nombre}
    >
      <span aria-hidden>{rango.tier.emoji}</span>
      {rango.nombre}
    </span>
  )
}

/** Rango general (por flexiones totales) y fila compacta de los 4 músculos, para listas */
export function RangosMini({ xp }: { xp?: XpPersona }) {
  if (!xp) return null
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <EmblemaRango rango={rangoDeXp(xp.flexiones)} pequeno />
      {MUSCULOS.map((m) => {
        const r = rangoDeXp(xp[m.codigo])
        return (
          <span
            key={m.codigo}
            className="inline-flex items-center gap-0.5 rounded-full bg-zinc-900 px-1.5 py-0.5 text-[11px]"
            title={`${m.nombre}: ${r.nombre}`}
          >
            {m.emoji}
            <span style={{ color: r.tier.color }}>{r.tier.emoji}</span>
            {r.division && <span className="text-zinc-500">{r.division}</span>}
          </span>
        )
      })}
    </div>
  )
}

/** Tarjeta completa: rango general y el de cada músculo con su barra hasta el siguiente */
export function TarjetaRangos({ xp }: { xp?: XpPersona }) {
  if (!xp) return <div className="h-64 animate-pulse rounded-2xl bg-panel" />
  const general = rangoDeXp(xp.flexiones)
  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-3">
        <div
          className="flex size-16 shrink-0 items-center justify-center rounded-2xl text-4xl"
          style={{ background: `${general.tier.color}22`, boxShadow: `inset 0 0 0 2px ${general.tier.color}66` }}
        >
          {general.tier.emoji}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Rango general</div>
          <div className="font-display text-3xl leading-tight" style={{ color: general.tier.color }}>
            {general.nombre}
          </div>
          <div className="text-xs text-zinc-500">{xp.flexiones.toLocaleString('es-ES')} flexiones en total</div>
        </div>
      </div>
      <Barra rango={general} />

      <div className="space-y-3 border-t border-zinc-800 pt-4">
        {MUSCULOS.map((m) => {
          const r = rangoDeXp(xp[m.codigo])
          return (
            <div key={m.codigo}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">
                  {m.emoji} {m.nombre}
                </span>
                <EmblemaRango rango={r} pequeno />
              </div>
              <Barra rango={r} />
            </div>
          )
        })}
      </div>
      <p className="text-xs text-zinc-500">
        Cada flexión da XP a cada músculo; las variantes cargan más uno: diamante → tríceps, declinadas → hombros,
        arquero → pecho, palmada → un poco de todo.
      </p>
    </div>
  )
}

function Barra({ rango }: { rango: Rango }) {
  return (
    <div className="mt-1.5">
      <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.round(rango.progreso * 100)}%`, background: rango.tier.color }}
        />
      </div>
      <div className="mt-0.5 text-right text-[11px] text-zinc-500">
        {rango.siguiente ? `${rango.faltan!.toLocaleString('es-ES')} XP para ${rango.siguiente}` : 'Rango máximo 👑'}
      </div>
    </div>
  )
}
