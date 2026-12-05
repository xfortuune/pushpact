# PushPact 💪✈️

Reto de flexiones de 120 días entre dos amigos. Al terminar, viaje en grupo.

PWA mobile-first (se instala en la pantalla de inicio del móvil) hecha con React + Vite + TypeScript + Tailwind, Supabase (auth con email y contraseña, Postgres y Realtime) y desplegada en Vercel.

## Qué hace

- **Hoy:** las series del día con casillas grandes que se guardan al momento, editar reps, serie castigo si fallaste ayer, comodines (3) para recuperar el día anterior, re-test cada 15 días y confeti al terminar. Debajo, el día de tu compañero en tiempo real, botón "🔥 ¡Vamos!" y feed de actividad.
- **Progreso:** cuadrículas de 120 días de los dos, rachas, flexiones totales, insignias, gráficas del máximo y del peso y cuenta atrás del viaje.
- **Perfil:** nombre, fechas del reto y del viaje, destino e instalar la app.

## Puesta en marcha

Paso a paso en [SETUP.md](SETUP.md): crear Supabase, pegar [`supabase/schema.sql`](supabase/schema.sql), variables de entorno, desplegar en Vercel e instalar en el móvil.

```bash
npm install
cp .env.example .env.local   # y rellénalo
npm run dev
```

## Ajustar el reto

- Números del plan (series, %, días suaves, re-tests, castigo, comodines, minicastigos): [`src/config/planConfig.ts`](src/config/planConfig.ts)
- Insignias: [`src/config/insignias.ts`](src/config/insignias.ts)
- Icono: `public/icon.svg` + `npm run iconos`
