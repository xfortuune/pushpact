import { useState, type FormEvent, type ReactNode } from 'react'
import { sb } from '../lib/supabase'
import { Logo } from '../components/Logo'

/**
 * Entrar con email + contraseña.
 * Sin correos de por medio: funciona igual en el navegador y en la app instalada en iPhone.
 * "Confirm email" está desactivado en Supabase, así que crear la cuenta ya deja la sesión iniciada.
 */
export function Login() {
  const [modo, setModo] = useState<'entrar' | 'crear'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const crear = modo === 'crear'

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (crear && password !== password2) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setEnviando(true)
    const datos = { email: email.trim(), password }
    const { data, error } = crear
      ? await sb().auth.signUp(datos)
      : await sb().auth.signInWithPassword(datos)
    setEnviando(false)
    if (error) {
      setError(traducir(error.message))
    } else if (crear && !data.session) {
      // Solo pasa si alguien vuelve a activar "Confirm email" en Supabase
      setError('Cuenta creada. Revisa tu correo para confirmarla y luego entra.')
      setModo('entrar')
    }
    // Si va bien, onAuthStateChange cambia de pantalla solo
  }

  function cambiarModo(m: 'entrar' | 'crear') {
    setModo(m)
    setError('')
    setPassword2('')
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)]">
      <Logo className="mb-2" />
      <p className="mb-8 text-lg text-zinc-400">Tu reto de flexiones. Solo o con un amigo.</p>

      <div className="mb-5 grid grid-cols-2 rounded-2xl bg-panel p-1" role="tablist">
        {(['entrar', 'crear'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={modo === m}
            onClick={() => cambiarModo(m)}
            className={`rounded-xl py-2.5 font-semibold transition-colors ${
              modo === m ? 'bg-lime text-ink' : 'text-zinc-400'
            }`}
          >
            {m === 'entrar' ? 'Entrar' : 'Crear cuenta'}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} className="flex flex-col gap-4">
        <Campo label="Tu email" id="email">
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
        </Campo>
        <Campo label="Contraseña" id="password">
          <input
            id="password"
            type="password"
            autoComplete={crear ? 'new-password' : 'current-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={crear ? 'Mínimo 6 caracteres' : '••••••••'}
            className="input"
          />
        </Campo>
        {crear && (
          <Campo label="Repite la contraseña" id="password2">
            <input
              id="password2"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              className="input"
            />
          </Campo>
        )}
        <button className="btn-primary mt-2" disabled={enviando}>
          {enviando ? 'Un momento…' : crear ? 'Crear cuenta 💪' : 'Entrar 💪'}
        </button>
        {error && <p className="text-center text-sm text-red-400">{error}</p>}
      </form>

      {!crear && (
        <p className="mt-6 text-center text-sm text-zinc-500">
          ¿Primera vez? Pulsa <b className="text-zinc-300">Crear cuenta</b>.
        </p>
      )}
    </div>
  )
}

function Campo({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-semibold uppercase tracking-wide text-zinc-400" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  )
}

function traducir(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Email o contraseña incorrectos.'
  if (/already registered|already been registered/i.test(msg)) return 'Ese email ya tiene cuenta. Pulsa Entrar.'
  if (/signups? not allowed|signup.*disabled/i.test(msg)) return 'Este email no está invitado al reto.'
  if (/password.*(at least|characters)/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres.'
  if (/weak|pwned|leaked/i.test(msg)) return 'Esa contraseña es demasiado fácil. Prueba otra.'
  if (/email not confirmed/i.test(msg)) return 'Falta confirmar el email. Revisa tu correo.'
  if (/rate limit|security purposes/i.test(msg)) return 'Demasiados intentos. Espera un minuto y vuelve a probar.'
  if (/invalid.*email|email.*invalid/i.test(msg)) return 'Ese email no parece válido.'
  return msg
}
