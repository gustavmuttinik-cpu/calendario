# Mi Calendario (interfaz propia sobre Google Calendar)

App web instalable (PWA) que lee y escribe en tu Google Calendar, así que **se sincroniza sola con tu móvil y tu PC**.

## Funciones
- Vistas mes, semana y agenda (30 días).
- Crear, editar y eliminar eventos (todo el día, lugar, notas, recordatorio).
- **Añadir rápido en lenguaje natural** ("Dentista jueves 17h"), usando el quickAdd de Google.
- Mostrar/ocultar calendarios, con sus colores.
- Notificaciones 10 min antes (con la app abierta).
- Modo oscuro automático, funciona sin conexión (carcasa + últimos datos).
- Atajos: `t` hoy, `←/→` navegar, `m/w/a` vistas, `n` nuevo evento.
- Probar sin cuenta: botón "Probar con datos de ejemplo" o `?demo` en la URL.

## 1. Conseguir el Client ID de Google (una sola vez)
1. Entra en <https://console.cloud.google.com> y crea un proyecto.
2. **APIs y servicios → Biblioteca** → activa **Google Calendar API**.
3. **Pantalla de consentimiento OAuth** → tipo *Externo*, rellena nombre y tu correo, y en *Usuarios de prueba* añade tu Gmail.
4. **Credenciales → Crear credenciales → ID de cliente de OAuth** → tipo *Aplicación web*.
5. En **Orígenes de JavaScript autorizados** añade:
   - `http://localhost:8080` (para probar en tu PC)
   - la URL donde la publiques (paso 3), por ejemplo `https://tuusuario.github.io`
6. Copia el Client ID (`xxxx.apps.googleusercontent.com`) y pégalo en la pantalla de inicio de la app (o en `config.js`).

> Mientras la app esté en modo "Prueba", Google caduca la sesión cada 7 días. Para uso personal basta con volver a iniciar sesión.

## 2. Probar en el PC
```powershell
python -m http.server 8080
```
Abre <http://localhost:8080>.

## 3. Usarla también en el móvil
El móvil necesita una dirección **https**. La opción más simple y gratis:
- Sube esta carpeta a **GitHub Pages**, **Netlify** o **Cloudflare Pages**.
- Añade esa URL a los orígenes autorizados (paso 1.5).
- Ábrela en el móvil y elige **"Añadir a pantalla de inicio"** (Chrome en Android) o **Compartir → Añadir a inicio** (Safari en iPhone).

## Ideas siguientes
Tareas con fecha (Google Tasks API), hábitos, huecos libres, resumen diario con IA, widgets.
