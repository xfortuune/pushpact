import { useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { VisorFoto } from './VisorFoto'

interface Actividad {
  id: number
  user_id: string
  tipo: string
  reto_id: string | null
  texto: string
  /** Foto que acompaña (cuadrante del pase nocturno) */
  foto?: string | null
  created_at: string
}

const LIMITE = 20

/** Hace cuánto, en español corto */
function haceCuanto(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'ahora'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  const d = Math.floor(s / 86400)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

/** Feed de actividad de la gente de esta partida, en tiempo real */
export function Feed() {
  const { session, reto } = useAuth()
  const uid = session!.user.id
  const retoId = reto?.id ?? ''
  const [items, setItems] = useState<Actividad[]>([])
  const [, setTick] = useState(0)
  const [foto, setFoto] = useState<string | null>(null)

  async function verFoto(ruta: string) {
    const { data } = await sb().storage.from('cuadrantes').createSignedUrl(ruta, 3600)
    if (data?.signedUrl) setFoto(data.signedUrl)
  }

  useEffect(() => {
    // Solo la gente de esta partida, y lo de partida solo si es de esta
    let miembros: string[] = []
    const valeAqui = (a: Actividad) => miembros.includes(a.user_id) && (!a.reto_id || a.reto_id === retoId)
    const cargar = async () => {
      const { data: m } = await sb().from('partidas').select('user_id').eq('reto_id', retoId)
      miembros = ((m as { user_id: string }[]) ?? []).map((x) => x.user_id)
      const { data } = await sb()
        .from('actividad')
        .select('*')
        .in('user_id', miembros)
        .or(`reto_id.is.null,reto_id.eq.${retoId}`)
        .order('created_at', { ascending: false })
        .limit(LIMITE)
      setItems((data as Actividad[]) ?? [])
    }
    void cargar()

    const canal = sb()
      .channel(`feed-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'actividad' }, (p) => {
        const a = p.new as Actividad
        if (valeAqui(a)) setItems((l) => [a, ...l.filter((x) => x.id !== a.id)].slice(0, LIMITE))
      })
      .subscribe()

    // Refresca los "hace X min" y recarga al volver a la app
    const reloj = setInterval(() => setTick((t) => t + 1), 60_000)
    const alVolver = () => document.visibilityState === 'visible' && void cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', alVolver)
      void sb().removeChannel(canal)
    }
  }, [retoId])

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-zinc-500">Actividad</h2>
      {items.length === 0 ? (
        <p className="card text-center text-sm text-zinc-500">Aún no hay actividad. ¡Que empiece el reto! 💪</p>
      ) : (
        <ul className="card divide-y divide-zinc-800/70 p-0">
          {items.map((a) => (
            <li key={a.id} className="flex items-start gap-3 px-4 py-3">
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${a.user_id === uid ? 'bg-[#7fab18]' : 'bg-[#3d96dd]'}`}
                aria-hidden
              />
              <span className="flex-1 text-sm leading-snug text-zinc-200">
                {a.texto}
                {a.foto && (
                  <button
                    className="ml-1.5 text-xs font-semibold text-indigo-300 underline underline-offset-2"
                    onClick={() => void verFoto(a.foto!)}
                  >
                    Ver cuadrante
                  </button>
                )}
              </span>
              <span className="shrink-0 text-xs text-zinc-500">{haceCuanto(a.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
      {foto && <VisorFoto url={foto} onCerrar={() => setFoto(null)} />}
    </section>
  )
}
