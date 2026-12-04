import { useState, type ReactNode } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { hoyISO } from '../lib/dates'
import { planDelDia } from '../lib/plan'
import { Logo } from '../components/Logo'
import { Stepper } from '../components/Stepper'

type Paso = 'nombre' | 'test' | 'peso' | 'listo'

export function Onboarding() {
  const { session, profile, tests, recargar } = useAuth()
  const [paso, setPaso] = useState<Paso>(profile ? 'test' : 'nombre')
  const [nombre, setNombre] = useState(profile?.nombre ?? '')
  const [max, setMax] = useState(tests.find((t) => t.dia === 0)?.max_reps ?? 15)
  const [peso, setPeso] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const uid = session!.user.id

  async function guardar() {
    setGuardando(true)
    setError('')
    try {
      const pesoNum = peso ? Number(peso.replace(',', '.')) : null
      const p = await sb()
        .from('profiles')
        .upsert({ id: uid, nombre: nombre.trim(), peso_inicial: pesoNum }, { onConflict: 'id' })
      if (p.error) throw p.error
      const t = await sb().from('tests').upsert({ user_id: uid, dia: 0, max_reps: max }, { onConflict: 'user_id,dia' })
      if (t.error) throw t.error
      if (pesoNum) {
        const w = await sb().from('weights').upsert({ user_id: uid, fecha: hoyISO(), peso: pesoNum })
        if (w.error) throw w.error
      }
      setPaso('listo')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setGuardando(false)
    }
  }

  const dia1 = planDelDia(1, max)

  return (
    <div className="flex min-h-dvh flex-col px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Logo small className="mb-8" />

      {paso === 'nombre' && (
        <Seccion titulo="¿Cómo te llamas?" sub="Así te verá tu compañero de reto.">
          <input
            autoFocus
            className="input"
            value={nombre}
            maxLength={40}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Tu nombre"
          />
          <button className="btn-primary mt-auto" disabled={!nombre.trim()} onClick={() => setPaso('test')}>
            Siguiente
          </button>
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
          <button className="btn-primary mt-auto" onClick={() => setPaso('peso')}>
            Siguiente
          </button>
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
          <div className="mt-auto flex flex-col gap-3">
            <button className="btn-primary" disabled={guardando} onClick={guardar}>
              {guardando ? 'Guardando…' : peso ? 'Guardar y ver mi plan' : 'Saltar y ver mi plan'}
            </button>
            {error && <p className="text-center text-sm text-red-400">{error}</p>}
          </div>
        </Seccion>
      )}

      {paso === 'listo' && (
        <Seccion titulo={`¡A por ello, ${nombre.trim()}! 🔥`} sub={`Con un máximo de ${max}, tu día 1 queda así:`}>
          <div className="card space-y-2">
            {dia1.series.map((r, i) => (
              <div key={i} className="flex items-center justify-between text-lg">
                <span className="text-zinc-400">Serie {i + 1}</span>
                <span className="font-display text-2xl text-lime">{r}</span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-zinc-800 pt-2">
              <span className="font-semibold">Total</span>
              <span className="font-display text-2xl">{dia1.total}</span>
            </div>
          </div>
          <p className="text-sm text-zinc-500">
            Cada 15 días harás un re-test y el plan se ajustará a tu nuevo máximo. Cada 7.º día es suave.
          </p>
          <button className="btn-primary mt-auto" onClick={() => void recargar()}>
            Empezar
          </button>
        </Seccion>
      )}
    </div>
  )
}

function Seccion({ titulo, sub, children }: { titulo: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div>
        <h1 className="font-display text-4xl leading-tight">{titulo}</h1>
        <p className="mt-2 text-zinc-400">{sub}</p>
      </div>
      {children}
    </div>
  )
}
