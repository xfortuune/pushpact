import { useAuth } from '../hooks/useAuth'
import { diaDelReto, formatoLargo } from '../lib/dates'
import { planConTests } from '../lib/plan'
import { planConfig } from '../config/planConfig'
import { Pantalla } from '../components/Pantalla'

// Fase (a): vista previa del día. En la fase (b) las series pasan a ser casillas que se guardan.
export function Hoy() {
  const { reto, tests, profile } = useAuth()
  if (!reto) return null

  const dia = diaDelReto(reto.fecha_inicio)

  if (dia < 1) {
    return (
      <Pantalla>
        <h1 className="font-display text-4xl">Calentando motores 🔥</h1>
        <p className="mt-2 text-zinc-400">
          El reto empieza el <b className="text-zinc-100">{formatoLargo(reto.fecha_inicio)}</b>. Faltan {1 - dia}{' '}
          {1 - dia === 1 ? 'día' : 'días'}.
        </p>
      </Pantalla>
    )
  }
  if (dia > planConfig.totalDias) {
    return (
      <Pantalla>
        <h1 className="font-display text-4xl">¡Reto terminado! 🏆</h1>
        <p className="mt-2 text-zinc-400">120 días hechos. Ahora, a hacer las maletas.</p>
      </Pantalla>
    )
  }

  const plan = planConTests(dia, tests)

  return (
    <Pantalla>
      <p className="text-sm font-semibold uppercase tracking-widest text-zinc-500">Hola, {profile?.nombre}</p>
      <h1 className="font-display text-6xl leading-none">
        Día <span className="text-lime">{dia}</span>
        <span className="text-3xl text-zinc-600">/{planConfig.totalDias}</span>
      </h1>
      {plan && (
        <>
          <Etiqueta tipo={plan.tipo} />
          <div className="mt-6 space-y-3">
            {plan.series.map((r, i) => (
              <div key={i} className="card flex items-center justify-between py-5">
                <span className="text-lg text-zinc-300">Serie {i + 1}</span>
                <span className="font-display text-3xl">{r}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-zinc-500">
            Total: <b className="text-zinc-200">{plan.total}</b> flexiones
          </p>
        </>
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
