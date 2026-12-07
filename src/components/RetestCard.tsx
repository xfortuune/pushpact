import { useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { maxParaDia } from '../lib/plan'
import { avisarProgreso } from '../lib/datos'
import { hoyISO } from '../lib/dates'
import { Stepper } from './Stepper'

/** Tarjeta del re-test (días 15, 30 … 120): guarda el nuevo máximo y el plan se recalcula */
export function RetestCard({ dia }: { dia: number }) {
  const { session, tests, recargar } = useAuth()
  const anterior = maxParaDia(dia, tests) ?? 0
  const hecho = tests.find((t) => t.dia === dia)
  const [max, setMax] = useState(anterior)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function guardar() {
    setGuardando(true)
    setError('')
    const { error } = await sb()
      .from('tests')
      .upsert({ user_id: session!.user.id, fecha: hoyISO(), max_reps: max }, { onConflict: 'user_id,fecha' })
    setGuardando(false)
    if (error) setError(error.message)
    else {
      await recargar()
      avisarProgreso() // revisa insignias (p. ej. "Más fuerte")
    }
  }

  if (hecho) {
    const diff = hecho.max_reps - anterior
    return (
      <div className="card mt-6 border-orange/50 text-center">
        <div className="text-sm font-semibold uppercase tracking-widest text-orange">Re-test hecho 🎯</div>
        <div className="mt-1 font-display text-6xl">{hecho.max_reps}</div>
        <div className={diff >= 0 ? 'text-lime' : 'text-zinc-400'}>
          {diff > 0 ? `+${diff} respecto a tu máximo anterior 📈` : diff === 0 ? 'Igual que antes' : `${diff} respecto al anterior`}
        </div>
        <p className="mt-2 text-sm text-zinc-500">Desde mañana, el plan de todas tus partidas se calcula con este máximo.</p>
      </div>
    )
  }

  return (
    <div className="card mt-6 border-orange/50">
      <div className="text-sm font-semibold uppercase tracking-widest text-orange">Re-test 🎯</div>
      <p className="mt-1 mb-5 text-zinc-300">
        Después del calentamiento, haz el máximo de flexiones seguidas. Tu máximo anterior: <b>{anterior}</b>.
      </p>
      <Stepper value={max} onChange={setMax} min={1} max={500} label="flexiones" />
      <button className="btn-primary mt-6 w-full" disabled={guardando} onClick={guardar}>
        {guardando ? 'Guardando…' : 'Guardar re-test'}
      </button>
      {error && <p className="mt-2 text-center text-sm text-red-400">{error}</p>}
    </div>
  )
}
