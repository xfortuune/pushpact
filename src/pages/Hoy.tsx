import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useDia } from '../hooks/useDia'
import { diaDelReto, fechaDeDia, formatoLargo, hoyISO } from '../lib/dates'
import { entrenoDeFecha, partidasActivas } from '../lib/partidas'

import { lanzarConfeti } from '../lib/confeti'
import { avisarProgreso } from '../lib/datos'
import { Feed } from '../components/Feed'
import { InstalarApp } from '../components/InstalarApp'
import { configDificultad, planConfig } from '../config/planConfig'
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
import { BotonesPases, HojaNocturno, PaseActivo } from '../components/Pases'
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
        <EntrenaEnOtra />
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
    const retoId = reto.id
    const buscar = async () => {
      const { data: m } = await sb().from('partidas').select('user_id').eq('reto_id', retoId).neq('user_id', uid)
      const ids = ((m as { user_id: string }[]) ?? []).map((x) => x.user_id)
      const { data } = ids.length
        ? await sb().from('profiles').select('nombre').in('id', ids).order('created_at')
        : { data: [] }
      setCompaneros(((data as { nombre: string }[]) ?? []).map((p) => p.nombre))
    }
    void buscar()
    const alVolver = () => document.visibilityState === 'visible' && void buscar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [reto?.modo, reto?.id, uid])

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
      <EntrenaEnOtra />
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
  const [nocturno, setNocturno] = useState<'hoy' | 'ayer' | null>(null)

  // Turno de noche ampliado: las series de anoche se ven abiertas hasta las 14:00
  useEffect(() => {
    if (d.ayerAmpliado) setVerAyer(true)
  }, [d.ayerAmpliado])

  /** Al marcar una serie de hoy (y quedar más por hacer) empieza el descanso */
  function empezarDescanso(s: DailySet) {
    if (s.dia !== dia || s.completada) return
    if (!d.hoy.some((x) => x.numero_serie !== s.numero_serie && !x.completada)) return
    desbloquearAudio()
    setDescansoDesde(Date.now())
  }

  const esTest = d.entreno?.plan.tipo === 'test'
  const testHecho = tests.some((t) => t.dia === dia)
  const todoHecho = d.hoyCompleto && !d.descansaHoy && (!esTest || testHecho)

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
      <Etiqueta tipo={d.entreno?.plan.tipo ?? 'normal'} />
      <NotaPartidas dia={dia} />
      <InstalarApp descartable />

      {/* Barra de progreso del día */}
      <div className={`mt-5 ${d.descansaHoy && d.hoy.length === 0 ? 'hidden' : ''}`}>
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

      {d.paseHoy ? (
        <PaseActivo
          pase={d.paseHoy}
          deudaPorDia={Math.ceil((d.entreno?.plan.total ?? 0) / planConfig.pases.diasReparto)}
          onQuitar={d.quitarPaseHoy}
        />
      ) : (
        <BotonesPases
          chillRestante={d.chillRestanteHoy}
          nocturnosRestantes={d.nocturnosRestantesHoy}
          puedeChill={d.puedeChillHoy}
          puedeNocturno={d.puedeNocturnoHoy}
          onChill={() => d.usarChill(d.fechaHoy)}
          onNocturno={() => setNocturno('hoy')}
        />
      )}

      {/* Recuperar ayer: comodín, chill pass o curro de noche */}
      {(d.puedeUsarComodin || d.puedeChillAyer || d.puedeNocturnoAyer) && (
        <div className="card mt-5 border-orange/40">
          <p className="font-semibold">Ayer quedó sin completar 😬</p>
          <p className="mt-1 text-sm text-zinc-400">
            {hayCastigo ? 'Por eso hoy tienes una serie castigo. ' : ''}
            {d.puedeUsarComodin
              ? `Si lo hiciste y no lo marcaste, gasta un comodín (te quedan ${d.comodinesRestantes} de ${dif.comodines})${hayCastigo || coop ? ' y se quita el castigo' : ''}.`
              : ''}
            {d.puedeChillAyer ? ' O usa tu chill pass de esa semana: cuenta como descanso.' : ''}
            {d.puedeNocturnoAyer ? ' ¿Curraste de noche? Sube el cuadrante y aún llegas (hasta las 14:00).' : ''}
          </p>
          {d.puedeUsarComodin && (
            <button className="btn-secondary mt-3 w-full" onClick={() => void d.usarComodin().then(() => setVerAyer(true))}>
              🃏 Usar comodín para el día {dia - 1}
            </button>
          )}
          {d.puedeChillAyer && (
            <button className="btn-secondary mt-2 w-full" onClick={() => void d.usarChill(d.fechaAyer)}>
              😎 Chill pass para el día {dia - 1}
            </button>
          )}
          {d.puedeNocturnoAyer && (
            <button className="btn-secondary mt-2 w-full" onClick={() => setNocturno('ayer')}>
              🌙 Curré anoche: subir cuadrante
            </button>
          )}
        </div>
      )}

      {hayCastigo && !d.puedeUsarComodin && !d.puedeChillAyer && !d.puedeNocturnoAyer && (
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
              entrada={c.entrada}
              paseHoy={c.paseHoy}
              paseAyer={c.paseAyer}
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
            <span>
              {d.ayerAmpliado ? `🌙 Anoche · día ${dia - 1} · hasta las ${planConfig.pases.horaLimite}:00` : `Ayer · día ${dia - 1}`}{' '}
              {d.ayerCompleto ? '✅' : d.ayerAmpliado ? '' : '🃏'}
            </span>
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

      {nocturno && (
        <HojaNocturno
          paraAyer={nocturno === 'ayer'}
          total={(nocturno === 'ayer' ? d.entrenoAyer : d.entreno)?.plan.total ?? 0}
          restantes={d.nocturnosRestantesHoy}
          onEnviar={(modo, foto) =>
            d.usarNocturno(nocturno === 'ayer' ? d.fechaAyer : d.fechaHoy, modo, foto).then((ok) => {
              if (ok && nocturno === 'ayer' && modo === 'ampliado') setVerAyer(true)
              return ok
            })
          }
          onCerrar={() => setNocturno(null)}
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

/** Con varias partidas: en cuántas cuenta el entreno y de cuál sale el plan */
function NotaPartidas({ dia }: { dia: number }) {
  const { reto, retos, testsBD, profile } = useAuth()
  if (!reto || retos.length < 2) return null
  const e = entrenoDeFecha(fechaDeDia(reto.fecha_inicio, dia), retos, testsBD, profile?.estilo ?? 'series')
  if (!e) return null
  const otras = e.activas.filter((r) => r.id !== reto.id).map((r) => `Partida ${r.ranura}`)
  if (otras.length === 0) return null
  return (
    <p className="mt-3 rounded-2xl bg-zinc-900 px-4 py-2.5 text-sm text-zinc-400">
      🔗 Este entreno cuenta también en {listaNombres(otras)}.
      {e.reto.id !== reto.id && (
        <>
          {' '}
          El plan de hoy es el de la <b className="text-zinc-200">Partida {e.reto.ranura}</b>, que es la más exigente
          {e.plan.tipo === 'test' ? ' y hoy toca re-test' : ''}.
        </>
      )}
    </p>
  )
}

/** Si esta partida no está en marcha pero otra sí, para ir a entrenar allí */
function EntrenaEnOtra() {
  const { reto, retos, elegirPartida } = useAuth()
  const otra = partidasActivas(retos, hoyISO()).find((r) => r.id !== reto?.id)
  if (!otra) return null
  return (
    <button
      className="card mt-5 w-full border-lime/40 text-left active:scale-[0.99]"
      onClick={() => elegirPartida(otra.id)}
    >
      <p className="font-semibold">💪 Hoy entrenas en la Partida {otra.ranura}</p>
      <p className="mt-1 text-sm text-zinc-400">El entreno de hoy cuenta para todas tus partidas en marcha. Toca para ir.</p>
    </button>
  )
}
