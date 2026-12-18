import { useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { sb } from '../lib/supabase'
import { diaDelReto, fechaFin, formatoLargo } from '../lib/dates'
import { Pantalla } from '../components/Pantalla'
import { InstalarApp } from '../components/InstalarApp'
import { InvitarAmigo } from '../components/InvitarAmigo'
import { EstiloSelector } from '../components/EstiloSelector'
import { planConfig, type Dificultad, type Duracion, type Estilo } from '../config/planConfig'
import { TarjetaRangos } from '../components/Rangos'
import { useRangos } from '../hooks/useRangos'

export function Perfil() {
  const { reto } = useAuth()
  // key: al cambiar de partida, el formulario se rellena con la nueva
  return <PerfilPartida key={reto?.id} />
}

function PerfilPartida() {
  const { profile, tests, reto, retos, session, recargar, salir } = useAuth()
  const [nombre, setNombre] = useState(profile?.nombre ?? '')
  const [inicio, setInicio] = useState(reto?.fecha_inicio ?? '')
  const [duracion, setDuracion] = useState<Duracion>(reto?.duracion ?? 60)
  const [dificultad, setDificultad] = useState<Dificultad>(reto?.dificultad ?? 'moderada')
  const [viaje, setViaje] = useState(reto?.fecha_viaje ?? '')
  const [destino, setDestino] = useState(reto?.destino ?? '')
  const [euros, setEuros] = useState(String(reto?.euros_por_fallo ?? planConfig.hucha.eurosPorFalloDefecto))
  const [msg, setMsg] = useState('')
  const rangos = useRangos(profile ? [profile.id] : [])

  if (!profile || !reto) return null
  const ultimoMax = [...tests].sort((a, b) => b.dia - a.dia)[0]?.max_reps
  const empezado = diaDelReto(reto.fecha_inicio) >= 1
  const coop = reto.modo === 'coop'

  async function guardarNombre() {
    const { error } = await sb().from('profiles').update({ nombre: nombre.trim() }).eq('id', profile!.id)
    setMsg(error ? error.message : 'Nombre guardado ✅')
    await recargar()
  }

  async function guardarEstilo(e: Estilo) {
    const { error } = await sb().from('profiles').update({ estilo: e }).eq('id', profile!.id)
    setMsg(error ? error.message : 'Estilo guardado ✅ Se aplica a los días que aún no has empezado.')
    await recargar()
  }

  async function guardarReto() {
    const cambios: Record<string, unknown> = {
      dificultad,
      fecha_viaje: viaje || null,
      destino: destino.trim() || null,
      euros_por_fallo: Math.max(0, Number(euros.replace(',', '.')) || 0),
    }
    // El camino (duración y fecha de inicio) solo se puede cambiar antes de empezar
    if (!empezado) {
      cambios.fecha_inicio = inicio
      cambios.duracion = duracion
    }
    const { error } = await sb().from('retos').update(cambios).eq('id', reto!.id)
    setMsg(error ? error.message : 'Reto guardado ✅')
    await recargar()
  }

  return (
    <Pantalla>
      <h1 className="font-display text-4xl">Perfil</h1>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Dato titulo="Máximo actual" valor={ultimoMax ?? '—'} />
        <Dato titulo="Peso inicial" valor={profile.peso_inicial ? `${profile.peso_inicial} kg` : '—'} />
      </div>

      <Bloque titulo="🏆 Tus rangos">
        <TarjetaRangos xp={rangos[profile.id]} />
      </Bloque>

      <InstalarApp />

      <Bloque titulo="Tu nombre">
        <input className="input" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} />
        <button className="btn-secondary" disabled={!nombre.trim() || nombre === profile.nombre} onClick={guardarNombre}>
          Guardar nombre
        </button>
      </Bloque>

      <Bloque titulo="Cómo entrenas">
        <EstiloSelector valor={profile.estilo ?? 'series'} max={ultimoMax} dificultad={reto.dificultad} onCambio={guardarEstilo} />
        {coop && <p className="text-sm text-zinc-500">Es solo tuyo: cada uno elige el suyo.</p>}
      </Bloque>

      <Bloque titulo={`Partida ${reto.ranura} · ${coop ? 'camino compartido' : 'tu camino'}`}>
        <p className="text-sm text-zinc-400">
          {coop ? `🤝 Cooperativo · ${reto.jugadores} personas` : '🧍 Solo'} · código <span className="font-mono text-zinc-200">{reto.codigo}</span>
        </p>
        {coop && !empezado && <InvitarAmigo codigo={reto.codigo} />}

        <Grupo label="Duración">
          <Opciones
            valor={duracion}
            opciones={planConfig.duraciones.map((d) => ({ valor: d, texto: `${d} días` }))}
            onCambio={setDuracion}
            bloqueado={empezado}
          />
        </Grupo>
        <Grupo label="Dificultad">
          <Opciones
            valor={dificultad}
            opciones={(Object.keys(planConfig.dificultades) as Dificultad[]).map((d) => ({
              valor: d,
              texto: `${planConfig.dificultades[d].emoji} ${planConfig.dificultades[d].nombre}`,
            }))}
            onCambio={setDificultad}
          />
        </Grupo>
        <p className="-mt-1 text-sm text-zinc-500">{planConfig.dificultades[dificultad].descripcion}</p>

        <Campo label="Fecha de inicio">
          <input
            type="date"
            className="input disabled:opacity-50"
            value={inicio}
            disabled={empezado}
            onChange={(e) => setInicio(e.target.value)}
          />
        </Campo>
        {inicio && <p className="-mt-1 text-sm text-zinc-500">Termina el {formatoLargo(fechaFin(inicio, duracion))}</p>}
        {empezado && (
          <p className="text-sm text-zinc-500">🔒 El reto ya ha empezado: solo puedes cambiar la dificultad.</p>
        )}

        <Campo label="Fecha del viaje">
          <input type="date" className="input" value={viaje} onChange={(e) => setViaje(e.target.value)} />
        </Campo>
        <Campo label="Destino">
          <input className="input" value={destino} placeholder="¿A dónde vais?" onChange={(e) => setDestino(e.target.value)} />
        </Campo>
        <Campo label="🐷 Hucha: euros por día fallado">
          <div className="relative">
            <input
              className="input"
              inputMode="decimal"
              value={euros}
              onChange={(e) => setEuros(e.target.value.replace(/[^\d.,]/g, ''))}
            />
            <span className="absolute right-5 top-1/2 -translate-y-1/2 text-zinc-500">€</span>
          </div>
        </Campo>
        <button className="btn-secondary" disabled={!inicio} onClick={guardarReto}>
          Guardar camino
        </button>
      </Bloque>

      {msg && <p className="mt-4 text-center text-sm text-zinc-400">{msg}</p>}

      <SalirDelReto
        retoId={reto.id}
        ranura={reto.ranura}
        coop={coop}
        jugadores={reto.jugadores}
        quedan={retos.length - 1}
        onSalido={recargar}
      />

      <p className="mt-8 text-center text-xs text-zinc-600">{session?.user.email}</p>
      <button className="btn-ghost mt-2 w-full" onClick={() => void salir()}>
        Cerrar sesión
      </button>
    </Pantalla>
  )
}

function Opciones<T extends string | number>({
  valor,
  opciones,
  onCambio,
  bloqueado = false,
}: {
  valor: T
  opciones: { valor: T; texto: string }[]
  onCambio: (v: T) => void
  bloqueado?: boolean
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          disabled={bloqueado && o.valor !== valor}
          onClick={() => onCambio(o.valor)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            o.valor === valor ? 'bg-orange text-ink' : 'bg-zinc-800 text-zinc-300'
          } disabled:opacity-30`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}

function Dato({ titulo, valor }: { titulo: string; valor: ReactNode }) {
  return (
    <div className="card">
      <div className="text-xs uppercase tracking-widest text-zinc-500">{titulo}</div>
      <div className="mt-1 font-display text-3xl">{valor}</div>
    </div>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-8 flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-500">{titulo}</h2>
      {children}
    </section>
  )
}

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-zinc-400">{label}</span>
      {children}
    </label>
  )
}

function Grupo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-zinc-400">{label}</span>
      {children}
    </div>
  )
}


/** Borrar la partida que estás viendo (con confirmación); el entreno y los tests se quedan */
function SalirDelReto({
  retoId,
  ranura,
  coop,
  jugadores,
  quedan,
  onSalido,
}: {
  retoId: string
  ranura: number
  coop: boolean
  jugadores: number
  /** Partidas que te quedan después de borrar esta */
  quedan: number
  onSalido: () => Promise<void>
}) {
  const [abierto, setAbierto] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState('')

  async function salir() {
    setSaliendo(true)
    setError('')
    const { error } = await sb().rpc('salir_del_reto', { p_reto: retoId })
    if (error) {
      setError(error.message)
      setSaliendo(false)
      return
    }
    await onSalido() // pasa a otra partida, o a crear una si no queda ninguna
  }

  if (!abierto) {
    return (
      <Bloque titulo={`Borrar la partida ${ranura}`}>
        <p className="text-sm text-zinc-500">
          ¿Ya no quieres seguir esta partida? Bórrala y deja la ranura libre para otra. Para tener otra partida a la vez no
          hace falta borrar nada: usa una ranura libre de arriba.
        </p>
        <button
          className="w-full rounded-2xl border border-red-500/40 px-4 py-3 font-semibold text-red-300 active:scale-[0.98]"
          onClick={() => setAbierto(true)}
        >
          🗑️ Borrar la partida {ranura}
        </button>
      </Bloque>
    )
  }

  return (
    <Bloque titulo={`Borrar la partida ${ranura}`}>
      <div className="rounded-2xl border-2 border-red-500/60 bg-red-500/10 p-4 text-sm">
        <p className="font-semibold text-red-200">¿Seguro? Esto no se puede deshacer.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-300">
          <li>Se borran los comodines, castigos e insignias de esta partida.</li>
          <li>Tus entrenos, tu máximo, tu peso y tus fotos son tuyos y se quedan (y siguen contando en tus otras partidas).</li>
          {coop && jugadores > 1 && <li>Tus compañeros siguen con la partida sin ti.</li>}
          {quedan === 0 && <li>Es tu única partida: después podrás crear otra o unirte con un código.</li>}
        </ul>
        <div className="mt-4 flex gap-2">
          <button className="btn-ghost flex-1" disabled={saliendo} onClick={() => setAbierto(false)}>
            Cancelar
          </button>
          <button
            className="flex-1 rounded-2xl bg-red-500 px-4 py-3 font-bold text-ink disabled:opacity-50"
            disabled={saliendo}
            onClick={() => void salir()}
          >
            {saliendo ? 'Borrando…' : 'Sí, borrar'}
          </button>
        </div>
        {error && <p className="mt-2 text-red-400">{error}</p>}
      </div>
    </Bloque>
  )
}
