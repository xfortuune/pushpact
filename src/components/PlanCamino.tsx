import { Fragment, useEffect, useRef } from 'react'
import { nombreVariante, type DiaPlan } from '../lib/plan'
import type { EstadoDia } from '../lib/estadoDia'

/** Desplazamiento horizontal de cada nodo: un zigzag suave como un sendero */
const ZIGZAG = [0, 1, 1.6, 1, 0, -1, -1.6, -1]
const PASO = 44 // px por unidad de zigzag

/**
 * El camino estilo Duolingo: un nodo por día en zigzag, agrupados por semanas,
 * con los re-tests, las variantes nuevas y la meta como hitos.
 * Toca un nodo para ver sus series (se abren justo debajo).
 */
export function PlanCamino({
  plan,
  estados,
  diaHoy,
  sel,
  onSel,
  detalle,
}: {
  plan: DiaPlan[]
  estados?: EstadoDia[]
  diaHoy?: number
  sel: number | null
  onSel: (dia: number) => void
  detalle: React.ReactNode
}) {
  const hoyRef = useRef<HTMLDivElement>(null)

  // Al abrir el camino a mitad del reto, centra el día de hoy
  useEffect(() => {
    if (diaHoy && diaHoy > 3) hoyRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [diaHoy])

  // Día en que aparece cada variante por primera vez
  const vistas = new Set<string>()
  const nuevas = new Map<number, string[]>()
  for (const d of plan) {
    const n = d.variantes.filter((v): v is string => !!v && !vistas.has(v))
    n.forEach((v) => vistas.add(v))
    if (n.length) nuevas.set(d.dia, [...new Set(n)])
  }

  return (
    <div className="flex flex-col items-center pb-2">
      {plan.map((d, i) => {
        const estado = estados?.[d.dia - 1]
        const esHoy = diaHoy === d.dia
        const semana = Math.floor((d.dia - 1) / 7) + 1
        const inicioSemana = (d.dia - 1) % 7 === 0
        const x = ZIGZAG[i % ZIGZAG.length] * PASO

        return (
          <Fragment key={d.dia}>
            {inicioSemana && <CabeceraSemana semana={semana} dias={plan.slice(i, i + 7)} estados={estados} />}

            {nuevas.get(d.dia)?.map((v) => (
              <div key={v} className="my-2 rounded-full bg-lime/10 px-3 py-1 text-xs font-semibold text-lime">
                🔓 Nueva variante: {nombreVariante(v)}
              </div>
            ))}

            <div ref={esHoy ? hoyRef : undefined} className="relative my-2" style={{ transform: `translateX(${x}px)` }}>
              {esHoy && (
                <div className="absolute -top-7 left-1/2 -translate-x-1/2 animate-bounce rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-ink">
                  HOY
                  <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-white" />
                </div>
              )}
              <Nodo d={d} estado={estado} esHoy={esHoy} activo={sel === d.dia} onClick={() => onSel(d.dia)} />
            </div>

            {sel === d.dia && <div className="my-2 w-full">{detalle}</div>}
          </Fragment>
        )
      })}

      <div className="mt-4 flex flex-col items-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-orange/20 text-4xl shadow-[0_6px_0_rgba(255,122,47,0.35)]">
          🏆
        </div>
        <div className="mt-2 font-display text-xl">¡Meta!</div>
        <div className="text-xs text-zinc-500">Día {plan.length} · test final</div>
      </div>
    </div>
  )
}

function CabeceraSemana({ semana, dias, estados }: { semana: number; dias: DiaPlan[]; estados?: EstadoDia[] }) {
  const hechos = estados ? dias.filter((d) => estados[d.dia - 1] === 'completado').length : 0
  // Días de la semana en los que ya estabas (si te uniste a mitad, los de antes no cuentan)
  const tuyos = estados ? dias.filter((d) => estados[d.dia - 1] !== 'ausente').length : dias.length
  const total = dias.reduce((a, d) => a + d.total, 0)
  const completa = estados && tuyos > 0 && hechos === tuyos
  return (
    <div
      className={`mb-2 mt-5 flex w-full items-center justify-between rounded-2xl px-4 py-3 first:mt-0 ${
        completa ? 'bg-lime text-ink' : 'bg-zinc-900'
      }`}
    >
      <div>
        <div className={`text-[11px] font-semibold uppercase tracking-widest ${completa ? 'text-ink/70' : 'text-zinc-500'}`}>
          Semana {semana}
        </div>
        <div className="font-display text-lg leading-tight">
          Días {dias[0].dia}–{dias.at(-1)!.dia}
        </div>
      </div>
      <div className="text-right text-xs">
        {estados && (
          <div className="font-semibold">
            {completa ? '✓ ' : ''}
            {tuyos === 0 ? 'Aún no estabas' : `${hechos}/${tuyos} días`}
          </div>
        )}
        <div className={completa ? 'text-ink/70' : 'text-zinc-500'}>≈ {total.toLocaleString('es-ES')} flexiones</div>
      </div>
    </div>
  )
}

/** Colores del nodo: [fondo, sombra inferior (efecto 3D), texto] */
function colores(d: DiaPlan, estado?: EstadoDia): [string, string, string] {
  switch (estado) {
    case 'completado':
      return ['bg-lime', '#7fae16', 'text-ink']
    case 'parcial':
      return ['bg-orange', '#b4501a', 'text-ink']
    case 'fallado':
      return ['bg-red-500/80', '#7f1d1d', 'text-white']
    case 'pendiente':
      return ['bg-zinc-100', '#9ca3af', 'text-ink']
    case 'descanso':
      return ['bg-sky-400/60', '#0369a1', 'text-ink']
    case 'ausente':
      return ['border-2 border-dashed border-zinc-700 bg-transparent', 'transparent', 'text-zinc-600']
  }
  if (d.tipo === 'test') return ['bg-orange/25', 'rgba(255,122,47,0.3)', 'text-orange']
  if (d.tipo === 'suave') return ['bg-sky-400/20', 'rgba(56,189,248,0.25)', 'text-sky-300']
  return ['bg-zinc-800', '#202329', 'text-zinc-300']
}

function Nodo({
  d,
  estado,
  esHoy,
  activo,
  onClick,
}: {
  d: DiaPlan
  estado?: EstadoDia
  esHoy: boolean
  activo: boolean
  onClick: () => void
}) {
  const [fondo, sombra, texto] = colores(d, esHoy && estado !== 'completado' ? 'pendiente' : estado)
  const icono =
    estado === 'completado' ? '✓' : estado === 'fallado' ? '✕' : estado === 'ausente' ? '–' : estado === 'descanso' ? '😎' : d.tipo === 'test' ? '🎯' : d.tipo === 'suave' ? '🧘' : null
  const conVariante = d.variantes.some(Boolean)

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Día ${d.dia}: ${d.tipo === 'test' ? 're-test' : `${d.total} flexiones`}`}
      aria-pressed={activo}
      style={{ boxShadow: `0 6px 0 ${sombra}` }}
      className={`relative flex size-16 flex-col items-center justify-center rounded-full leading-none transition active:translate-y-1 active:shadow-none ${fondo} ${texto} ${
        activo ? 'ring-4 ring-white/80' : esHoy ? 'ring-4 ring-lime/60' : ''
      }`}
    >
      {icono ? (
        <span className={icono.length === 1 ? 'text-2xl font-bold' : 'text-2xl'}>{icono}</span>
      ) : (
        <span className="font-display text-xl">{d.total}</span>
      )}
      <span className="mt-0.5 text-[9px] font-semibold opacity-70">día {d.dia}</span>
      {conVariante && estado !== 'completado' && (
        <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-ink text-[10px]">
          💎
        </span>
      )}
    </button>
  )
}
