import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useDia } from '../hooks/useDia'
import { diaDelReto, formatoLargo } from '../lib/dates'
import { esDiaSuave, esDiaTest } from '../lib/plan'
import { lanzarConfeti } from '../lib/confeti'
import { avisarProgreso } from '../lib/datos'
import { Feed } from '../components/Feed'
import { InstalarApp } from '../components/InstalarApp'
import { configDificultad } from '../config/planConfig'
import { sb } from '../lib/supabase'
import { InvitarAmigo } from '../components/InvitarAmigo'
import { PlanCalendario } from '../components/PlanCalendario'
import { EstiloSelector } from '../components/EstiloSelector'
import { Pantalla } from '../components/Pantalla'
import { SerieRow } from '../components/SerieRow'
import { EditarReps } from '../components/EditarReps'
import { RetestCard } from '../components/RetestCard'
import { AmigoCard } from '../components/AmigoCard'
import { MiCastigo } from '../components/MiCastigo'
import { useCompaneros } from '../hooks/useAmigo'
import { Descanso, desbloquearAudio } from '../components/Descanso'
import { SeriesExtra } from '../components/SeriesExtra'
import type { DailySet } from '../lib/types'

export function Hoy() {
  const { reto } = useAuth()
  if (!reto) return null
  const dia = diaDelReto(reto.fecha_inicio)

  if (dia < 1) return <AntesDeEmpezar dia={dia} />
  if (dia > reto.duracion) {
    return (
      <Pantalla>
        <h1 className="font-display text-4xl">¡Reto terminado! 🏆</h1>
        <p className="mt-2 text-zinc-400">
          {reto.duracion} días hechos.{reto.fecha_viaje ? ' Ahora, a hacer las maletas.' : ' Eres una máquina.'}
        </p>
      </Pantalla>
    )
  }
  return <DiaActivo dia={dia} />
}

/** Antes del día 1: cuenta atrás, invitación (cooperativo) y el calendario que viene */
function AntesDeEmpezar({ dia }: { dia: number }) {
  const { reto, tests, session, profile, recargar } = useAuth()
  const [companeros, setCompaneros] = useState<string[] | undefined>(undefined)
  const uid = session!.user.id

  useEffect(() => {
    if (reto?.modo !== 'coop') return
    const buscar = () =>
      void sb()
        .from('profiles')
        .select('nombre')
        .neq('id', uid)
        .order('created_at')
        .then(({ data }) => setCompaneros(((data as { nombre: string }[]) ?? []).map((p) => p.nombre)))
    buscar()
    const alVolver = () => document.visibilityState === 'visible' && buscar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [reto?.modo, uid])

  if (!reto) return null
  const faltan = 1 - dia
  const max = [...tests].sort((a, b) => b.dia - a.dia)[0]?.max_reps ?? 15
  const estilo = profile?.estilo ?? 'series'
  const pendientes = Math.max(0, reto.jugadores - 1 - (companeros?.length ?? 0))

  return (
    <Pantalla>
      <h1 className="font-display text-4xl">Calentando motores 🔥</h1>
      <p className="mt-2 text-zinc-400">
        Tu reto de {reto.duracion} días empieza el <b className="text-zinc-100">{formatoLargo(reto.fecha_inicio)}</b>.
        Faltan {faltan} {faltan === 1 ? 'día' : 'días'}.
      </p>
      <InstalarApp descartable />

      {reto.modo === 'coop' && companeros !== undefined && (
        <>
          {companeros.length > 0 && (
            <p className="card mt-5 text-center">
              🤝 Ya {companeros.length === 1 ? 'se ha unido' : 'se han unido'} <b>{listaNombres(companeros)}</b>.{' '}
              {pendientes === 0
                ? '¡Estáis todos, listos para empezar!'
                : `Falta${pendientes === 1 ? '' : 'n'} ${pendientes} por unirse.`}
            </p>
          )}
          {pendientes > 0 && <InvitarAmigo codigo={reto.codigo} className="mt-5" />}
        </>
      )}

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-widest text-zinc-500">Cómo quieres entrenar</h2>
      <EstiloSelector
        valor={estilo}
        max={max}
        dificultad={reto.dificultad}
        onCambio={async (e) => {
          await sb().from('profiles').update({ estilo: e }).eq('id', uid)
          await recargar()
        }}
      />

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-widest text-zinc-500">Tu calendario</h2>
      <PlanCalendario
        max={max}
        duracion={reto.duracion}
        dificultad={reto.dificultad}
        estilo={estilo}
        fechaInicio={reto.fecha_inicio}
      />
    </Pantalla>
  )
}

function DiaActivo({ dia }: { dia: number }) {
  const { profile, tests, reto } = useAuth()
  const dif = configDificultad(reto?.dificultad)
  const total = reto?.duracion ?? 0
  const coop = reto?.modo === 'coop'
  const d = useDia(dia)
  const a = useCompaneros(dia)
  const [editando, setEditando] = useState<DailySet | null>(null)
  const [verAyer, setVerAyer] = useState(false)
  const [descansoDesde, setDescansoDesde] = useState<number | null>(null)

  /** Al marcar una serie de hoy (y quedar más por hacer) empieza el descanso */
  function empezarDescanso(s: DailySet) {
    if (s.dia !== dia || s.completada) return
    if (!d.hoy.some((x) => x.numero_serie !== s.numero_serie && !x.completada)) return
    desbloquearAudio()
    setDescansoDesde(Date.now())
  }

  const esTest = esDiaTest(dia)
  const testHecho = tests.some((t) => t.dia === dia)
  const todoHecho = d.hoyCompleto && (!esTest || testHecho)

  // Confeti solo cuando el día pasa de incompleto a completo (no al abrir un día ya hecho)
  const previo = useRef<boolean | null>(null)
  useEffect(() => {
    if (d.cargando) return
    if (previo.current === false && todoHecho) {
      lanzarConfeti()
      avisarProgreso() // revisa insignias
    }
    previo.current = todoHecho
  }, [todoHecho, d.cargando])

  const hechas = d.hoy.reduce((a, s) => a + s.reps_hechas, 0)
  const objetivo = d.hoy.reduce((a, s) => a + s.reps_objetivo, 0)
  const pct = objetivo ? Math.min(100, Math.round((hechas / objetivo) * 100)) : 0
  const hayCastigo = d.hoy.some((s) => s.es_castigo)
  // Mis castigos pendientes (el de ayer se anula si lo recupero con comodín)
  const castigosPendientes = a.misCastigos.filter(
    (c) => !c.cumplido && !(c.dia === dia - 1 && d.ayerCompleto),
  )

  return (
    <Pantalla>
      <p className="text-sm font-semibold uppercase tracking-widest text-zinc-500">Hola, {profile?.nombre}</p>
      <h1 className="font-display text-6xl leading-none">
        Día <span className="text-lime">{dia}</span>
        <span className="text-3xl text-zinc-600">/{total}</span>
      </h1>
      <Etiqueta tipo={esTest ? 'test' : esDiaSuave(dia) ? 'suave' : 'normal'} />
      <InstalarApp descartable />

      {/* Barra de progreso del día */}
      <div className="mt-5">
        <div className="mb-1 flex justify-between text-sm text-zinc-400">
          <span>
            <b className="text-zinc-100">{hechas}</b> / {objetivo} flexiones
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${todoHecho ? 'bg-lime' : 'bg-lime/70'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <MiCastigo castigos={castigosPendientes} nombres={a.nombres} onCumplir={(id) => void a.cumplirCastigo(id)} />

      {/* Comodín para recuperar ayer */}
      {d.puedeUsarComodin && (
        <div className="card mt-5 border-orange/40">
          <p className="font-semibold">Ayer quedó sin completar 😬</p>
          <p className="mt-1 text-sm text-zinc-400">
            {hayCastigo ? 'Por eso hoy tienes una serie castigo. ' : ''}Si lo hiciste y no lo marcaste, gasta un comodín
            (te quedan {d.comodinesRestantes} de {dif.comodines}){hayCastigo || coop ? ' y se quita el castigo' : ''}.
          </p>
          <button className="btn-secondary mt-3 w-full" onClick={() => void d.usarComodin().then(() => setVerAyer(true))}>
            Usar comodín para el día {dia - 1}
          </button>
        </div>
      )}

      {hayCastigo && !d.puedeUsarComodin && (
        <p className="mt-5 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          😈 Ayer fallaste: hoy toca serie castigo.
        </p>
      )}

      {d.error && <p className="mt-4 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{d.error}</p>}

      {/* Series de hoy */}
      <div className="mt-6 space-y-3">
        {d.cargando
          ? Array.from({ length: 5 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-panel" />)
          : d.hoy.map((s, i) => (
              <SerieRow
                key={s.numero_serie}
                serie={s}
                numero={i + 1}
                onToggle={() => {
                  empezarDescanso(s)
                  void d.alternar(s)
                }}
                onEditar={() => setEditando(s)}
              />
            ))}
      </div>

      {esTest && !d.cargando && <RetestCard dia={dia} />}

      {todoHecho && !d.cargando && (
        <div className="mt-6 rounded-2xl bg-lime px-5 py-4 text-center text-ink">
          <div className="font-display text-3xl">¡Día {dia} completado! 💪</div>
          <div className="text-sm font-semibold">Mañana más. Faltan {total - dia} días.</div>
        </div>
      )}

      {!d.cargando && <SeriesExtra dia={dia} />}

      {/* El día de cada compañero, en directo (solo en cooperativo) */}
      {coop &&
        (a.cargando ? (
          <div className="mt-8 h-32 animate-pulse rounded-2xl bg-panel" />
        ) : a.companeros.length === 0 ? (
          <SinCompaneros />
        ) : (
          a.companeros.map((c) => (
            <AmigoCard
              key={c.perfil.id}
              dia={dia}
              amigo={c.perfil}
              hoy={c.hoy}
              ayer={c.ayer}
              castigosAmigo={a.castigosDe(c.perfil.id)}
              error={a.error}
              onCastigar={(diaFallado, desc) => a.ponerCastigo(c.perfil.id, diaFallado, desc)}
              onAnimar={(emoji) => a.animar(c.perfil.id, emoji)}
            />
          ))
        ))}

      {/* Series de ayer, desbloqueadas con comodín */}
      {d.ayerDesbloqueado && d.ayer.length > 0 && (
        <section className="mt-8">
          <button
            className="mb-3 flex w-full items-center justify-between text-sm font-semibold uppercase tracking-widest text-zinc-500"
            onClick={() => setVerAyer((v) => !v)}
          >
            <span>Ayer · día {dia - 1} {d.ayerCompleto ? '✅' : '🃏'}</span>
            <span>{verAyer ? '▲' : '▼'}</span>
          </button>
          {verAyer && (
            <div className="space-y-3">
              {d.ayer.map((s, i) => (
                <SerieRow
                  key={s.numero_serie}
                  serie={s}
                  numero={i + 1}
                  onToggle={() => void d.alternar(s)}
                  onEditar={() => setEditando(s)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <Feed />

      {editando && (
        <EditarReps
          serie={editando}
          onCerrar={() => setEditando(null)}
          onGuardar={(reps) => {
            empezarDescanso(editando)
            void d.ponerReps(editando, reps)
            setEditando(null)
          }}
        />
      )}

      {descansoDesde != null && (
        <Descanso key={descansoDesde} inicio={descansoDesde} onCerrar={() => setDescansoDesde(null)} />
      )}
    </Pantalla>
  )
}

function Etiqueta({ tipo }: { tipo: 'normal' | 'suave' | 'test' }) {
  const t = {
    normal: { txt: 'Día normal', cls: 'bg-lime/15 text-lime' },
    suave: { txt: 'Día suave 🧘', cls: 'bg-sky-400/15 text-sky-300' },
    test: { txt: 'Día de re-test 🎯', cls: 'bg-orange/15 text-orange' },
  }[tipo]
  return <span className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold ${t.cls}`}>{t.txt}</span>
}

/** Cooperativo en el que nadie más se llegó a unir */
function SinCompaneros() {
  return (
    <section className="card mt-8 text-center">
      <div className="text-3xl">👀</div>
      <p className="mt-2 font-semibold">Nadie más se unió</p>
      <p className="mt-1 text-sm text-zinc-400">
        El reto empezó sin tus compañeros, así que lo estás haciendo en solitario. ¡Sigue a tope! 💪
      </p>
    </section>
  )
}

/** "Ana", "Ana y Luis", "Ana, Luis y Marta" */
function listaNombres(n: string[]) {
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`
}
