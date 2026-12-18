import { useEffect, useState, type ReactNode } from 'react'
import { sb } from '../lib/supabase'
import { useCheersRecibidos, useRevisarInsignias, useSubidaRango } from '../hooks/useAvisos'
import { EmblemaRango } from './Rangos'
import { lanzarConfeti } from '../lib/confeti'

/**
 * Avisos que aparecen encima de cualquier pantalla:
 * - "🔥 vamos" que te manda tu compañero
 * - insignias recién conseguidas
 */
export function Avisos() {
  const { pendientes, marcarVistos } = useCheersRecibidos()
  const { nueva, descartar } = useRevisarInsignias()
  const { subida, descartar: descartarSubida } = useSubidaRango()
  const [nombres, setNombres] = useState<Record<string, string>>({})

  // Nombre de quien manda el ánimo
  useEffect(() => {
    const faltan = [...new Set(pendientes.map((c) => c.from_user))].filter((id) => !nombres[id])
    if (faltan.length === 0) return
    void sb()
      .from('profiles')
      .select('id,nombre')
      .in('id', faltan)
      .then(({ data }) => {
        const extra = Object.fromEntries(((data as { id: string; nombre: string }[]) ?? []).map((p) => [p.id, p.nombre]))
        setNombres((n) => ({ ...n, ...extra }))
      })
  }, [pendientes, nombres])

  useEffect(() => {
    if (nueva || subida) lanzarConfeti()
  }, [nueva, subida])

  if (nueva) {
    return (
      <Capa onCerrar={descartar}>
        <div className="text-7xl">{nueva.emoji}</div>
        <div className="mt-2 text-sm font-semibold uppercase tracking-widest text-lime">¡Nueva insignia!</div>
        <div className="mt-1 font-display text-4xl">{nueva.nombre}</div>
        <p className="mt-1 text-zinc-400">{nueva.descripcion}</p>
        <button className="btn-primary mt-6 w-full" onClick={descartar}>
          ¡Vamos! 💪
        </button>
      </Capa>
    )
  }

  if (subida) {
    return (
      <Capa onCerrar={descartarSubida}>
        <div className="text-7xl">{subida.rango.tier.emoji}</div>
        <div className="mt-2 text-sm font-semibold uppercase tracking-widest text-lime">¡Subes de rango!</div>
        <div className="mt-1 font-display text-4xl">
          {subida.emoji} {subida.que}
        </div>
        <div className="mt-3">
          <EmblemaRango rango={subida.rango} />
        </div>
        <p className="mt-3 text-sm text-zinc-400">Tus compañeros ya lo ven en tu perfil del grupo.</p>
        <button className="btn-primary mt-6 w-full" onClick={descartarSubida}>
          ¡A por el siguiente! 💪
        </button>
      </Capa>
    )
  }

  if (pendientes.length > 0) {
    const quien = nombres[pendientes[0].from_user] ?? 'Tu compañero'
    const emojis = pendientes.map((c) => c.emoji).join('')
    return (
      <Capa onCerrar={() => void marcarVistos()}>
        <div className="animate-bounce text-7xl">{pendientes[0].emoji}</div>
        <div className="mt-3 font-display text-4xl">
          {quien} te manda {pendientes.length > 1 ? `${pendientes.length} ánimos` : 'un "vamos"'}
        </div>
        {pendientes.length > 1 && <div className="mt-1 text-2xl">{emojis}</div>}
        <p className="mt-2 text-zinc-400">¡A por las series de hoy!</p>
        <button className="btn-primary mt-6 w-full" onClick={() => void marcarVistos()}>
          ¡Voy! 🔥
        </button>
      </Capa>
    )
  }

  return null
}

function Capa({ children, onCerrar }: { children: ReactNode; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6" onClick={onCerrar}>
      <div
        className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-panel p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
