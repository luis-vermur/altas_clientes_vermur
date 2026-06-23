// Elige el backend de almacenamiento.
//   - Si STORAGE_MODE=local  -> usa ./data (pruebas, sin OneDrive ni correo real).
//   - Si Graph está configurado -> usa OneDrive/SharePoint + correo real.
//   - Si no hay configuración de Graph -> cae automáticamente a modo local.

const graph = require('./graph');
const local = require('./localStore');

const useLocal = process.env.STORAGE_MODE === 'local' || !graph.configured();

if (useLocal) {
  console.log('[backend] MODO LOCAL activo: respuestas y archivos se guardan en ./data y los correos se simulan. No se usa OneDrive/SharePoint.');
} else {
  console.log('[backend] MODO PRODUCCIÓN: usando Microsoft Graph (OneDrive/SharePoint + correo).');
}

module.exports = useLocal ? local : graph;
