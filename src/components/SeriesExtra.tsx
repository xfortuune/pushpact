import { useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { planConfig } from '../config/planConfig'
import { avisarProgreso } from '../lib/datos'
import { fechaDeDia } from '../lib/dates'
import type { Extra } from '../lib/types'

type Variante = (typeof planConfig.variantes)[number]

/** Reps de una variante según tu máximo actual */
export const repsVariante = (v: Variante, max: number) => Math.max(3, Math.round(max * v.porcentaje))

/** Tu máximo actual: el del último test hecho */
export function maxActual(tests: { dia: number; max_reps: number }[]): number {
  return [...tests].sort((a, b) => b.dia - a.dia)[0]?.max_reps ?? 0
}

/**
 * Series extra opcionales con variantes difíciles.
 * Se desbloquean al llegar a cierto máximo en un test. No cuentan para completar el día.
 */
export function SeriesExtra({ dia }: { dia: number }) {
  const { session, tests, reto } = useAuth()
  const fecha = fechaDeDia(reto?.fecha_inicio ?? '2000-01-01', dia)
  const uid = session!.user.id
  const [hechas, setHechas] = useState<Record<string, number>>({})
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)

  const max = maxActual(tests)
  const desbloqueadas = planConfig.variantes.filter((v) => max >= v.desbloqueo)
  const siguiente = planConfig.variantes.find((v) => max < v.desbloqueo)

  useEffect(() => {
    void sb()
      .from('extras')
      .select('*')
      .eq('user_id', uid)
      .eq('fecha', fecha)
      .then(({ data }) => setHechas(Object.fromEntries(((data as Extra[]) ?? []).map((e) => [e.variante, e.reps]))))
  }, [uid, fecha])

  async function alternar(v: Variante) {
    setError('')
    const ya = hechas[v.codigo]
    const reps = repsVariante(v, max)
    // Optimista
    setHechas((h) => {
      const n = { ...h }
      if (ya) delete n[v.codigo]
      else n[v.codigo] = reps
      return n
    })
    const { error } = ya
      ? await sb().from('extras').delete().eq('user_id', uid).eq('fecha', fecha).eq('variante', v.codigo)
      : await sb().from('extras').insert({ user_id: uid, fecha, variante: v.codigo, reps })
    if (error) {
      setHechas((h) => {
        const n = { ...h }
        if (ya) n[v.codigo] = ya
        else delete n[v.codigo]
        return n
      })
      setError('No se ha podido guardar. ¿Tienes conexión?')
    } else if (!ya) {
      avisarProgreso()
    }
  }

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-zinc-500">⭐ Extra opcional</h2>
      {desbloqueadas.length === 0 ? (
        <div className="card text-sm text-zinc-400">
          🔒 Llega a <b className="text-zinc-100">{siguiente?.desbloqueo}</b> flexiones en un test para desbloquear las{' '}
          <b className="text-zinc-100">{siguiente?.nombre}</b>.{' '}
          {max > 0 && <span className="text-zinc-500">Tu máximo: {max}.</span>}
        </div>
      ) : (
        <div className="space-y-2">
          {desbloqueadas.map((v) => {
            const hecha = hechas[v.codigo] != null
            return (
              <div
                key={v.codigo}
                className={`overflow-hidden rounded-2xl border-2 transition ${
                  hecha ? 'border-amber-400 bg-amber-400/15' : 'border-zinc-800 bg-panel'
                }`}
              >
                <div className="flex items-stretch">
                  <button
                    type="button"
                    onClick={() => void alternar(v)}
                    aria-pressed={hecha}
                    className="flex flex-1 items-center gap-3 px-4 py-3 text-left active:scale-[0.99]"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-lg border-2 text-xl font-bold ${
                        hecha ? 'border-amber-400 bg-amber-400 text-ink' : 'border-zinc-600'
                      }`}
                    >
                      {hecha ? '✓' : ''}
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-semibold text-zinc-300">{v.nombre}</span>
                      <span className="font-display text-2xl leading-tight">
                        {hechas[v.codigo] ?? repsVariante(v, max)}{' '}
                        <span className="font-sans text-sm font-normal normal-case text-zinc-500">reps</span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAbierta((a) => (a === v.codigo ? null : v.codigo))}
                    className="border-l border-zinc-800/80 px-4 text-lg text-zinc-400 active:bg-zinc-800"
                    aria-label={`Cómo se hacen las ${v.nombre}`}
                    aria-expanded={abierta === v.codigo}
                  >
                    ?
                  </button>
                </div>
                {abierta === v.codigo && <p className="px-4 pb-3 text-sm text-zinc-400">{v.como}</p>}
              </div>
            )
          })}
          {siguiente && (
            <p className="px-1 pt-1 text-xs text-zinc-500">
              🔒 Siguiente: {siguiente.nombre} con {siguiente.desbloqueo} en un test (tu máximo: {max}).
            </p>
          )}
          <p className="px-1 text-xs text-zinc-600">No cuentan para completar el día: son para ir a por más.</p>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </section>
  )
}
