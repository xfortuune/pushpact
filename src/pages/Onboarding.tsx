import { useState, type ReactNode } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { diaDelReto, fechaDeDia, fechaFin, formatoLargo, hoyISO } from '../lib/dates'
import { diaEntrada } from '../lib/partidas'
import { configDificultad, planConfig, type Dificultad, type Duracion, type Estilo, type Modo } from '../config/planConfig'
import { Logo } from '../components/Logo'
import { Stepper } from '../components/Stepper'
import { PlanCalendario } from '../components/PlanCalendario'
import { EstiloSelector } from '../components/EstiloSelector'

type Paso = 'nombre' | 'modo' | 'coop' | 'codigo' | 'duracion' | 'dificultad' | 'inicio' | 'test' | 'peso' | 'resumen'

interface RetoAjeno {
  modo: Modo
  duracion: Duracion
  dificultad: Dificultad
  fecha_inicio: string
  creador: string
  miembros: number
  jugadores: number
}

const DESC_DURACION: Record<Duracion, string> = {
  30: 'Un mes para coger el hábito',
  60: 'Dos meses: se nota el cambio',
  90: 'Tres meses de transformación',
  120: 'El reto completo, 4 meses',
}

/** Próximo lunes (o el de la semana que viene si hoy es lunes) */
function proximoLunes(): string {
  const hoy = hoyISO()
  const dow = new Date(`${hoy}T00:00:00Z`).getUTCDay() // 0 domingo … 1 lunes
  const faltan = ((8 - dow) % 7) || 7
  return fechaDeDia(hoy, faltan + 1)
}

/**
 * Primera vez en la app: nombre → camino (solo / cooperativo, duración, dificultad, inicio)
 * → test inicial → peso → calendario generado.
 * En cooperativo, el segundo se une con el código de 6 letras y usa el mismo camino.
 */
export function Onboarding() {
  const { session, profile, testsBD, retos, creandoPartida, setCreandoPartida, elegirPartida, recargar } = useAuth()
  // Ya tiene partida pero le falta el test (se cortó a medias)
  const reto = creandoPartida ? null : (retos[0] ?? null)
  const uid = session!.user.id
  const testHecho = testsBD.length > 0

  // Si ya tiene reto (se cortó a medias), solo falta el test
  const [paso, setPaso] = useState<Paso>(profile ? (reto ? 'test' : 'modo') : 'nombre')
  const [historial, setHistorial] = useState<Paso[]>([])
  const [nombre, setNombre] = useState(profile?.nombre ?? '')
  const [modo, setModo] = useState<Modo>('solo')
  const [unirse, setUnirse] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [ajeno, setAjeno] = useState<RetoAjeno | null>(null)
  const [duracion, setDuracion] = useState<Duracion>(60)
  const [dificultad, setDificultad] = useState<Dificultad>('moderada')
  const [jugadores, setJugadores] = useState(2)
  const [estilo, setEstilo] = useState<Estilo>(profile?.estilo ?? 'series')
  const [inicio, setInicio] = useState(hoyISO())
  const [max, setMax] = useState(testsBD.at(-1)?.max_reps ?? 15)
  const [peso, setPeso] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  function ir(p: Paso) {
    setError('')
    setHistorial((h) => [...h, paso])
    setPaso(p)
  }
  function atras() {
    setError('')
    setHistorial((h) => {
      const prev = h.at(-1)
      if (prev) setPaso(prev)
      return h.slice(0, -1)
    })
  }
  /** Tras elegir el camino: test y peso (si no están hechos) y resumen */
  const despuesDelCamino = () => ir(testHecho ? 'resumen' : 'test')

  // Camino efectivo (el propio o el del reto al que me uno)
  const camino = reto ?? (unirse && ajeno ? ajeno : { modo, duracion, dificultad, fecha_inicio: inicio, jugadores: modo === 'coop' ? jugadores : 1 })
  // Si me uno a un reto ya empezado, mi camino arranca hoy (los días de antes no cuentan)
  const entrada = !reto && unirse && ajeno ? diaEntrada(ajeno.fecha_inicio, hoyISO()) : 1

  async function buscarCodigo() {
    setCargando(true)
    setError('')
    const { data, error } = await sb().rpc('ver_reto_por_codigo', { p_codigo: codigo })
    setCargando(false)
    const r = (data as RetoAjeno[] | null)?.[0]
    if (error) return setError(error.message)
    if (!r) return setError('No hay ningún reto con ese código. Revísalo.')
    if (r.modo !== 'coop') return setError('Ese reto es individual.')
    if (diaDelReto(r.fecha_inicio) > r.duracion) return setError('Ese reto ya ha terminado: pídele que cree uno nuevo.')
    setAjeno(r)
  }

  async function empezar() {
    setCargando(true)
    setError('')
    try {
      const pesoNum = peso ? Number(peso.replace(',', '.')) : null
      const p = await sb()
        .from('profiles')
        .upsert(
          { id: uid, nombre: nombre.trim(), estilo, ...(pesoNum || !profile ? { peso_inicial: pesoNum } : {}) },
          { onConflict: 'id' },
        )
      if (p.error) throw p.error

      const r = reto
        ? { error: null }
        : unirse
        ? await sb().rpc('unirse_a_reto', { p_codigo: codigo })
        : await sb().rpc('crear_reto', {
            p_modo: modo,
            p_duracion: duracion,
            p_dificultad: dificultad,
            p_fecha_inicio: inicio,
            p_jugadores: modo === 'coop' ? jugadores : 1,
          })
      if (r.error) throw r.error

      if (!testHecho) {
        const t = await sb().from('tests').upsert({ user_id: uid, max_reps: max }, { onConflict: 'user_id,fecha' })
        if (t.error) throw t.error
      }
      if (pesoNum) {
        const w = await sb().from('weights').upsert({ user_id: uid, fecha: hoyISO(), peso: pesoNum })
        if (w.error) throw w.error
      }
      const nuevo = (r as { data?: { id?: string } | null }).data
      if (nuevo?.id) elegirPartida(nuevo.id)
      await recargar()
      setCreandoPartida(false)
    } catch (e) {
      setError(traducir(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)))
      setCargando(false)
    }
  }

  const total = profile ? 9 : 10
  const n = historial.length + 1

  return (
    <div className="flex min-h-dvh flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="mb-6 flex items-center justify-between">
        {historial.length > 0 ? (
          <button className="-ml-2 px-2 py-1 text-2xl text-zinc-400" onClick={atras} aria-label="Atrás">
            ←
          </button>
        ) : creandoPartida ? (
          <button className="-ml-2 px-2 py-1 font-semibold text-zinc-400" onClick={() => setCreandoPartida(false)}>
            ✕ Cancelar
          </button>
        ) : (
          <Logo small />
        )}
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
          <div className="h-full bg-lime transition-all" style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />
        </div>
      </div>

      {paso === 'nombre' && (
        <Seccion titulo="¿Cómo te llamas?" sub="Así te verá tu compañero si hacéis el reto juntos.">
          <input
            autoFocus
            className="input"
            value={nombre}
            maxLength={40}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Tu nombre"
          />
          <Siguiente disabled={!nombre.trim()} onClick={() => ir('modo')} />
        </Seccion>
      )}

      {paso === 'modo' && (
        <Seccion
          titulo={creandoPartida ? `Partida nueva` : 'Elige tu camino'}
          sub={
            creandoPartida
              ? 'Lo que entrenes cada día cuenta en todas tus partidas.'
              : '¿Cómo quieres hacer el reto?'
          }
        >
          <Opcion
            emoji="🧍"
            titulo="Solo"
            texto="Tu reto, a tu ritmo. Sin compañero."
            activa={modo === 'solo'}
            onClick={() => setModo('solo')}
          />
          <Opcion
            emoji="🤝"
            titulo="Cooperativo"
            texto="De 2 a 4 amigos: veis el progreso de todos en directo, os animáis y os ponéis castigos."
            activa={modo === 'coop'}
            onClick={() => setModo('coop')}
          />
          <Siguiente
            onClick={() => {
              setUnirse(false)
              ir(modo === 'coop' ? 'coop' : 'duracion')
            }}
          />
        </Seccion>
      )}

      {paso === 'coop' && (
        <Seccion titulo="Reto cooperativo" sub="Uno crea el reto y los demás se unen con un código.">
          <Opcion
            emoji="✨"
            titulo="Crear un reto nuevo"
            texto="Eliges cuántos sois, la duración y la dificultad, y te damos un código para tus amigos."
            activa={!unirse}
            onClick={() => setUnirse(false)}
          />
          {!unirse && (
            <div className="card">
              <p className="mb-2 text-sm text-zinc-400">¿Cuántos sois contándote a ti?</p>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={jugadores === n}
                    onClick={() => setJugadores(n)}
                    className={`rounded-xl border-2 py-3 font-display text-3xl transition ${
                      jugadores === n ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-panel'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Opcion
            emoji="🔑"
            titulo="Tengo un código"
            texto="Un amigo ya ha creado el reto y te ha pasado su código."
            activa={unirse}
            onClick={() => setUnirse(true)}
          />
          <Siguiente onClick={() => ir(unirse ? 'codigo' : 'duracion')} />
        </Seccion>
      )}

      {paso === 'codigo' && (
        <Seccion titulo="Código del reto" sub="Son 6 letras o números. Te lo ha pasado quien creó el reto.">
          <input
            autoFocus
            className="input text-center font-display text-4xl tracking-[0.3em] uppercase"
            value={codigo}
            maxLength={6}
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => {
              setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              setAjeno(null)
            }}
            placeholder="ABC123"
            aria-label="Código del reto"
          />
          {!ajeno && (
            <button className="btn-secondary" disabled={codigo.length !== 6 || cargando} onClick={buscarCodigo}>
              {cargando ? 'Buscando…' : 'Buscar reto'}
            </button>
          )}
          {ajeno && (
            <div className="card border-lime/40">
              <p className="text-sm text-zinc-400">Reto de</p>
              <p className="font-display text-3xl">{ajeno.creador}</p>
              <ResumenCamino camino={ajeno} />
              {diaDelReto(ajeno.fecha_inicio) > 1 && (
                <p className="mt-3 text-sm text-zinc-400">
                  ⏩ Va por el <b className="text-zinc-100">día {diaDelReto(ajeno.fecha_inicio)}</b>. Te unes hoy: tu plan empieza
                  desde tu punto de partida y los días anteriores no cuentan como fallados.
                </p>
              )}
            </div>
          )}
          {error && <p className="text-center text-sm text-red-400">{error}</p>}
          {ajeno && <Siguiente texto="Unirme a este reto" onClick={despuesDelCamino} />}
        </Seccion>
      )}

      {paso === 'duracion' && (
        <Seccion titulo="¿Cuántos días?" sub="Se puede cambiar hasta el día que empiece.">
          <div className="grid grid-cols-2 gap-3">
            {planConfig.duraciones.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDuracion(d)}
                aria-pressed={duracion === d}
                className={`rounded-2xl border-2 p-4 text-left transition ${
                  duracion === d ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-panel'
                }`}
              >
                <div className="font-display text-5xl leading-none">{d}</div>
                <div className="text-sm font-semibold text-zinc-300">días</div>
                <div className="mt-1 text-xs text-zinc-500">{DESC_DURACION[d]}</div>
              </button>
            ))}
          </div>
          <Siguiente onClick={() => ir('dificultad')} />
        </Seccion>
      )}

      {paso === 'dificultad' && (
        <Seccion
          titulo="Dificultad"
          sub={modo === 'coop' ? 'Será la misma para los dos.' : 'Cambia el volumen y las reglas del reto.'}
        >
          {(Object.keys(planConfig.dificultades) as Dificultad[]).map((d) => {
            const c = planConfig.dificultades[d]
            return (
              <Opcion
                key={d}
                emoji={c.emoji}
                titulo={c.nombre}
                texto={c.descripcion}
                activa={dificultad === d}
                onClick={() => setDificultad(d)}
              />
            )
          })}
          <Siguiente onClick={() => ir('inicio')} />
        </Seccion>
      )}

      {paso === 'inicio' && (
        <Seccion titulo="¿Cuándo empiezas?" sub={`Terminarás el ${formatoLargo(fechaFin(inicio, duracion))}.`}>
          <div className="grid grid-cols-3 gap-2">
            {[
              { t: 'Hoy', f: hoyISO() },
              { t: 'Mañana', f: fechaDeDia(hoyISO(), 2) },
              { t: 'El lunes', f: proximoLunes() },
            ].map((o) => (
              <button
                key={o.t}
                type="button"
                onClick={() => setInicio(o.f)}
                aria-pressed={inicio === o.f}
                className={`rounded-2xl border-2 px-2 py-3 font-semibold transition ${
                  inicio === o.f ? 'border-lime bg-lime/10 text-lime' : 'border-zinc-800 bg-panel'
                }`}
              >
                {o.t}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-zinc-400">U otra fecha</span>
            <input
              type="date"
              className="input"
              min={hoyISO()}
              value={inicio}
              onChange={(e) => e.target.value && setInicio(e.target.value)}
            />
          </label>
          {modo === 'coop' && (
            <p className="text-sm text-zinc-500">Tu amigo tiene que unirse con el código antes de esa fecha.</p>
          )}
          <Siguiente onClick={despuesDelCamino} />
        </Seccion>
      )}

      {paso === 'test' && (
        <Seccion titulo="Test inicial" sub="Haz ahora el máximo de flexiones seguidas con buena técnica.">
          <ul className="card space-y-2 text-sm text-zinc-300">
            <li>✅ Cuerpo recto de cabeza a talones</li>
            <li>✅ Pecho a un puño del suelo</li>
            <li>✅ Brazos totalmente estirados arriba</li>
            <li>❌ Sin rodillas, sin parar a descansar</li>
          </ul>
          <Stepper value={max} onChange={setMax} min={1} max={200} label="flexiones" />
          <Siguiente onClick={() => ir('peso')} />
        </Seccion>
      )}

      {paso === 'peso' && (
        <Seccion titulo="Peso inicial" sub="Opcional. Lo usaremos para la gráfica de evolución.">
          <div className="relative">
            <input
              className="input pr-14"
              inputMode="decimal"
              value={peso}
              onChange={(e) => setPeso(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="75,5"
            />
            <span className="absolute right-5 top-1/2 -translate-y-1/2 text-zinc-500">kg</span>
          </div>
          <Siguiente texto={peso ? 'Siguiente' : 'Saltar'} onClick={() => ir('resumen')} />
        </Seccion>
      )}

      {paso === 'resumen' && (
        <Seccion titulo={`Tu calendario, ${nombre.trim()} 🔥`} sub="Así queda tu reto de flexiones:">
          <div className="card">
            <ResumenCamino camino={camino} />
          </div>
          <EstiloSelector valor={estilo} onCambio={setEstilo} max={max} dificultad={camino.dificultad} />
          <PlanCalendario
            max={max}
            duracion={camino.duracion}
            dificultad={camino.dificultad}
            estilo={estilo}
            fechaInicio={camino.fecha_inicio}
            entrada={entrada}
          />
          <p className="text-sm text-zinc-500">
            Cada 15 días haces un re-test y el plan se ajusta a tu nuevo máximo. Cada 7.º día es suave.
          </p>
          <div className="mt-auto flex flex-col gap-3">
            <button className="btn-primary" disabled={cargando} onClick={() => void empezar()}>
              {cargando ? 'Preparando…' : unirse ? '¡Unirme y empezar! 🤝' : '¡Empezar el reto! 💪'}
            </button>
            {error && <p className="text-center text-sm text-red-400">{error}</p>}
          </div>
        </Seccion>
      )}
    </div>
  )
}

/** Línea de resumen: modo · duración · dificultad · fecha */
function ResumenCamino({
  camino,
}: {
  camino: { modo: Modo; duracion: number; dificultad: string; fecha_inicio: string; jugadores?: number }
}) {
  const dif = configDificultad(camino.dificultad)
  return (
    <div className="mt-2 flex flex-wrap gap-2 text-sm">
      <Chip>{camino.modo === 'coop' ? `🤝 Cooperativo · ${camino.jugadores ?? 2} personas` : '🧍 Solo'}</Chip>
      <Chip>📅 {camino.duracion} días</Chip>
      <Chip>
        {dif.emoji} {dif.nombre}
      </Chip>
      <Chip>🚀 {camino.fecha_inicio === hoyISO() ? 'Empieza hoy' : formatoLargo(camino.fecha_inicio)}</Chip>
    </div>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-zinc-800 px-3 py-1 font-semibold text-zinc-200">{children}</span>
}

function Opcion({
  emoji,
  titulo,
  texto,
  activa,
  onClick,
}: {
  emoji: string
  titulo: string
  texto: string
  activa: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`flex items-start gap-4 rounded-2xl border-2 p-4 text-left transition ${
        activa ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-panel'
      }`}
    >
      <span className="text-4xl leading-none">{emoji}</span>
      <span>
        <span className="block font-display text-2xl leading-tight">{titulo}</span>
        <span className="text-sm text-zinc-400">{texto}</span>
      </span>
    </button>
  )
}

function Siguiente({ onClick, disabled, texto = 'Siguiente' }: { onClick: () => void; disabled?: boolean; texto?: string }) {
  return (
    <button className="btn-primary mt-auto" disabled={disabled} onClick={onClick}>
      {texto}
    </button>
  )
}

function Seccion({ titulo, sub, children }: { titulo: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="mb-1">
        <h1 className="font-display text-4xl leading-tight">{titulo}</h1>
        <p className="mt-2 text-zinc-400">{sub}</p>
      </div>
      {children}
    </div>
  )
}

function traducir(msg: string): string {
  if (/ya estás en ese reto/i.test(msg)) return 'Ya estás en ese reto.'
  if (/3 partidas/i.test(msg)) return 'Ya tienes 3 partidas: borra una en Perfil para crear otra.'
  if (/código no válido/i.test(msg)) return 'Ese código no existe.'
  if (/ya ha terminado/i.test(msg)) return 'Ese reto ya ha terminado.'
  if (/fetch|network/i.test(msg)) return 'Sin conexión. Inténtalo de nuevo.'
  return msg
}
