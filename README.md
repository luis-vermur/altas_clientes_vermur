# Alta de cliente — formulario web

Reemplazo de Microsoft Forms para el alta de clientes de comercio exterior. A diferencia de Forms, **un cliente externo puede subir archivos sin iniciar sesión**. Las respuestas y los archivos se guardan en **OneDrive o SharePoint**, y te llega un **correo de aviso** por cada etapa completada.

## ¿Cómo funciona?

- El cliente entra por un enlace y llena el formulario dividido en secciones.
- **No puede avanzar a la siguiente sección hasta contestar todos los campos obligatorios** de la actual.
- Cada sección se guarda en cuanto se completa (no se reenvía lo ya capturado).
- Al terminar la etapa, se manda el correo de aviso y se genera un **enlace para reanudar**: si en el futuro agregas una Etapa 2, el cliente continúa desde ese enlace sin recapturar lo anterior.
- Todo queda en una carpeta por cliente dentro de tu OneDrive/SharePoint, con un archivo `_respuestas.json` que puedes revisar cuando quieras.

La Etapa 1 (los 35 campos de tu PDF) ya está armada. Las etapas siguientes se agregan en `src/schema.js` (ver más abajo).

---

## Puesta en marcha (una sola vez)

### 1. Registrar la aplicación en Entra ID (Azure AD)

Esto permite que el servidor escriba en OneDrive/SharePoint y envíe correos **sin que nadie inicie sesión**. Necesitas un administrador de tu Microsoft 365.

1. Entra a <https://entra.microsoft.com> → **Aplicaciones** → **Registros de aplicaciones** → **Nuevo registro**. Ponle un nombre (ej. "Altas de clientes") y regístrala.
2. Copia el **Id. de aplicación (cliente)** y el **Id. de directorio (inquilino)**.
3. En **Certificados y secretos** → **Nuevo secreto de cliente**. Copia el **valor** del secreto (solo se ve una vez).
4. En **Permisos de API** → **Agregar permiso** → **Microsoft Graph** → **Permisos de aplicación**, agrega:
   - `Files.ReadWrite.All` (para OneDrive) **o** `Sites.ReadWrite.All` (para SharePoint)
   - `Mail.Send` (para enviar el correo de aviso)
5. Pulsa **Conceder consentimiento de administrador**. Los tres permisos deben quedar en verde.

> Si quieres limitar el envío de correo a un solo buzón (recomendado), pide al admin que configure una *Application Access Policy* para `Mail.Send`.

### 2. Saber a qué Drive escribir

- **OneDrive de un usuario** (lo más simple): usa `users/CORREO/drive`, por ejemplo `users/altas@tuempresa.com/drive`.
- **Biblioteca de SharePoint** (recomendado si varias personas revisan): necesitas el `SITE_ID`. Lo obtienes en Graph Explorer (<https://developer.microsoft.com/graph/graph-explorer>) con `GET /sites/tuempresa.sharepoint.com:/sites/NombreDelSitio`. Usa luego `sites/EL_SITE_ID/drive`.

### 3. Desplegar en Railway

1. Sube esta carpeta a un repositorio de GitHub (o usa la CLI de Railway).
2. En Railway: **New Project → Deploy from GitHub repo** y elige el repo.
3. En **Variables**, agrega las del archivo `.env.example` con tus valores reales:

   | Variable | Ejemplo |
   |---|---|
   | `GRAPH_TENANT_ID` | (Id. de inquilino) |
   | `GRAPH_CLIENT_ID` | (Id. de aplicación) |
   | `GRAPH_CLIENT_SECRET` | (valor del secreto) |
   | `GRAPH_DRIVE` | `users/altas@tuempresa.com/drive` |
   | `ROOT_FOLDER` | `Altas de Clientes` |
   | `MAIL_SENDER` | `altas@tuempresa.com` |
   | `OWNER_EMAIL` | `altas@tuempresa.com` |
   | `SEND_CLIENT_CONFIRMATION` | `false` |

   > **Tú capturas estos valores directamente en Railway.** El código nunca los contiene; el secreto vive solo en las variables de Railway.

4. Railway instala las dependencias y arranca con `npm start` automáticamente. Cuando termine, genera el dominio público (**Settings → Networking → Generate Domain**). Esa URL es el enlace que compartes con tus clientes.
5. Verifica que todo quedó bien abriendo `https://TU-DOMINIO/health` → debe responder `{"ok":true,"storage":true}`.

---

## Probar en local SIN hacer deploy

Hay dos formas. La primera no necesita Azure ni OneDrive: ideal para revisar el formulario y el flujo completo en tu compu.

### Requisitos
Instala **Node.js 18 o superior** (descárgalo de <https://nodejs.org>). Para comprobar:

```bash
node --version
```

### Opción A — Modo local (sin Azure, recomendado para pruebas)

Guarda las respuestas y archivos en una carpeta `./data` y "simula" los correos (los escribe en `./data/_correos`), así pruebas todo sin configurar nada de Microsoft.

```bash
# 1. Dentro de la carpeta del proyecto, instala las dependencias (una vez):
npm install

# 2. Arranca en modo local:
#    macOS / Linux:
STORAGE_MODE=local npm start
#    Windows (PowerShell):
$env:STORAGE_MODE="local"; npm start
#    Windows (CMD):
set STORAGE_MODE=local && npm start
```

Abre <http://localhost:3000> en tu navegador. Llena el formulario y, al terminar:
- Las respuestas quedan en `./data/Altas de Clientes/RazonSocial__xxxx/_respuestas.json`
- Los archivos subidos, en esa misma carpeta
- El correo de aviso (simulado), en `./data/_correos/`

> En la consola verás `MODO LOCAL activo`. Para volver a empezar, borra la carpeta `./data`.

#### Alternativa con archivo `.env`
En vez de escribir la variable cada vez, copia la plantilla y edítala:

```bash
cp .env.example .env
```

Pon `STORAGE_MODE=local` dentro del `.env` y luego solo corre `npm start`.

### Opción B — Local pero conectado a OneDrive/SharePoint real

Si ya hiciste el registro de la app en Azure y quieres probar el guardado real desde tu compu:

1. `cp .env.example .env`
2. Llena en el `.env` los valores de `GRAPH_*`, `GRAPH_DRIVE`, `MAIL_SENDER`, `OWNER_EMAIL` y **deja `STORAGE_MODE` vacío**.
3. `npm install` y luego `npm start`.
4. Abre <http://localhost:3000>. Ahora sí escribirá en tu OneDrive/SharePoint y enviará correos reales.

En ambos casos, revisa <http://localhost:3000/health> para confirmar que el servidor está arriba.

---

## Personalizar el diseño (colores y tipografía)

Todo el aspecto visual se controla desde un solo bloque al inicio de **`public/styles.css`** (sección "MARCA"). Ahí cambias los colores (en hex) y las fuentes para que coincidan con tu sitio. Si me compartes los colores exactos o una captura, te lo dejo idéntico.

El subtítulo de la marca se edita en **`public/index.html`** (busca `brand-sub`). El logo se carga desde `https://www.vermur.com/img/LOGOTIPO.png` dentro de `<span class="brand-mark"><img class="brand-logo" ...></span>`; para cambiarlo reemplaza el `src` del `<img>`. Su tamaño se ajusta con `.brand-logo` (propiedad `height`) en **`public/styles.css`**.

---

## Revisar las respuestas

Entra a tu OneDrive/SharePoint → carpeta **Altas de Clientes**. Cada solicitud es una subcarpeta `RazonSocial__xxxxxxxx` con:

- Los archivos que subió el cliente (con el nombre del campo como prefijo).
- `_respuestas.json` con todas las respuestas de texto.

Además te llega el correo de aviso con el resumen y un botón para abrir esa carpeta.

---

## Agregar una Etapa 2 (cuando la tengas lista)

1. Abre `src/schema.js`.
2. Duplica el objeto `STAGE_1`, renómbralo `STAGE_2`, cámbiale `key`, `stageNumber` y define sus secciones/campos.
3. Regístralo en `STAGES` y agrégalo a `STAGE_ORDER`: `['etapa1', 'etapa2']`.

El cliente que ya terminó la Etapa 1 verá la Etapa 2 al volver con su enlace, **sin recapturar lo anterior**. (El frontend hoy carga la primera etapa; para encadenar etapas en la misma sesión, en `public/app.js` puedes leer `data.nextStage` que ya devuelve el servidor al finalizar.)

---

## Notas

- Tamaños de archivo: el formulario respeta los límites de tu PDF (hasta 100 MB en acta constitutiva, constancias, etc.). Los archivos grandes se suben por bloques.
- Tipos permitidos: Word, Excel, PowerPoint, PDF, imagen, video y audio.
- Seguridad: cualquier persona con el enlace puede iniciar un alta (igual que un Forms público). Si necesitas restringir, podemos agregar una contraseña por enlace o un código de invitación.
