import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from '../lib/supabase'
import type { Profile, Reto, Test } from '../lib/types'

interface AuthState {
  cargando: boolean
  session: Session | null
  profile: Profile | null
  /** Tests del usuario actual (día 0 = inicial) */
  tests: Test[]
  reto: Reto | null
  recargar: () => Promise<void>
  salir: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [tests, setTests] = useState<Test[]>([])
  const [reto, setReto] = useState<Reto | null>(null)
  const [cargando, setCargando] = useState(true)

  const cargarDatos = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setTests([])
      setReto(null)
      return
    }
    const uid = s.user.id
    const [p, t] = await Promise.all([
      sb().from('profiles').select('*').eq('id', uid).maybeSingle(),
      sb().from('tests').select('*').eq('user_id', uid).order('dia'),
    ])
    const perfil = (p.data as Profile) ?? null
    // Mi reto (solo o cooperativo); sin reto todavía → hay que elegir el camino
    const r = perfil?.reto_id
      ? await sb().from('retos').select('*').eq('id', perfil.reto_id).maybeSingle()
      : { data: null }
    setProfile(perfil)
    setTests((t.data as Test[]) ?? [])
    setReto((r.data as Reto) ?? null)
  }, [])

  useEffect(() => {
    let activo = true
    sb()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!activo) return
        setSession(data.session)
        await cargarDatos(data.session)
        if (activo) setCargando(false)
      })
    const { data: sub } = sb().auth.onAuthStateChange((_evt, s) => {
      setSession(s)
      // No hacer await dentro del callback (recomendación de Supabase)
      setTimeout(() => void cargarDatos(s), 0)
    })
    return () => {
      activo = false
      sub.subscription.unsubscribe()
    }
  }, [cargarDatos])

  const recargar = useCallback(() => cargarDatos(session), [cargarDatos, session])
  const salir = useCallback(async () => {
    await sb().auth.signOut()
  }, [])

  return (
    <Ctx.Provider value={{ cargando, session, profile, tests, reto, recargar, salir }}>{children}</Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fuera de AuthProvider')
  return v
}
