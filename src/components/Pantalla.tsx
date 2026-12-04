import type { ReactNode } from 'react'

/** Contenedor de cada pestaña: centrado, con hueco para la barra inferior y el notch */
export function Pantalla({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-md px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-28">{children}</main>
}
