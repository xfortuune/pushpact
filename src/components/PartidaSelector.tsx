import { useAuth } from '../hooks/useAuth'
import { configDificultad } from '../config/planConfig'
import { diaDelReto } from '../lib/dates'

/**
 * Las 3 ranuras de partida, arriba de cada pantalla.
 * Toca una para verla; una ranura vacía crea o te une a una partida nueva.
 */
export function PartidaSelector() {
  const { retos, reto, elegirPartida, setCreandoPartida } = useAuth()

  return (
    <nav className="-mx-1 mb-5 grid grid-cols-3 gap-2" aria-label="Partidas">
      {[1, 2, 3].map((n) => {
        const r = retos.find((x) => x.ranura === n)
        if (!r) {
          return (
            <button
              key={n}
              type="button"
              onClick={() => setCreandoPartida(true)}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-800 px-2 py-2 text-zinc-500 active:scale-[0.98]"
            >
              <span className="text-lg leading-none">＋</span>
              <span className="mt-0.5 text-xs font-semibold">Nueva partida</span>
            </button>
          )
        }
        const activa = r.id === reto?.id
        const dif = configDificultad(r.dificultad)
        const dia = diaDelReto(r.fecha_inicio)
        const estado = dia < 1 ? 'Empieza pronto' : dia > r.duracion ? 'Terminada 🏁' : `Día ${dia}/${r.duracion}`
        return (
          <button
            key={n}
            type="button"
            onClick={() => elegirPartida(r.id)}
            aria-pressed={activa}
            className={`flex flex-col items-start rounded-2xl border-2 px-2.5 py-2 text-left transition active:scale-[0.98] ${
              activa ? 'border-lime bg-lime/10' : 'border-zinc-800 bg-panel'
            }`}
          >
            <span className="flex w-full items-center justify-between text-xs font-semibold text-zinc-400">
              <span>Partida {n}</span>
              <span>
                {r.modo === 'coop' ? `🤝${r.jugadores}` : '🧍'} {dif.emoji}
              </span>
            </span>
            <span className={`mt-0.5 text-sm font-bold ${activa ? 'text-lime' : 'text-zinc-200'}`}>{estado}</span>
          </button>
        )
      })}
    </nav>
  )
}
