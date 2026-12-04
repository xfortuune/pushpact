import { NavLink } from 'react-router-dom'

const tabs = [
  { to: '/hoy', label: 'Hoy', icon: '💪' },
  { to: '/progreso', label: 'Progreso', icon: '📈' },
  { to: '/perfil', label: 'Perfil', icon: '👤' },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800 bg-ink/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-md grid-cols-3">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-3 text-xs font-semibold uppercase tracking-wide transition ${
                isActive ? 'text-lime' : 'text-zinc-500'
              }`
            }
          >
            <span className="text-2xl leading-none">{t.icon}</span>
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
