# PushPact 💪✈️

Reto de flexiones de 30, 60, 90 o 120 días, solo o con un amigo. Al terminar, viaje en grupo.

PWA mobile-first (se instala en la pantalla de inicio del móvil) hecha con React + Vite + TypeScript + Tailwind, Supabase (auth con email y contraseña, Postgres y Realtime) y desplegada en Vercel.

## Qué hace

- **Configura tu camino:** al entrar eliges solo o cooperativo, la duración (30/60/90/120 días) y la dificultad (🌱 fácil, 🔥 moderada, 💀 difícil). En cooperativo uno crea el reto y le pasa al otro un código de 6 letras. Con tu test inicial se genera el calendario completo de flexiones. El camino solo se cambia antes de empezar; después, solo la dificultad.
- **Hoy:** las series del día con casillas grandes que se guardan al momento, descanso entre series, editar reps, serie castigo si fallaste ayer (no en fácil), comodines (5/3/1 según dificultad) para recuperar el día anterior, re-test cada 15 días, series extra con variantes y confeti al terminar. En cooperativo, el día de tu compañero en tiempo real, botón "🔥 ¡Vamos!" y feed de actividad.
- **Progreso:** cuadrículas del reto, rachas, flexiones totales, insignias, gráficas del máximo y del peso, hucha del viaje, fotos antes/después y cuenta atrás del viaje.
- **Perfil:** nombre, camino (duración, dificultad, fechas), viaje, hucha e instalar la app.

- **Partidas:** hasta 3 retos a la vez (ranuras arriba de cada pantalla). Cada día haces UN entreno —el de tu partida más exigente, o el re-test si toca— y cuenta en todas tus partidas en marcha. El máximo es uno para todas; comodines, castigos, insignias y hucha son de cada partida.

Cada persona solo ve los datos de la gente con la que comparte alguna partida (RLS en Supabase).

## Puesta en marcha

Paso a paso en [SETUP.md](SETUP.md): crear Supabase, pegar [`supabase/schema.sql`](supabase/schema.sql), variables de entorno, desplegar en Vercel e instalar en el móvil.

```bash
npm install
cp .env.example .env.local   # y rellénalo
npm run dev
```

## Ajustar el reto

- Duraciones, dificultades (series, %, días suaves, comodines, serie castigo), re-tests, variantes y minicastigos: [`src/config/planConfig.ts`](src/config/planConfig.ts)
- Insignias: [`src/config/insignias.ts`](src/config/insignias.ts)
- Icono: `public/icon.svg` + `npm run iconos`
