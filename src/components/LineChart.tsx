import { useMemo, useRef, useState } from 'react'

export interface Serie {
  nombre: string
  color: string
  puntos: { x: number; y: number }[]
}

interface Props {
  series: Serie[]
  /** Texto del eje X para un valor (p. ej. "Día 15") */
  etiquetaX: (x: number) => string
  /** Formato de los valores (p. ej. "75,5 kg") */
  formatoY: (y: number) => string
  altura?: number
  /** Etiqueta accesible del gráfico */
  titulo: string
}

const W = 340
const M = { top: 12, right: 44, bottom: 22, left: 30 }

/** Gráfica de líneas ligera en SVG: leyenda, etiqueta al final de cada línea y tooltip al tocar */
export function LineChart({ series, etiquetaX, formatoY, altura = 180, titulo }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [hoverX, setHoverX] = useState<number | null>(null)
  const H = altura

  const { xMin, xMax, yMin, yMax, xs } = useMemo(() => {
    const todos = series.flatMap((s) => s.puntos)
    const xsUnicos = [...new Set(todos.map((p) => p.x))].sort((a, b) => a - b)
    const ys = todos.map((p) => p.y)
    let lo = Math.min(...ys)
    let hi = Math.max(...ys)
    const pad = Math.max(1, (hi - lo) * 0.15)
    lo = Math.floor(lo - pad)
    hi = Math.ceil(hi + pad)
    return {
      xMin: xsUnicos[0] ?? 0,
      xMax: Math.max(xsUnicos[xsUnicos.length - 1] ?? 1, (xsUnicos[0] ?? 0) + 1),
      yMin: lo,
      yMax: hi,
      xs: xsUnicos,
    }
  }, [series])

  if (series.every((s) => s.puntos.length === 0)) return null

  const sx = (x: number) => M.left + ((x - xMin) / (xMax - xMin)) * (W - M.left - M.right)
  const sy = (y: number) => M.top + (1 - (y - yMin) / (yMax - yMin)) * (H - M.top - M.bottom)
  const ticksY = [yMin, Math.round((yMin + yMax) / 2), yMax]

  function mover(clientX: number) {
    const svg = ref.current
    if (!svg || xs.length === 0) return
    const r = svg.getBoundingClientRect()
    const px = ((clientX - r.left) / r.width) * W
    let mejor = xs[0]
    for (const x of xs) if (Math.abs(sx(x) - px) < Math.abs(sx(mejor) - px)) mejor = x
    setHoverX(mejor)
  }

  const valoresHover =
    hoverX == null
      ? []
      : series
          .map((s) => ({ s, p: s.puntos.find((p) => p.x === hoverX) }))
          .filter((v): v is { s: Serie; p: { x: number; y: number } } => !!v.p)

  return (
    <div className="relative">
      {/* Leyenda (siempre, con 2 series) */}
      {series.length > 1 && (
        <div className="mb-2 flex gap-4 text-xs text-zinc-300">
          {series.map((s) => (
            <span key={s.nombre} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.nombre}
            </span>
          ))}
        </div>
      )}

      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={titulo}
        onPointerMove={(e) => mover(e.clientX)}
        onPointerDown={(e) => mover(e.clientX)}
        onPointerLeave={() => setHoverX(null)}
      >
        {/* Rejilla horizontal discreta */}
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={sy(t)} y2={sy(t)} stroke="#27272a" strokeWidth={1} />
            <text x={M.left - 6} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={10} fill="#71717a">
              {t}
            </text>
          </g>
        ))}
        {/* Eje X: primer y último valor */}
        {[xMin, xMax].map((x) => (
          <text key={x} x={sx(x)} y={H - 6} textAnchor={x === xMin ? 'start' : 'end'} fontSize={10} fill="#71717a">
            {etiquetaX(x)}
          </text>
        ))}

        {hoverX != null && (
          <line x1={sx(hoverX)} x2={sx(hoverX)} y1={M.top} y2={H - M.bottom} stroke="#52525b" strokeWidth={1} />
        )}

        {series.map((s) => {
          if (s.puntos.length === 0) return null
          const d = s.puntos.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)},${sy(p.y)}`).join(' ')
          const ultimo = s.puntos[s.puntos.length - 1]
          return (
            <g key={s.nombre}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {s.puntos.map((p) => (
                <circle
                  key={p.x}
                  cx={sx(p.x)}
                  cy={sy(p.y)}
                  r={p.x === hoverX ? 5 : 4}
                  fill={s.color}
                  stroke="#15181d"
                  strokeWidth={2}
                />
              ))}
              {/* Etiqueta directa al final de la línea (texto en color neutro) */}
              <text x={sx(ultimo.x) + 8} y={sy(ultimo.y)} dy="0.32em" fontSize={11} fontWeight={600} fill="#e4e4e7">
                {formatoY(ultimo.y)}
              </text>
            </g>
          )
        })}
      </svg>

      {hoverX != null && valoresHover.length > 0 && (
        <div
          className="pointer-events-none absolute top-6 rounded-lg border border-zinc-700 bg-ink/95 px-3 py-2 text-xs shadow-lg"
          style={{
            left: `${(sx(hoverX) / W) * 100}%`,
            transform: sx(hoverX) > W / 2 ? 'translateX(calc(-100% - 8px))' : 'translateX(8px)',
          }}
        >
          <div className="mb-1 font-semibold text-zinc-300">{etiquetaX(hoverX)}</div>
          {valoresHover.map(({ s, p }) => (
            <div key={s.nombre} className="flex items-center gap-2 whitespace-nowrap text-zinc-100">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.nombre}: <b>{formatoY(p.y)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
