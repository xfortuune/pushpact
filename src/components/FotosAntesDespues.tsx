import { useCallback, useEffect, useRef, useState } from 'react'
import { sb } from '../lib/supabase'
import type { Foto } from '../lib/types'

const BUCKET = 'fotos'
const LADO_MAX = 1600
const TIPOS = [
  { tipo: 'antes', titulo: 'Antes' },
  { tipo: 'despues', titulo: 'Después' },
] as const

interface Persona {
  id: string
  nombre: string
  color: string
}

/** Reduce la foto a ~1600 px en JPEG antes de subirla (el plan gratis tiene 1 GB) */
async function comprimir(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const escala = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * escala)
  canvas.height = Math.round(bmp.height * escala)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo procesar la foto'))), 'image/jpeg', 0.82),
  )
}

/**
 * Fotos de antes y después de los dos, una al lado de la otra.
 * Se guardan en un bucket privado de Supabase: solo las veis vosotros (enlaces temporales de 1 h).
 */
export function FotosAntesDespues({ personas, uid }: { personas: Persona[]; uid: string }) {
  const [fotos, setFotos] = useState<Foto[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [grande, setGrande] = useState<{ url: string; texto: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const tipoElegido = useRef<'antes' | 'despues'>('antes')

  const cargar = useCallback(async () => {
    const { data } = await sb().from('fotos').select('*')
    const lista = (data as Foto[]) ?? []
    setFotos(lista)
    if (lista.length === 0) return setUrls({})
    const { data: firmadas } = await sb()
      .storage.from(BUCKET)
      .createSignedUrls(
        lista.map((f) => f.path),
        3600,
      )
    const mapa: Record<string, string> = {}
    for (const f of firmadas ?? []) if (f.path && f.signedUrl) mapa[f.path] = f.signedUrl
    setUrls(mapa)
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  function elegir(tipo: 'antes' | 'despues') {
    tipoElegido.current = tipo
    input.current?.click()
  }

  async function subir(file: File) {
    const tipo = tipoElegido.current
    setError('')
    setSubiendo(tipo)
    try {
      const blob = await comprimir(file)
      const path = `${uid}/${tipo}-${Date.now()}.jpg`
      const up = await sb().storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const anterior = fotos.find((f) => f.user_id === uid && f.tipo === tipo)
      const fila = await sb()
        .from('fotos')
        .upsert({ user_id: uid, tipo, path, created_at: new Date().toISOString() }, { onConflict: 'user_id,tipo' })
      if (fila.error) throw fila.error
      if (anterior) await sb().storage.from(BUCKET).remove([anterior.path])
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido subir la foto')
    } finally {
      setSubiendo(null)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="space-y-5">
      {personas.map((p) => (
        <div key={p.id}>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span className="size-2 rounded-full" style={{ background: p.color }} />
            {p.id === uid ? `${p.nombre} (tú)` : p.nombre}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {TIPOS.map(({ tipo, titulo }) => {
              const foto = fotos.find((f) => f.user_id === p.id && f.tipo === tipo)
              const url = foto ? urls[foto.path] : undefined
              const mia = p.id === uid
              return (
                <div key={tipo}>
                  <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-800 bg-panel">
                    {url ? (
                      <button
                        className="size-full"
                        onClick={() => setGrande({ url, texto: `${p.nombre} · ${titulo}` })}
                        aria-label={`Ver foto de ${titulo.toLowerCase()} de ${p.nombre}`}
                      >
                        <img src={url} alt={`${p.nombre}, ${titulo.toLowerCase()}`} className="size-full object-cover" />
                      </button>
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-1 text-center text-zinc-600">
                        <span className="text-4xl">{subiendo === tipo && mia ? '⏳' : '📷'}</span>
                        <span className="px-2 text-xs">{mia ? 'Sin foto' : 'Aún no la ha subido'}</span>
                      </div>
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide">
                      {titulo}
                    </span>
                  </div>
                  {mia && (
                    <button
                      className="btn-ghost mt-1 w-full py-2 text-sm"
                      disabled={subiendo != null}
                      onClick={() => elegir(tipo)}
                    >
                      {subiendo === tipo ? 'Subiendo…' : foto ? 'Cambiar' : 'Subir foto'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      <p className="text-xs text-zinc-600">🔒 Solo las veis vosotros dos. La del después, ¡al acabar el reto!</p>
      {error && <p className="text-sm text-red-400">{error}</p>}

      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void subir(f)
        }}
      />

      {grande && (
        <button
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4"
          onClick={() => setGrande(null)}
          aria-label="Cerrar foto"
        >
          <img src={grande.url} alt={grande.texto} className="max-h-[85dvh] max-w-full rounded-2xl object-contain" />
          <span className="mt-3 text-sm text-zinc-400">{grande.texto} · toca para cerrar</span>
        </button>
      )}
    </div>
  )
}
