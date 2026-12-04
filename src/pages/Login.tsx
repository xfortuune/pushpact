import { useState, type FormEvent } from 'react'
import { sb } from '../lib/supabase'
import { Logo } from '../components/Logo'

export function Login() {
  const [email, setEmail] = useState('')
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'enviado' | 'error'>('idle')
  const [error, setError] = useState('')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEstado('enviando')
    const { error } = await sb().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: true },
    })
    if (error) {
      setError(traducir(error.message))
      setEstado('error')
    } else {
      setEstado('enviado')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)]">
      <Logo className="mb-2" />
      <p className="mb-10 text-lg text-zinc-400">120 días. 2 amigos. 1 viaje.</p>

      {estado === 'enviado' ? (
        <div className="card text-center">
          <div className="mb-3 text-5xl">📬</div>
          <h2 className="mb-2 font-display text-2xl">Mira tu correo</h2>
          <p className="text-zinc-400">
            Te hemos mandado un enlace a <b className="text-zinc-100">{email}</b>. Ábrelo desde este mismo móvil para
            entrar.
          </p>
          <button className="btn-ghost mt-6 w-full" onClick={() => setEstado('idle')}>
            Usar otro email
          </button>
        </div>
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <label className="text-sm font-semibold uppercase tracking-wide text-zinc-400" htmlFor="email">
            Tu email
          </label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@email.com"
            className="input"
          />
          <button className="btn-primary" disabled={estado === 'enviando'}>
            {estado === 'enviando' ? 'Enviando…' : 'Entrar con enlace mágico ✨'}
          </button>
          {estado === 'error' && <p className="text-center text-sm text-red-400">{error}</p>}
        </form>
      )}
    </div>
  )
}

function traducir(msg: string): string {
  if (/signups not allowed/i.test(msg)) return 'Este email no está invitado al reto.'
  if (/rate limit/i.test(msg)) return 'Demasiados intentos. Espera un minuto y vuelve a probar.'
  return msg
}
