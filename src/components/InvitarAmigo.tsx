import { useState } from 'react'

/** Tarjeta con el código del reto cooperativo para pasárselo al compañero */
export function InvitarAmigo({ codigo, className = '' }: { codigo: string; className?: string }) {
  const [copiado, setCopiado] = useState(false)
  const texto = `¡Únete a mi reto de flexiones en PushPact! 💪\nEntra en ${window.location.origin}, crea tu cuenta y usa el código: ${codigo}`

  async function compartir() {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'PushPact', text: texto })
        return
      }
    } catch {
      return // cancelado
    }
    await copiar()
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      /* sin portapapeles: el código se ve en pantalla */
    }
  }

  return (
    <section className={`card border-lime/40 text-center ${className}`}>
      <div className="text-3xl">🤝</div>
      <p className="mt-1 font-semibold">Invita a tu compañero</p>
      <p className="mt-1 text-sm text-zinc-400">
        Que cree su cuenta, elija <b className="text-zinc-200">Cooperativo → Tengo un código</b> y ponga:
      </p>
      <div className="my-3 select-all font-display text-5xl tracking-[0.25em] text-lime">{codigo}</div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-secondary px-3" onClick={() => void compartir()}>
          Compartir 📤
        </button>
        <button className="btn-ghost px-3" onClick={() => void copiar()}>
          {copiado ? '¡Copiado! ✅' : 'Copiar'}
        </button>
      </div>
      <p className="mt-2 text-xs text-zinc-500">Tiene que unirse antes de que empiece el reto.</p>
    </section>
  )
}
