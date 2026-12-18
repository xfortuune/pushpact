import { useState } from 'react'
import type { Castigo, DailySet, Pase, Profile } from '../lib/types'
import { sb } from '../lib/supabase'
import { ampliadoVigente, paseCubreDia, textoPase } from '../lib/pases'
import { VisorFoto } from './VisorFoto'
import { diaCompleto } from '../lib/estadoDia'
import { planConfig } from '../config/planConfig'

interface Props {
  dia: number
  amigo: Profile
  /** Día en que empezó (si se unió a mitad, antes no puede fallar) */
  entrada?: number
  paseHoy?: Pase | null
  paseAyer?: Pase | null
  hoy: DailySet[]
  ayer: DailySet[]
  castigosAmigo: Castigo[]
  error: string
  onCastigar: (diaFallado: number, descripcion: string) => Promise<void>
  onAnimar: (emoji: string) => Promise<boolean>
}

/** El día del amigo en tiempo real + elegir su minicastigo si ayer falló */
export function AmigoCard({ dia, amigo, entrada = 1, paseHoy, paseAyer, hoy, ayer, castigosAmigo, error, onCastigar, onAnimar }: Props) {
  const hechas = hoy.reduce((a, s) => a + s.reps_hechas, 0)
  const objetivo = hoy.reduce((a, s) => a + s.reps_objetivo, 0)
  const pct = objetivo ? Math.min(100, Math.round((hechas / objetivo) * 100)) : 0
  const completo = diaCompleto(hoy)
  const marcadas = hoy.filter((s) => s.completada).length

  const ayerFallado =
    dia - 1 >= Math.max(1, entrada) && !diaCompleto(ayer) && !paseCubreDia(paseAyer) && !ampliadoVigente(paseAyer)
  const castigoAyer = castigosAmigo.find((c) => c.dia === dia - 1)

  return (
    <section className={`card mt-6 ${completo ? 'border-lime/60' : ''}`}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Tu compañero</div>
          <div className="font-display text-3xl">{amigo.nombre}</div>
        </div>
        <span className="relative flex size-3" title="En directo">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-60" />
          <span className="relative inline-flex size-3 rounded-full bg-lime" />
        </span>
      </div>

      {(paseHoy || ampliadoVigente(paseAyer)) && (
        <PaseDeAmigo pase={paseHoy ?? paseAyer!} anoche={!paseHoy} />
      )}

      {paseCubreDia(paseHoy) && hoy.length === 0 ? null : hoy.length === 0 ? (
        <p className="mt-3 text-zinc-400">Todavía no ha abierto el día {dia} 😴</p>
      ) : (
        <>
          {/* Una bolita por serie */}
          <div className="mt-4 flex flex-wrap gap-2">
            {hoy.map((s) => {
              const parcial = s.completada && s.reps_hechas < s.reps_objetivo
              const cls = !s.completada
                ? s.es_castigo
                  ? 'border-red-500/60 text-red-400'
                  : 'border-zinc-700 text-zinc-500'
                : s.es_castigo
                  ? 'border-red-500 bg-red-500 text-ink'
                  : parcial
                    ? 'border-orange bg-orange text-ink'
                    : 'border-lime bg-lime text-ink'
              return (
                <span
                  key={s.numero_serie}
                  className={`flex h-11 min-w-11 items-center justify-center rounded-xl border-2 px-2 font-display text-xl transition ${cls}`}
                  title={s.es_castigo ? 'Serie castigo' : `Serie ${s.numero_serie}`}
                >
                  {s.completada ? s.reps_hechas : s.reps_objetivo}
                </span>
              )
            })}
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full rounded-full bg-lime transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            {completo ? (
              <span className="font-semibold text-lime">✅ Día completado</span>
            ) : (
              <>
                {marcadas}/{hoy.length} series · {hechas}/{objetivo} flexiones
              </>
            )}
          </p>
        </>
      )}

      <BotonAnimar nombre={amigo.nombre} onAnimar={onAnimar} />

      {ayerFallado && !castigoAyer &&<ElegirCastigo nombre={amigo.nombre} dia={dia - 1} onElegir={onCastigar} />}
      {castigoAyer && (
        <p className="mt-4 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">
          😈 Castigo por el día {castigoAyer.dia}: <b>{castigoAyer.descripcion}</b>{' '}
          {castigoAyer.cumplido
            ? '· ✅ cumplido'
            : diaCompleto(ayer)
              ? '· anulado (recuperó el día con comodín)'
              : '· pendiente'}
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </section>
  )
}

/** "🔥 vamos" con pausa de 30 s para no saturar al otro */
function BotonAnimar({ nombre, onAnimar }: { nombre: string; onAnimar: (emoji: string) => Promise<boolean> }) {
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function animar(emoji: string) {
    setEnviando(true)
    const ok = await onAnimar(emoji)
    setEnviando(false)
    if (ok) {
      setEnviado(true)
      navigator.vibrate?.(40)
      setTimeout(() => setEnviado(false), 30_000)
    }
  }

  if (enviado) {
    return (
      <div className="mt-4 rounded-2xl bg-lime/10 px-4 py-3 text-center font-semibold text-lime">
        ¡Ánimo enviado a {nombre}! 🚀
      </div>
    )
  }

  return (
    <div className="mt-4 flex gap-2">
      <button
        disabled={enviando}
        onClick={() => void animar('🔥')}
        className="flex-1 whitespace-nowrap rounded-2xl bg-orange px-4 py-3.5 text-lg font-bold text-ink active:scale-[0.98] disabled:opacity-50"
        aria-label={`Mandar un "vamos" a ${nombre}`}
      >
        🔥 ¡Vamos!
      </button>
      {['💪', '👏'].map((e) => (
        <button
          key={e}
          disabled={enviando}
          onClick={() => void animar(e)}
          className="rounded-2xl bg-zinc-800 px-4 text-2xl active:scale-95 disabled:opacity-50"
          aria-label={`Mandar ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  )
}

function ElegirCastigo({
  nombre,
  dia,
  onElegir,
}: {
  nombre: string
  dia: number
  onElegir: (dia: number, descripcion: string) => Promise<void>
}) {
  const [abierto, setAbierto] = useState(false)
  const [otro, setOtro] = useState('')
  const [enviando, setEnviando] = useState(false)

  const elegir = async (d: string) => {
    setEnviando(true)
    await onElegir(dia, d)
    setEnviando(false)
    setAbierto(false)
  }

  if (!abierto) {
    return (
      <button className="mt-4 w-full rounded-2xl bg-red-500/15 px-4 py-3 font-semibold text-red-300 active:scale-[0.98]" onClick={() => setAbierto(true)}>
        😈 {nombre} falló el día {dia}: elige su castigo
      </button>
    )
  }

  return (
    <div className="mt-4 rounded-2xl border border-red-500/40 p-3">
      <p className="mb-3 text-sm text-zinc-400">
        Elige el minicastigo de {nombre}. Si recupera el día con un comodín, se anula.
      </p>
      <div className="grid gap-2">
        {planConfig.minicastigos.map((m) => (
          <button
            key={m}
            disabled={enviando}
            onClick={() => void elegir(m)}
            className="rounded-xl bg-zinc-800/70 px-4 py-3 text-left font-semibold active:bg-red-500/30 disabled:opacity-50"
          >
            {m}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          className="input py-3 text-base"
          placeholder="Otro castigo…"
          maxLength={120}
          value={otro}
          onChange={(e) => setOtro(e.target.value)}
        />
        <button
          className="rounded-2xl bg-red-500 px-4 font-bold text-ink disabled:opacity-40"
          disabled={!otro.trim() || enviando}
          onClick={() => void elegir(otro)}
        >
          OK
        </button>
      </div>
      <button className="btn-ghost mt-1 w-full" onClick={() => setAbierto(false)}>
        Cancelar
      </button>
    </div>
  )
}

/** El pase de hoy (o el turno de anoche aún abierto) de un compañero, con su cuadrante */
function PaseDeAmigo({ pase, anoche }: { pase: Pase; anoche: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  async function verCuadrante() {
    if (!pase.foto) return
    const { data } = await sb().storage.from('cuadrantes').createSignedUrl(pase.foto, 3600)
    if (data?.signedUrl) setUrl(data.signedUrl)
  }
  return (
    <div className="mt-3 rounded-xl bg-zinc-900 px-3 py-2 text-sm">
      <span className="font-semibold">{anoche ? '🌙 Curró anoche · tiene hasta las 14:00' : textoPase(pase)}</span>
      {pase.tipo === 'chill' && <span className="text-zinc-400"> · hoy descansa</span>}
      {pase.foto && (
        <button className="ml-2 text-xs font-semibold text-indigo-300 underline underline-offset-2" onClick={() => void verCuadrante()}>
          Ver cuadrante
        </button>
      )}
      {url && <VisorFoto url={url} onCerrar={() => setUrl(null)} />}
    </div>
  )
}
