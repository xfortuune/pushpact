import { Pantalla } from '../components/Pantalla'

// Se construye en la fase (d)
export function Progreso() {
  return (
    <Pantalla>
      <h1 className="font-display text-4xl">Progreso</h1>
      <div className="card mt-6 text-center text-zinc-400">
        <div className="mb-2 text-4xl">🚧</div>
        Aquí irán las cuadrículas de 120 días, rachas, gráficas y la cuenta atrás del viaje.
      </div>
    </Pantalla>
  )
}
