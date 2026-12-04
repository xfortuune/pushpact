# Puesta en marcha de PushPact

## 1. Crear el proyecto de Supabase

1. Entra en https://supabase.com → **Start your project** → inicia sesión con GitHub.
2. **New project**:
   - Name: `pushpact`
   - Database password: genera una y guárdala (no la necesita la app).
   - Region: **West EU (Ireland)** o **Central EU (Frankfurt)**, la más cercana a España.
   - Plan: Free.
3. Espera 1–2 minutos a que se cree.

## 2. Crear las tablas

1. Menú izquierdo → **SQL Editor** → **New query**.
2. Pega el contenido entero de [`supabase/schema.sql`](supabase/schema.sql) y pulsa **Run**.
3. Debe salir *Success. No rows returned*. Puedes comprobarlo en **Table Editor**: verás `reto`, `profiles`, `tests`, `daily_sets`…

## 3. Configurar el login con enlace mágico

1. **Authentication → Sign In / Providers → Email**: deja *Email* activado (viene así por defecto).
2. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:5173` mientras pruebas. Cuando despliegues, cámbiala a `https://pushpact.vercel.app` (o la URL que te dé Vercel).
   - **Redirect URLs**: añade las dos: `http://localhost:5173/**` y `https://*.vercel.app/**`.
3. **Que el correo traiga también un código de 6 dígitos** (necesario para entrar desde la app instalada en iPhone): **Authentication → Emails → Magic Link** y cambia el contenido por:
   ```html
   <h2>Entra en PushPact 💪</h2>
   <p>Tu código: <strong style="font-size:28px;letter-spacing:6px">{{ .Token }}</strong></p>
   <p>O pulsa aquí desde el navegador: <a href="{{ .ConfirmationURL }}">Entrar</a></p>
   ```
   Haz lo mismo en **Confirm signup** (es el correo que llega la primera vez que entra cada uno). Si en tu proyecto el código sale de 8 dígitos, ponlo a 6 en **Authentication → Sign In / Providers → Email → Email OTP Length**.
4. (Recomendado, cuando ya hayáis entrado los dos) **Authentication → Sign In / Providers → "Allow new users to sign up"**: desactívalo. Así nadie más puede entrar aunque el repo sea público. Si lo desactivas antes, invita a cada uno desde **Authentication → Users → Invite user**.

> El correo gratuito de Supabase permite unos pocos emails por hora. Para dos personas sobra; si alguna vez llega tarde, espera un poco.

## 4. Variables de entorno en local

1. **Project Settings → API** (o el botón **Connect** arriba): copia **Project URL** y la **anon public key**.
2. En la carpeta del proyecto, copia `.env.example` a `.env.local` y rellénalo:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
3. `npm install` y `npm run dev` → abre http://localhost:5173.

La *anon key* es pública por diseño (va dentro de la app); lo que protege los datos son las políticas RLS del SQL. **Nunca** pongas la `service_role` key en la app.

## 5. Desplegar en Vercel

1. https://vercel.com → inicia sesión con GitHub → **Add New… → Project**.
2. Importa el repo `xfortuune/pushpact`. Vercel detecta **Vite** solo (build `npm run build`, output `dist`).
3. Antes de pulsar Deploy, abre **Environment Variables** y añade:
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | tu Project URL |
   | `VITE_SUPABASE_ANON_KEY` | tu anon public key |
4. **Deploy**. Te dará una URL tipo `https://pushpact.vercel.app`.
5. Vuelve a Supabase → **Authentication → URL Configuration** y pon esa URL como **Site URL**.
6. Cada `git push` a `main` vuelve a desplegar solo.

Si cambias una variable de entorno en Vercel, haz **Deployments → ⋯ → Redeploy** para que se aplique.

## 6. Instalar la app en el móvil

**iPhone (Safari)**
1. Abre la URL en **Safari**.
2. Botón **Compartir** ⬆️ → **Añadir a pantalla de inicio** → **Añadir**.
3. Ábrela desde el icono: se ve a pantalla completa, sin barra del navegador.
4. Para entrar, pon tu email y **escribe el código de 6 dígitos** del correo. No pulses el enlace: en iPhone el enlace siempre se abre en Safari, y la app instalada tiene su propia sesión, separada de Safari.

**Android (Chrome)**
1. Abre la URL en Chrome.
2. En la pestaña **Hoy** o en **Perfil** sale la tarjeta **Instalar PushPact** → **Instalar app**. (También en el menú ⋮ → **Instalar aplicación**.)

Las actualizaciones se instalan solas: cada vez que hagas `git push`, la próxima vez que abráis la app ya tendrá la versión nueva.

## Cambiar el icono

Edita `public/icon.svg` y ejecuta `npm run iconos`: regenera todos los tamaños (Android, iPhone, favicon).
