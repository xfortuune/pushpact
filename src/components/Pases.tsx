import { useEffect, useRef, useState } from 'react'
import { planConfig } from '../config/planConfig'
import type { Pase } from '../lib/types'

const cfg = planConfig.pases

/** Botones para usar hoy el chill pass o el pase nocturno */
export function BotonesPases({
  chillRestante,
  nocturnosRestantes,
  puedeChill,
  puedeNocturno,
  onChill,
  onNocturno,
}: {
  chillRestante: number
  nocturnosRestantes: number
  puedeChill: boolean
  puedeNocturno: boolean
  onChill: () => Promise<void>
  onNocturno: () => void
}) {
  const [confirmar, setConfirmar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  if (!puedeChill && !puedeNocturno) return null

  return (
    <section className="mt-5">
      {confirmar ? (
        <div className="card border-sky-400/40">
          <p className="font-semibold">😎 ¿Usar tu chill pass hoy?</p>
          <p className="mt-1 text-sm text-zinc-400">
            Hoy descansas: el día cuenta como hecho en todas tus partidas, sin castigo y sin romper la racha. Solo hay{' '}
            {cfg.chillPorSemana} por semana (de lunes a domingo).
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn-secondary" onClick={() => setConfirmar(false)}>
              Mejor no
            </button>
            <button
              className="btn-primary"
              disabled={enviando}
              onClick={async () => {
                setEnviando(true)
                await onChill()
                setEnviando(false)
                setConfirmar(false)
              }}
            >
              Sí, descanso
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            className="card flex flex-col items-start gap-0.5 text-left disabled:opacity-40"
            disabled={!puedeChill}
            onClick={() => setConfirmar(true)}
          >
            <span className="text-lg">😎 Chill pass</span>
            <span className="text-xs text-zinc-500">
              {chillRestante > 0 ? `${chillRestante} esta semana` : 'Ya usado esta semana'}
            </span>
          </button>
          <button
            className="card flex flex-col items-start gap-0.5 text-left disabled:opacity-40"
            disabled={!puedeNocturno}
            onClick={onNocturno}
          >
            <span className="text-lg">🌙 Curro de noche</span>
            <span className="text-xs text-zinc-500">
              {nocturnosRestantes > 0 ? `${nocturnosRestantes} de ${cfg.nocturnosPorSemana} esta semana` : 'Sin pases esta semana'}
            </span>
          </button>
        </div>
      )}
    </section>
  )
}

/** Tarjeta cuando hoy tienes un pase activo */
export function PaseActivo({ pase, deudaPorDia, onQuitar }: { pase: Pase; deudaPorDia: number; onQuitar: () => Promise<void> }) {
  const [quitando, setQuitando] = useState(false)
  const chill = pase.tipo === 'chill'
  const ampliado = pase.modo === 'ampliado'
  return (
    <section className={`card mt-6 text-center ${chill ? 'border-sky-400/40' : 'border-indigo-400/40'}`}>
      <div className="text-6xl">{chill ? '😎' : '🌙'}</div>
      <div className="mt-2 font-display text-3xl">
        {chill ? 'Hoy toca chill' : ampliado ? 'Turno de noche' : 'Turno de noche: repartido'}
      </div>
      <p className="mt-1 text-sm text-zinc-400">
        {chill
          ? 'El día cuenta como hecho en todas tus partidas. Recarga pilas y mañana a tope.'
          : ampliado
            ? `Hazlas al salir del curro: tienes hasta mañana a las ${cfg.horaLimite}:00 para completar el día.`
            : `El día cuenta como hecho. Sus flexiones se reparten en los ${cfg.diasReparto} próximos días: ≈ ${deudaPorDia} más cada día.`}
      </p>
      <button
        className="mt-4 text-sm font-semibold text-zinc-500 underline underline-offset-4"
        disabled={quitando}
        onClick={async () => {
          setQuitando(true)
          await onQuitar()
          setQuitando(false)
        }}
      >
        Me he equivocado, quitar el pase
      </button>
    </section>
  )
}

/** Hoja para pedir el pase nocturno: foto del cuadrante y cómo hacer las flexiones */
export function HojaNocturno({
  paraAyer,
  total,
  restantes,
  onEnviar,
  onCerrar,
}: {
  /** El pase es para anoche (antes de las 14:00) en vez de para hoy */
  paraAyer: boolean
  /** Flexiones de ese día (para calcular el reparto) */
  total: number
  restantes: number
  onEnviar: (modo: 'ampliado' | 'repartir', foto: File) => Promise<boolean>
  onCerrar: () => void
}) {
  const [foto, setFoto] = useState<File | null>(null)
  const [vista, setVista] = useState<string | null>(null)
  const [modo, setModo] = useState<'ampliado' | 'repartir' | null>(null)
  const [enviando, setEnviando] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!foto) return setVista(null)
    const url = URL.createObjectURL(foto)
    setVista(url)
    return () => URL.revokeObjectURL(url)
  }, [foto])

  const porDia = Math.ceil(total / cfg.diasReparto)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75" onClick={onCerrar}>
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-800 bg-panel p-5 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="font-display text-3xl">🌙 Curro de noche</div>
            <p className="text-sm text-zinc-400">
              {paraAyer ? 'Para anoche' : 'Para hoy'} · te quedan {restantes} de {cfg.nocturnosPorSemana} esta semana
            </p>
          </div>
          <button className="text-2xl text-zinc-500" onClick={onCerrar} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <h3 className="mt-5 text-sm font-semibold uppercase tracking-widest text-zinc-500">1 · Foto del cuadrante</h3>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
        />
        <button
          className="mt-2 flex w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-zinc-700 bg-zinc-900"
          style={{ minHeight: vista ? undefined : 110 }}
          onClick={() => input.current?.click()}
        >
          {vista ? (
            <img src={vista} alt="Cuadrante" className="max-h-64 w-full object-contain" />
          ) : (
            <span className="text-sm text-zinc-400">📸 Hacer foto o elegir de la galería</span>
          )}
        </button>
        <p className="mt-1 text-xs text-zinc-500">La verá la gente de tus partidas en la actividad.</p>

        <h3 className="mt-5 text-sm font-semibold uppercase tracking-widest text-zinc-500">2 · ¿Cómo lo haces?</h3>
        <div className="mt-2 space-y-2">
          <Opcion
            activa={modo === 'ampliado'}
            onClick={() => setModo('ampliado')}
            titulo={`🕑 Las hago al salir · hasta las ${cfg.horaLimite}:00 de ${paraAyer ? 'hoy' : 'mañana'}`}
            texto={`El día no se cierra a medianoche: lo completas al salir del turno o al despertar. Si no llegas a las ${cfg.horaLimite}:00, cuenta como fallado.`}
          />
          <Opcion
            activa={modo === 'repartir'}
            onClick={() => setModo('repartir')}
            titulo={`➗ Repartirlas en ${cfg.diasReparto} días`}
            texto={`El día cuenta como hecho y sus ${total} flexiones se suman como una serie extra en los ${cfg.diasReparto} días siguientes (≈ ${porDia} cada día).`}
          />
        </div>

        <button
          className="btn-primary mt-6 w-full"
          disabled={!foto || !modo || enviando}
          onClick={async () => {
            if (!foto || !modo) return
            setEnviando(true)
            const ok = await onEnviar(modo, foto)
            setEnviando(false)
            if (ok) onCerrar()
          }}
        >
          {enviando ? 'Subiendo…' : 'Usar pase nocturno'}
        </button>
      </div>
    </div>
  )
}

function Opcion({ activa, onClick, titulo, texto }: { activa: boolean; onClick: () => void; titulo: string; texto: string }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`w-full rounded-2xl border-2 p-3 text-left transition ${
        activa ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-zinc-900'
      }`}
    >
      <div className="font-semibold">{titulo}</div>
      <div className="mt-0.5 text-xs text-zinc-400">{texto}</div>
    </button>
  )
}
