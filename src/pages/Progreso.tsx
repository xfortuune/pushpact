import { useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useProgreso } from '../hooks/useProgreso'
import { calcularEstadisticas, pasesPorDia, type Estadisticas } from '../lib/stats'
import { diaDelReto, diffDias, fechaDeDia, formatoLargo, hoyISO } from '../lib/dates'
import { sb } from '../lib/supabase'

import { Pantalla } from '../components/Pantalla'
import { DayGrid, LeyendaGrid, TEXTO_ESTADO } from '../components/DayGrid'
import { LineChart, type Serie } from '../components/LineChart'
import { InsigniasGrid } from '../components/InsigniasGrid'
import { Hucha } from '../components/Hucha'
import { FotosAntesDespues } from '../components/FotosAntesDespues'
import { RoadmapGrupo } from '../components/RoadmapGrupo'
import { useRangos } from '../hooks/useRangos'
import type { Profile, Test } from '../lib/types'

/** Colores de cada persona en las gráficas (tú siempre el primero) */
const COLORES = ['#7fab18', '#3d96dd', '#e8833a', '#b678e0']

const fmt = (n: number) => n.toLocaleString('es-ES')

export function Progreso() {
  const { session, reto } = useAuth()
  const { cargando, error, perfiles, series, tests, pesos, ganadas, extras, entradas, pases, recargar } = useProgreso()
  const [sel, setSel] = useState<number | null>(null)
  const uid = session!.user.id

  const diaHoy = reto ? diaDelReto(reto.fecha_inicio) : 0

  // Yo primero, luego el resto del grupo
  const personas = useMemo(() => {
    const yo = perfiles.find((p) => p.id === uid)
    return [yo, ...perfiles.filter((p) => p.id !== uid)].filter((p): p is Profile => !!p)
  }, [perfiles, uid])

  const stats = useMemo(
    () =>
      new Map<string, Estadisticas>(
        personas.map((p) => [
          p.id,
          calcularEstadisticas(
            series.filter((s) => s.user_id === p.id),
            diaHoy,
            reto?.duracion ?? 0,
            entradas[p.id] ?? 1,
            pasesPorDia(
              pases.filter((x) => x.user_id === p.id),
              reto?.fecha_inicio ?? '2000-01-01',
            ),
          ),
        ]),
      ),
    [personas, series, diaHoy, reto?.duracion, reto?.fecha_inicio, entradas, pases],
  )
  const rangos = useRangos(perfiles.map((p) => p.id))

  if (!reto) return null
  if (cargando) {
    return (
      <Pantalla>
        <h1 className="font-display text-4xl">Progreso</h1>
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-panel" />
        <div className="mt-4 h-80 animate-pulse rounded-2xl bg-panel" />
      </Pantalla>
    )
  }

  const color = (p: Profile) => COLORES[Math.max(0, personas.indexOf(p)) % COLORES.length]
  const nombre = (p: Profile) => (p.id === uid ? `${p.nombre} (tú)` : p.nombre)

  const seriesMax: Serie[] = personas.map((p) => ({
    nombre: p.nombre,
    color: color(p),
    puntos: puntosMax(tests.filter((t) => t.user_id === p.id && t.dia <= reto.duracion)),
  }))
  const seriesPeso: Serie[] = personas.map((p) => ({
    nombre: p.nombre,
    color: color(p),
    puntos: pesos
      .filter((w) => w.user_id === p.id)
      .map((w) => ({ x: diffDias(reto.fecha_inicio, w.fecha) + 1, y: w.peso })),
  }))

  return (
    <Pantalla>
      <h1 className="font-display text-4xl">Progreso</h1>
      {error && <p className="mt-3 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <CuentaAtras diaHoy={diaHoy} duracion={reto.duracion} fechaViaje={reto.fecha_viaje} destino={reto.destino} />

      <Seccion titulo="Hucha del viaje">
        <Hucha
          eurosPorFallo={reto.euros_por_fallo == null ? null : Number(reto.euros_por_fallo)}
          personas={personas.map((p) => ({
            id: p.id,
            nombre: p.nombre,
            color: color(p),
            estados: stats.get(p.id)!.estados,
          }))}
        />
      </Seccion>

      {/* El camino de cada uno */}
      <Seccion titulo={personas.length > 1 ? 'Roadmap del grupo' : 'Tu roadmap'}>
        <RoadmapGrupo
          personas={personas.map((p) => {
            const st = stats.get(p.id)!
            return {
              perfil: p,
              color: color(p),
              esYo: p.id === uid,
              estados: st.estados,
              diasCompletados: st.diasCompletados,
              rachaActual: st.rachaActual,
              entrada: entradas[p.id] ?? 1,
            }
          })}
          rangos={rangos}
          tests={tests}
          diaHoy={diaHoy}
          duracion={reto.duracion}
          dificultad={reto.dificultad}
          fechaInicio={reto.fecha_inicio}
        />
      </Seccion>

      {/* Cuadrículas */}
      <Seccion titulo={`Los ${reto.duracion} días`}>
        <div className="grid grid-cols-2 gap-4">
          {personas.map((p) => (
            <DayGrid
              key={p.id}
              nombre={nombre(p)}
              estados={stats.get(p.id)!.estados}
              diaHoy={diaHoy}
              seleccionado={sel}
              onSeleccionar={(d) => setSel((s) => (s === d ? null : d))}
            />
          ))}
        </div>
        <LeyendaGrid />
        {sel != null && (
          <div className="card mt-3 text-sm">
            <div className="mb-2 font-semibold">
              Día {sel} · {formatoLargo(fechaDeDia(reto.fecha_inicio, sel))}
            </div>
            {personas.map((p) => {
              const st = stats.get(p.id)!
              const r = st.reps[sel - 1]
              return (
                <div key={p.id} className="flex justify-between py-0.5">
                  <span className="text-zinc-400">{p.nombre}</span>
                  <span>
                    {TEXTO_ESTADO[st.estados[sel - 1]]}
                    {r.objetivo > 0 && (
                      <span className="text-zinc-500">
                        {' '}
                        · {r.hechas}/{r.objetivo}
                      </span>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </Seccion>

      {/* Comparativa */}
      <Seccion titulo={personas.length > 2 ? 'El grupo' : personas.length > 1 ? 'Cara a cara' : 'Tus números'}>
        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-3 text-left font-semibold" />
                {personas.map((p) => (
                  <th key={p.id} className="px-2 py-3 text-right font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: color(p) }} />
                      <span className="max-w-16 truncate">{p.nombre}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Fila etiqueta="🔥 Racha actual" valores={personas.map((p) => `${stats.get(p.id)!.rachaActual} d`)} />
              <Fila etiqueta="🏆 Racha máxima" valores={personas.map((p) => `${stats.get(p.id)!.rachaMax} d`)} />
              <Fila
                etiqueta="✅ Días completados"
                valores={personas.map((p) => `${stats.get(p.id)!.diasCompletados}/${reto.duracion - (entradas[p.id] ?? 1) + 1}`)}
              />
              <Fila
                etiqueta="💪 Flexiones totales"
                valores={personas.map((p) => fmt(stats.get(p.id)!.totalFlexiones))}
                destacada
              />
              <Fila
                etiqueta="⭐ Series extra"
                valores={personas.map((p) => {
                  const mias = extras.filter((e) => e.user_id === p.id)
                  return `${mias.length} · ${fmt(mias.reduce((a, e) => a + e.reps, 0))} reps`
                })}
              />
            </tbody>
          </table>
        </div>
      </Seccion>

      {/* Insignias */}
      <Seccion titulo="Insignias">
        <InsigniasGrid personas={personas} ganadas={ganadas} colorDe={color} />
      </Seccion>

      {/* Máximo */}
      <Seccion titulo="Evolución del máximo">
        <div className="card">
          {seriesMax.some((s) => s.puntos.length > 0) ? (
            <>
              <LineChart
                titulo="Máximo de flexiones en cada test"
                series={seriesMax}
                etiquetaX={(x) => (x === 0 ? 'Inicio' : `Día ${x}`)}
                formatoY={(y) => `${y}`}
              />
              <TablaDatos series={seriesMax} etiquetaX={(x) => (x === 0 ? 'Inicio' : `Día ${x}`)} formatoY={String} />
            </>
          ) : (
            <p className="text-sm text-zinc-500">Aún no hay tests.</p>
          )}
        </div>
      </Seccion>

      {/* Peso */}
      <Seccion titulo="Peso">
        <div className="card">
          {seriesPeso.some((s) => s.puntos.length > 0) ? (
            <>
              <LineChart
                titulo="Evolución del peso"
                series={seriesPeso}
                etiquetaX={(x) => (x <= 0 ? 'Antes' : `Día ${x}`)}
                formatoY={(y) => `${y.toLocaleString('es-ES')} kg`}
              />
              <TablaDatos
                series={seriesPeso}
                etiquetaX={(x) => (x <= 0 ? 'Antes' : `Día ${x}`)}
                formatoY={(y) => `${y.toLocaleString('es-ES')} kg`}
              />
            </>
          ) : (
            <p className="text-sm text-zinc-500">Nadie ha registrado su peso todavía.</p>
          )}
          <RegistrarPeso uid={uid} onGuardado={recargar} />
        </div>
      </Seccion>

      <Seccion titulo="Antes y después">
        <FotosAntesDespues uid={uid} personas={personas.map((p) => ({ id: p.id, nombre: p.nombre, color: color(p) }))} />
      </Seccion>
    </Pantalla>
  )
}

function CuentaAtras({
  diaHoy,
  duracion,
  fechaViaje,
  destino,
}: {
  diaHoy: number
  duracion: number
  fechaViaje: string | null
  destino: string | null
}) {
  const diasReto = Math.max(0, duracion - Math.max(diaHoy, 0))
  if (!fechaViaje) {
    return (
      <div className="card mt-5 text-center text-sm text-zinc-400">
        ✈️ Pon la fecha del viaje en <b className="text-zinc-200">Perfil</b> para ver la cuenta atrás.
      </div>
    )
  }
  const faltan = diffDias(hoyISO(), fechaViaje)
  return (
    <div className="mt-5 rounded-3xl bg-gradient-to-br from-lime to-[#8fd400] p-5 text-ink">
      <div className="text-sm font-bold uppercase tracking-widest opacity-70">
        ✈️ Viaje{destino ? ` a ${destino}` : ''}
      </div>
      {faltan > 0 ? (
        <div className="font-display text-6xl leading-none">
          Faltan {faltan} {faltan === 1 ? 'día' : 'días'}
        </div>
      ) : faltan === 0 ? (
        <div className="font-display text-6xl leading-none">¡Es hoy! 🎉</div>
      ) : (
        <div className="font-display text-5xl leading-none">Viaje hecho 🏖️</div>
      )}
      <div className="mt-2 text-sm font-semibold opacity-80">
        {formatoLargo(fechaViaje)}
        {diaHoy >= 1 && diasReto > 0 && ` · quedan ${diasReto} días de reto`}
      </div>
    </div>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-zinc-500">{titulo}</h2>
      {children}
    </section>
  )
}

function Fila({ etiqueta, valores, destacada }: { etiqueta: string; valores: string[]; destacada?: boolean }) {
  return (
    <tr className="border-b border-zinc-800/60 last:border-0">
      <td className="px-4 py-3 text-zinc-300">{etiqueta}</td>
      {valores.map((v, i) => (
        <td key={i} className={`px-2 py-3 text-right tabular-nums ${destacada ? 'font-display text-2xl' : 'font-semibold'}`}>
          {v}
        </td>
      ))}
    </tr>
  )
}

/** Vista de tabla de los datos de una gráfica (accesible y para ver los números exactos) */
function TablaDatos({
  series,
  etiquetaX,
  formatoY,
}: {
  series: Serie[]
  etiquetaX: (x: number) => string
  formatoY: (y: number) => string
}) {
  const xs = [...new Set(series.flatMap((s) => s.puntos.map((p) => p.x)))].sort((a, b) => a - b)
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-zinc-500">Ver datos</summary>
      <table className="mt-2 w-full">
        <thead>
          <tr className="text-xs text-zinc-500">
            <th className="py-1 text-left font-normal" />
            {series.map((s) => (
              <th key={s.nombre} className="py-1 text-right font-normal">
                {s.nombre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {xs.map((x) => (
            <tr key={x} className="border-t border-zinc-800/60">
              <td className="py-1 text-zinc-400">{etiquetaX(x)}</td>
              {series.map((s) => {
                const p = s.puntos.find((q) => q.x === x)
                return (
                  <td key={s.nombre} className="py-1 text-right tabular-nums">
                    {p ? formatoY(p.y) : '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

function RegistrarPeso({ uid, onGuardado }: { uid: string; onGuardado: () => Promise<void> }) {
  const [peso, setPeso] = useState('')
  const [msg, setMsg] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    const n = Number(peso.replace(',', '.'))
    if (!n) return
    setGuardando(true)
    const { error } = await sb().from('weights').upsert({ user_id: uid, fecha: hoyISO(), peso: n })
    setGuardando(false)
    if (error) setMsg(error.message)
    else {
      setMsg('Peso de hoy guardado ✅')
      setPeso('')
      await onGuardado()
    }
  }

  return (
    <div className="mt-4 border-t border-zinc-800 pt-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            className="input py-3"
            inputMode="decimal"
            placeholder="Tu peso de hoy"
            value={peso}
            onChange={(e) => setPeso(e.target.value.replace(/[^\d.,]/g, ''))}
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500">kg</span>
        </div>
        <button className="btn-secondary" disabled={!peso || guardando} onClick={guardar}>
          Guardar
        </button>
      </div>
      {msg && <p className="mt-2 text-sm text-zinc-400">{msg}</p>}
    </div>
  )
}

/** Puntos de la gráfica del máximo: el último test de antes de empezar cuenta como "Inicio" (día 0) */
function puntosMax(tests: Test[]) {
  const antes = tests.filter((t) => t.dia <= 0).at(-1)
  return [...(antes ? [{ x: 0, y: antes.max_reps }] : []), ...tests.filter((t) => t.dia > 0).map((t) => ({ x: t.dia, y: t.max_reps }))]
}
