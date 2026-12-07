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
3. Debe salir *Success. No rows returned*. Puedes comprobarlo en **Table Editor**: verás `retos`, `partidas`, `profiles`, `tests`, `daily_sets`…

> ¿Tu base de datos es de antes de las partidas (la tabla `profiles` tiene `reto_id`)? Ejecuta primero [`supabase/migracion_partidas.sql`](supabase/migracion_partidas.sql) y justo después `schema.sql`. Pasa tus datos al nuevo formato sin perder nada.

## 3. Configurar el login (email + contraseña)

El login es con email y contraseña, sin correos de por medio (el correo gratuito de Supabase solo envía a miembros de tu organización y no deja editar plantillas).

1. **Authentication → Sign In / Providers**:
   - *Email* activado (viene así por defecto).
   - **Confirm email: desactivado** → así, al pulsar *Crear cuenta* en la app ya se entra directamente.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://pushpact.vercel.app` (o la URL que te dé Vercel).
   - **Redirect URLs**: `http://localhost:5173/**` y `https://*.vercel.app/**`.
3. Cada uno abre la app → **Crear cuenta** → email + contraseña (mín. 6 caracteres).
4. **Cuando ya tengáis cuenta los dos**: **Authentication → Sign In / Providers → "Allow new users to sign up"**: desactívalo. Así nadie más puede crearse una cuenta aunque el repo sea público.

¿Contraseña olvidada? En Supabase → **SQL Editor** (no borres el usuario: se borrarían todos sus datos del reto):
```sql
update auth.users
set encrypted_password = extensions.crypt('NUEVA_CONTRASEÑA', extensions.gen_salt('bf'))
where email = 'su@email.com';
```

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
4. Entra con tu email y contraseña. Ojo: la app instalada tiene su propia sesión, separada de Safari, así que tendrás que entrar también dentro de la app.

**Android (Chrome)**
1. Abre la URL en Chrome.
2. En la pestaña **Hoy** o en **Perfil** sale la tarjeta **Instalar PushPact** → **Instalar app**. (También en el menú ⋮ → **Instalar aplicación**.)

Las actualizaciones se instalan solas: cada vez que hagas `git push`, la próxima vez que abráis la app ya tendrá la versión nueva.

## Cambiar el icono

Edita `public/icon.svg` y ejecuta `npm run iconos`: regenera todos los tamaños (Android, iPhone, favicon).
