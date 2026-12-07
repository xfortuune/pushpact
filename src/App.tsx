import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { supabase } from './lib/supabase'
import { Login } from './pages/Login'
import { Onboarding } from './pages/Onboarding'
import { Hoy } from './pages/Hoy'
import { Progreso } from './pages/Progreso'
import { Perfil } from './pages/Perfil'
import { BottomNav } from './components/BottomNav'
import { Logo } from './components/Logo'
import { Avisos } from './components/Avisos'

export default function App() {
  if (!supabase) return <FaltaConfig />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Rutas />
      </BrowserRouter>
    </AuthProvider>
  )
}

function Rutas() {
  const { cargando, session, profile, testsBD, retos, creandoPartida } = useAuth()

  if (cargando) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Logo small className="animate-pulse" />
      </div>
    )
  }
  if (!session) return <Login />
  if (!profile || retos.length === 0 || testsBD.length === 0 || creandoPartida) return <Onboarding />

  return (
    <>
      <Routes>
        <Route path="/hoy" element={<Hoy />} />
        <Route path="/progreso" element={<Progreso />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="*" element={<Navigate to="/hoy" replace />} />
      </Routes>
      <BottomNav />
      <Avisos />
    </>
  )
}

function FaltaConfig() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <Logo small />
      <h1 className="font-display text-3xl">Falta conectar Supabase</h1>
      <p className="text-zinc-400">
        Copia <code className="text-lime">.env.example</code> a <code className="text-lime">.env.local</code> y rellena{' '}
        <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>. Luego reinicia <code>npm run dev</code>.
      </p>
    </div>
  )
}
