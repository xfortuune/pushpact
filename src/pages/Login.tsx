import { useState, type FormEvent } from 'react'
import { sb } from '../lib/supabase'
import { Logo } from '../components/Logo'

/**
 * Entrar con email: Supabase manda un correo con enlace mágico y código de 6 dígitos.
 * - El enlace sirve en el navegador.
 * - El código sirve dentro de la app instalada en iPhone (el enlace del correo
 *   siempre se abre en Safari, no en la app).
 */
export function Login() {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'enviado' | 'verificando'>('idle')
  const [error, setError] = useState('')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEstado('enviando')
    const { error } = await sb().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: true },
    })
    if (error) {
      setError(traducir(error.message))
      setEstado('idle')
    } else {
      setEstado('enviado')
    }
  }

  async function verificar(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEstado('verificando')
    const { error } = await sb().auth.verifyOtp({ email: email.trim(), token: codigo.trim(), type: 'email' })
    if (error) {
      setError(traducir(error.message))
      setEstado('enviado')
    }
    // Si va bien, onAuthStateChange cambia de pantalla solo
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)]">
      <Logo className="mb-2" />
      <p className="mb-10 text-lg text-zinc-400">120 días. 2 amigos. 1 viaje.</p>

      {estado === 'enviado' || estado === 'verificando' ? (
        <div className="card">
          <div className="text-center">
            <div className="mb-3 text-5xl">📬</div>
            <h2 className="mb-2 font-display text-2xl">Mira tu correo</h2>
            <p className="text-zinc-400">
              Hemos mandado un correo a <b className="text-zinc-100">{email}</b>. Pulsa el enlace o escribe aquí el
              código:
            </p>
          </div>
          <form onSubmit={verificar} className="mt-5 flex flex-col gap-3">
            <input
              className="input text-center font-display text-4xl tracking-[0.4em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              placeholder="······"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              aria-label="Código del correo"
            />
            <button className="btn-primary" disabled={codigo.length < 6 || estado === 'verificando'}>
              {estado === 'verificando' ? 'Comprobando…' : 'Entrar'}
            </button>
          </form>
          {error && <p className="mt-3 text-center text-sm text-red-400">{error}</p>}
          <button
            className="btn-ghost mt-3 w-full"
            onClick={() => {
              setEstado('idle')
              setCodigo('')
              setError('')
            }}
          >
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
            {estado === 'enviando' ? 'Enviando…' : 'Entrar con email ✨'}
          </button>
          {error && <p className="text-center text-sm text-red-400">{error}</p>}
        </form>
      )}
    </div>
  )
}

function traducir(msg: string): string {
  if (/signups not allowed/i.test(msg)) return 'Este email no está invitado al reto.'
  if (/rate limit|security purposes/i.test(msg)) return 'Demasiados intentos. Espera un minuto y vuelve a probar.'
  if (/expired|invalid/i.test(msg)) return 'Código incorrecto o caducado. Pide uno nuevo.'
  return msg
}
