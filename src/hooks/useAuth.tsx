import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from '../lib/supabase'
import { testsConDia, type TestBD } from '../lib/partidas'
import type { Partida, Profile, Reto, Test } from '../lib/types'

const CLAVE_PARTIDA = 'pushpact:partida'

interface AuthState {
  cargando: boolean
  session: Session | null
  profile: Profile | null
  /** Mis partidas (hasta 3), ordenadas por ranura */
  retos: Reto[]
  /** La partida que estoy viendo */
  reto: Reto | null
  elegirPartida: (retoId: string) => void
  /** Pantalla de crear/unirse a una partida nueva (con partidas ya creadas) */
  creandoPartida: boolean
  setCreandoPartida: (v: boolean) => void
  /** Mis tests con fecha (el máximo es uno para todas las partidas) */
  testsBD: TestBD[]
  /** Mis tests con el día de la partida que estoy viendo */
  tests: Test[]
  recargar: () => Promise<void>
  salir: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [testsBD, setTestsBD] = useState<TestBD[]>([])
  const [retos, setRetos] = useState<Reto[]>([])
  const [activa, setActiva] = useState<string | null>(() => localStorage.getItem(CLAVE_PARTIDA))
  const [creandoPartida, setCreandoPartida] = useState(false)
  const [cargando, setCargando] = useState(true)

  const cargarDatos = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setTestsBD([])
      setRetos([])
      return
    }
    const uid = s.user.id
    const [p, t, pa] = await Promise.all([
      sb().from('profiles').select('*').eq('id', uid).maybeSingle(),
      sb().from('tests').select('*').eq('user_id', uid).order('fecha'),
      sb().from('partidas').select('*').eq('user_id', uid).order('ranura'),
    ])
    const partidas = (pa.data as Partida[]) ?? []
    const r = partidas.length
      ? await sb()
          .from('retos')
          .select('*')
          .in(
            'id',
            partidas.map((x) => x.reto_id),
          )
      : { data: [] }
    const porId = new Map(((r.data as Omit<Reto, 'ranura' | 'desde'>[]) ?? []).map((x) => [x.id, x]))
    setProfile((p.data as Profile) ?? null)
    setTestsBD((t.data as TestBD[]) ?? [])
    setRetos(
      partidas.flatMap((x) => {
        const reto = porId.get(x.reto_id)
        return reto ? [{ ...reto, ranura: x.ranura, desde: x.desde ?? reto.fecha_inicio }] : []
      }),
    )
  }, [])

  useEffect(() => {
    let vivo = true
    sb()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!vivo) return
        setSession(data.session)
        await cargarDatos(data.session)
        if (vivo) setCargando(false)
      })
    const { data: sub } = sb().auth.onAuthStateChange((_evt, s) => {
      setSession(s)
      // No hacer await dentro del callback (recomendación de Supabase)
      setTimeout(() => void cargarDatos(s), 0)
    })
    return () => {
      vivo = false
      sub.subscription.unsubscribe()
    }
  }, [cargarDatos])

  const elegirPartida = useCallback((retoId: string) => {
    localStorage.setItem(CLAVE_PARTIDA, retoId)
    setActiva(retoId)
  }, [])

  // La partida elegida (o la primera si la elegida ya no existe)
  const reto = retos.find((r) => r.id === activa) ?? retos[0] ?? null
  const tests = useMemo(() => (reto ? testsConDia(testsBD, reto.fecha_inicio) : []), [testsBD, reto])

  const recargar = useCallback(() => cargarDatos(session), [cargarDatos, session])
  const salir = useCallback(async () => {
    await sb().auth.signOut()
  }, [])

  return (
    <Ctx.Provider
      value={{
        cargando,
        session,
        profile,
        retos,
        reto,
        elegirPartida,
        creandoPartida,
        setCreandoPartida,
        testsBD,
        tests,
        recargar,
        salir,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fuera de AuthProvider')
  return v
}
