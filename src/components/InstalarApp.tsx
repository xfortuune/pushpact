import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// El evento puede llegar antes de que se monte el componente: lo guardamos aquí
let eventoGuardado: BeforeInstallPromptEvent | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  eventoGuardado = e as BeforeInstallPromptEvent
})

const CLAVE_OCULTO = 'pushpact:instalar-oculto'

export const estaInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const esIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/**
 * Tarjeta para instalar la app en la pantalla de inicio.
 * - Android / Chrome: botón que abre el diálogo nativo de instalación.
 * - iPhone: instrucciones (Safari no permite instalar con un botón).
 * `descartable`: muestra una × y no vuelve a salir si se cierra.
 */
export function InstalarApp({ descartable = false }: { descartable?: boolean }) {
  const [evento, setEvento] = useState<BeforeInstallPromptEvent | null>(eventoGuardado)
  const [instalada, setInstalada] = useState(estaInstalada())
  const [oculto, setOculto] = useState(() => descartable && localStorage.getItem(CLAVE_OCULTO) === '1')

  useEffect(() => {
    const alPreguntar = (e: Event) => {
      e.preventDefault()
      eventoGuardado = e as BeforeInstallPromptEvent
      setEvento(eventoGuardado)
    }
    const alInstalar = () => setInstalada(true)
    window.addEventListener('beforeinstallprompt', alPreguntar)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPreguntar)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [])

  if (instalada || oculto) return null
  const ios = esIOS()
  // Fuera de iOS y sin evento (p. ej. Firefox de escritorio) no hay nada útil que ofrecer
  if (!ios && !evento) return null

  async function instalar() {
    if (!evento) return
    await evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') setInstalada(true)
    eventoGuardado = null
    setEvento(null)
  }

  function ocultar() {
    localStorage.setItem(CLAVE_OCULTO, '1')
    setOculto(true)
  }

  return (
    <div className="card relative mt-5 border-lime/40">
      {descartable && (
        <button className="absolute right-2 top-2 px-2 text-xl text-zinc-500" onClick={ocultar} aria-label="Cerrar">
          ×
        </button>
      )}
      <div className="flex items-center gap-3">
        <img src="/pwa-64x64.png" alt="" className="size-12 rounded-xl" />
        <div>
          <div className="font-semibold">Instala PushPact</div>
          <div className="text-sm text-zinc-400">Ábrela desde tu pantalla de inicio, como una app.</div>
        </div>
      </div>
      {ios ? (
        <ol className="mt-3 space-y-1.5 text-sm text-zinc-300">
          <li>
            1. En <b>Safari</b>, pulsa <b>Compartir</b> <span aria-hidden>⬆️</span> (abajo en el centro)
          </li>
          <li>
            2. Elige <b>Añadir a pantalla de inicio</b> <span aria-hidden>➕</span>
          </li>
          <li>
            3. Pulsa <b>Añadir</b>
          </li>
        </ol>
      ) : (
        <button className="btn-primary mt-3 w-full" onClick={() => void instalar()}>
          Instalar app 📲
        </button>
      )}
    </div>
  )
}
