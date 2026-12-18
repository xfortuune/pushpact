import { useState } from 'react'
import { COLOR_ESTADO } from './DayGrid'
import { PlanCalendario } from './PlanCalendario'
import { planConfig } from '../config/planConfig'
import { maxInicialDeTests, maxParaDia } from '../lib/plan'
import type { EstadoDia } from '../lib/estadoDia'
import { RangosMini } from './Rangos'
import type { XpPersona } from '../hooks/useRangos'
import type { Profile, Test } from '../lib/types'

export interface PersonaRoadmap {
  perfil: Profile
  color: string
  esYo: boolean
  estados: EstadoDia[]
  diasCompletados: number
  rachaActual: number
  /** Día del reto en que empezó (1, o más si se unió a mitad) */
  entrada: number
}

/**
 * El camino de cada persona del reto: una franja con todos los días,
 * los re-tests como hitos, dónde está hoy y su calendario al tocarla.
 */
export function RoadmapGrupo({
  personas,
  tests,
  rangos,
  diaHoy,
  duracion,
  dificultad,
  fechaInicio,
}: {
  personas: PersonaRoadmap[]
  tests: Test[]
  /** XP de cada persona (por id) para enseñar sus rangos */
  rangos?: Record<string, XpPersona>
  diaHoy: number
  duracion: number
  dificultad: string
  fechaInicio: string
}) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const dia = Math.min(Math.max(diaHoy, 0), duracion)
  const cada = planConfig.cadaCuantosRetest
  const proximoTest = diaHoy < 1 ? cada : Math.ceil(Math.max(diaHoy, 1) / cada) * cada
  const hitos = Array.from({ length: Math.floor(duracion / cada) }, (_, i) => (i + 1) * cada)

  // Ordenados por días completados: el que va primero, arriba
  const orden = [...personas].sort((a, b) => b.diasCompletados - a.diasCompletados)

  return (
    <div className="space-y-3">
      {orden.map((p, i) => {
        const suyos = tests.filter((t) => t.user_id === p.perfil.id)
        const max = maxParaDia(Math.max(dia, 1) + 1, suyos) ?? suyos[0]?.max_reps ?? null
        const inicial = maxInicialDeTests(suyos, p.entrada) ?? undefined
        const suyosDias = duracion - p.entrada + 1
        const estilo = planConfig.estilos[p.perfil.estilo ?? 'series']
        const pct = Math.round((p.diasCompletados / suyosDias) * 100)
        const verCal = abierto === p.perfil.id

        return (
          <div key={p.perfil.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {orden.length > 1 && <span className="text-sm text-zinc-500">{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.º`}</span>}
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className="truncate font-semibold">{p.esYo ? `${p.perfil.nombre} (tú)` : p.perfil.nombre}</span>
                </div>
                <div className="mt-0.5 text-xs text-zinc-500">
                  {estilo.emoji} {estilo.nombre} · 🔥 racha {p.rachaActual} d
                  {p.entrada > 1 && ` · se unió el día ${p.entrada}`}
                </div>
                <RangosMini xp={rangos?.[p.perfil.id]} />
              </div>
              <div className="text-right">
                <div className="font-display text-3xl leading-none">{pct}%</div>
                <div className="text-xs text-zinc-500">
                  {p.diasCompletados}/{suyosDias} días
                </div>
              </div>
            </div>

            {/* La franja: un trocito por día */}
            <div className="relative mt-4">
              <div className="flex h-3 gap-px overflow-hidden rounded-full" aria-hidden>
                {p.estados.map((e, d) => (
                  <span key={d} className={`flex-1 ${COLOR_ESTADO[e]}`} />
                ))}
              </div>
              {/* Re-tests */}
              {hitos.map((h) => (
                <span
                  key={h}
                  className="absolute -top-1 h-5 w-0.5 rounded bg-zinc-400/70"
                  style={{ left: `calc(${(h / duracion) * 100}% - 1px)` }}
                  title={`Re-test día ${h}`}
                />
              ))}
              {/* Hoy */}
              {diaHoy >= 1 && diaHoy <= duracion && (
                <span
                  className="absolute -top-2.5 -translate-x-1/2 text-xs"
                  style={{ left: `${((diaHoy - 0.5) / duracion) * 100}%` }}
                  title={`Hoy, día ${diaHoy}`}
                >
                  ▼
                </span>
              )}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-zinc-600">
              <span>Día 1</span>
              <span>🏁 {duracion}</span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <Mini valor={max ?? '—'} texto="máximo" />
              <Mini valor={inicial != null && max != null ? `${max - inicial >= 0 ? '+' : ''}${max - inicial}` : '—'} texto="desde el inicio" />
              <Mini valor={proximoTest <= duracion ? `día ${proximoTest}` : '—'} texto="próximo re-test" />
            </div>

            {max != null && (
              <button
                className="mt-3 w-full text-sm font-semibold text-zinc-400"
                onClick={() => setAbierto(verCal ? null : p.perfil.id)}
              >
                {verCal ? 'Ocultar calendario ▲' : p.esYo ? 'Ver tu calendario ▼' : `Ver el calendario de ${p.perfil.nombre} ▼`}
              </button>
            )}
            {verCal && max != null && (
              <div className="mt-3">
                <PlanCalendario
                  max={inicial ?? max}
                  duracion={duracion}
                  dificultad={dificultad}
                  estilo={p.perfil.estilo}
                  fechaInicio={fechaInicio}
                  estados={p.estados}
                  entrada={p.entrada}
                  diaHoy={diaHoy}
                />
              </div>
            )}
          </div>
        )
      })}
      <p className="text-xs text-zinc-500">
        Las rayitas son los re-tests y ▼ es hoy. El calendario usa el máximo actual de cada uno y se ajusta tras cada
        re-test.
      </p>
    </div>
  )
}

function Mini({ valor, texto }: { valor: string | number; texto: string }) {
  return (
    <div className="rounded-xl bg-zinc-900 px-2 py-2">
      <div className="font-display text-xl leading-none">{valor}</div>
      <div className="mt-0.5 text-zinc-500">{texto}</div>
    </div>
  )
}
