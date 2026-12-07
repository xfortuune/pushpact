import { useEffect, useRef, useState } from 'react'
import { planConfig } from '../config/planConfig'

const cfg = planConfig.descanso
const CLAVE = 'pushpact:descanso'

/** Segundos de descanso guardados en este móvil (o los del config) */
export function segundosDescanso(): number {
  try {
    const n = Number(localStorage.getItem(CLAVE))
    if (n >= cfg.minimo && n <= cfg.maximo) return n
  } catch {
    /* sin almacenamiento: valor por defecto */
  }
  return cfg.segundos
}

function guardarSegundos(n: number) {
  try {
    localStorage.setItem(CLAVE, String(n))
  } catch {
    /* da igual */
  }
}

// ---------- Sonido ----------
// iOS solo deja sonar audio si el contexto se crea/reanuda tras un toque del usuario:
// por eso se "desbloquea" al empezar el descanso (que siempre viene de un toque).
let audio: AudioContext | null = null
export function desbloquearAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    audio = null
  }
}

function pitar() {
  navigator.vibrate?.([250, 120, 250, 120, 500])
  if (!audio) return
  const t0 = audio.currentTime
  ;[0, 0.25, 0.5].forEach((d, i) => {
    const osc = audio!.createOscillator()
    const gan = audio!.createGain()
    osc.frequency.value = i === 2 ? 1320 : 880
    gan.gain.setValueAtTime(0.0001, t0 + d)
    gan.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02)
    gan.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.2)
    osc.connect(gan).connect(audio!.destination)
    osc.start(t0 + d)
    osc.stop(t0 + d + 0.22)
  })
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Cuenta atrás de descanso entre series, fija encima de la barra inferior.
 * Usa la hora de fin (no un contador) para que vaya bien aunque el móvil se bloquee un rato.
 */
export function Descanso({ inicio, onCerrar }: { inicio: number; onCerrar: () => void }) {
  const [total, setTotal] = useState(segundosDescanso)
  const [ahora, setAhora] = useState(Date.now())
  const pitado = useRef(false)
  const cerrar = useRef(onCerrar)
  cerrar.current = onCerrar

  const fin = inicio + total * 1000
  const quedan = Math.max(0, Math.ceil((fin - ahora) / 1000))
  const terminado = quedan === 0

  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!terminado) return
    if (!pitado.current) {
      pitado.current = true
      pitar()
    }
    const id = setTimeout(() => cerrar.current(), 4000)
    return () => clearTimeout(id)
  }, [terminado])

  function ajustar(delta: number) {
    const n = Math.min(cfg.maximo, Math.max(cfg.minimo, total + delta))
    setTotal(n)
    guardarSegundos(n)
  }

  const pct = Math.min(100, ((total - quedan) / total) * 100)

  return (
    <div
      role="timer"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 px-4"
    >
      <div
        className={`mx-auto max-w-md overflow-hidden rounded-2xl border shadow-2xl shadow-black/60 ${
          terminado ? 'border-lime bg-lime text-ink' : 'border-zinc-700 bg-zinc-900'
        }`}
      >
        <div className="flex items-center gap-3 px-4 py-3">
          {terminado ? (
            <div className="flex-1 font-display text-3xl">¡A por la siguiente! 💪</div>
          ) : (
            <>
              <button className="btn-round size-11 text-xl" onClick={() => ajustar(-cfg.paso)} aria-label="Menos descanso">
                −
              </button>
              <div className="flex-1 text-center">
                <div className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Descanso</div>
                <div className="font-display text-4xl leading-none tabular-nums">{mmss(quedan)}</div>
              </div>
              <button className="btn-round size-11 text-xl" onClick={() => ajustar(cfg.paso)} aria-label="Más descanso">
                +
              </button>
            </>
          )}
          <button
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${terminado ? 'bg-ink/10' : 'text-zinc-400 active:bg-zinc-800'}`}
            onClick={onCerrar}
          >
            {terminado ? 'Cerrar' : 'Saltar'}
          </button>
        </div>
        {!terminado && (
          <div className="h-1 bg-zinc-800">
            <div className="h-full bg-lime transition-[width] duration-300 ease-linear" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </div>
  )
}
