// Definición de la ETAPA 1 del proceso de alta de cliente.
// Esta es la única fuente de verdad: el frontend renderiza el formulario a
// partir de aquí y el backend valida contra lo mismo.
//
// Para agregar la ETAPA 2 en el futuro, copia el objeto STAGE_1, cámbialo por
// STAGE_2 con sus propias secciones y expórtalo en STAGES.

const ACCEPT = {
  // Tipos permitidos en Microsoft Forms: Word, Excel, PPT, PDF, Imagen, Video, Audio
  any: '.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.png,.jpg,.jpeg,.gif,.webp,.heic,.mp4,.mov,.avi,.mp3,.wav,.m4a',
};

const STAGE_1 = {
  key: 'etapa1',
  stageNumber: 1,
  title: 'Alta de cliente / Perfil',
  subtitle: 'Etapa 1 de tu proceso de alta',
  sections: [
    {
      key: 'empresa',
      title: 'Datos de la empresa',
      fields: [
        { key: 'nombre_registro', label: 'Nombre de quien registra', type: 'text', required: true,
          help: 'Este formulario registrará tu nombre.' },
        { key: 'razon_social', label: '1. Razón social', type: 'text', required: true },
        { key: 'rfc_empresa', label: '2. RFC', type: 'text', required: true },
        { key: 'folio_mercantil', label: '3. Folio mercantil electrónico (en Registro Público del Comercio)', type: 'text', required: true },
        { key: 'nombre_comercial', label: '4. Nombre comercial', type: 'text', required: true },
        { key: 'pagina_web', label: '5. Página web', type: 'text', required: true },
        { key: 'giro', label: '6. Giro', type: 'radio', required: true,
          options: ['MAQUILADORA', 'COMERCIALIZADORA', 'Otras'] },
        { key: 'padron_importadores', label: '7. Padrón de importadores', type: 'radio', required: true,
          options: ['SI', 'NO', 'EN TRÁMITE'] },
        { key: 'padron_sectorial', label: '8. Padrón sectorial', type: 'text', required: false },
        { key: 'sector', label: '9. Sector (en qué consiste el negocio)', type: 'text', required: true },
        { key: 'descripcion_sector', label: '10. Descripción del sector', type: 'textarea', required: true,
          help: 'Ejemplo: Comercialización de piezas para la industria cerámica.' },
      ],
    },
    {
      key: 'representante',
      title: 'Datos del representante legal',
      note: 'Para efectos de la Manifestación de Valor.',
      fields: [
        { key: 'rep_nombre', label: '11. Nombre completo', type: 'text', required: true },
        { key: 'rep_correo', label: '12. Correo electrónico', type: 'email', required: true },
        { key: 'rep_rfc', label: '13. RFC', type: 'text', required: true },
        { key: 'doc_constancia_rep', label: '14. Constancia de situación fiscal (del mes actual)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'doc_id_rep', label: '15. Identificación oficial del representante legal / ID', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'doc_poder_notarial', label: '16. Poder notarial', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
      ],
    },
    {
      key: 'operacion',
      title: 'Información de la operación',
      note: 'Para efectos de la Manifestación de Valor.',
      fields: [
        { key: 'tipo_operacion', label: '17. Tipo de operación', type: 'radio', required: true,
          options: ['IMPORTACIÓN', 'EXPORTACIÓN', 'Otras'] },
        { key: 'aduanas', label: '18. Aduanas a dar de alta', type: 'text', required: true },
        { key: 'num_operaciones', label: '19. Número de operaciones (mensuales)', type: 'radio', required: true,
          options: ['DE 1 A 4', 'DE 5 A 10', 'MÁS DE 10'] },
        { key: 'frecuencia', label: '20. Frecuencia', type: 'radio', required: true,
          options: ['SEMANAL', 'MENSUAL', 'ANUAL', 'ÚNICA OCASIÓN'] },
        { key: 'presentacion_embarque', label: '21. Presentación del embarque', type: 'checkbox', required: true,
          options: ['FCL', 'LCL', 'FTL', 'LTL', 'FFCC', 'GUÍA'],
          help: 'Puedes seleccionar más de una.' },
        { key: 'incoterm', label: '22. Incoterm (a considerar)', type: 'text', required: true },
        { key: 'tipo_previo', label: '23. Tipo de previo', type: 'text', required: true },
        { key: 'presentacion_mercancia', label: '24. Presentación de la mercancía', type: 'text', required: true,
          help: 'Ej.: rollos, tubos, placas, lingotes, pallets, carga suelta, sacos, etc.' },
        { key: 'valor_comercial', label: '25. Valor comercial por embarque promedio (pesos mexicanos)', type: 'radio', required: true,
          options: ['DE 0 A 100 MIL', 'DE 100 A 500 MIL', 'DE 500 A 800 MIL', 'DE 800 MIL A 1 MILLÓN', 'Otras'] },
        { key: 'num_facturas', label: '26. Número de facturas por embarque', type: 'radio', required: true,
          options: ['DE 1 A 5', 'DE 5 A 10', 'DE 10 A 15', 'MÁS DE 15'] },
        { key: 'visita_domiciliaria', label: '27. ¿Cuenta con visita domiciliaria por parte de equipo comercial?', type: 'radio', required: true,
          options: ['SI', 'NO', 'REQUIERO UNA'] },
      ],
    },
    {
      key: 'documentos',
      title: 'Documentos de la empresa',
      fields: [
        { key: 'doc_acta_constitutiva', label: '28. Acta constitutiva con RPC (y sus protocolizaciones posteriores)', type: 'file', required: true, maxFiles: 4, maxSizeMB: 100, accept: ACCEPT.any },
        { key: 'doc_constancia_empresa', label: '29. Constancia de situación fiscal (del mes actual)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 100, accept: ACCEPT.any },
        { key: 'doc_opinion_cumplimiento', label: '30. Opinión de cumplimiento de obligaciones fiscales — POSITIVA (del mes actual)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 100, accept: ACCEPT.any },
        { key: 'doc_comprobante_domicilio', label: '31. Comprobante de domicilio (no mayor a 2 meses)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'doc_caratula_bancaria', label: '32. Carátula bancaria (mostrando cuenta CLABE)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'doc_fotografias', label: '33. Fotografías interior (3) y exterior (3) del domicilio fiscal', type: 'file', required: true, maxFiles: 8, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'doc_captura_sat', label: '34. Captura de pantalla de domicilio localizado (portal del SAT)', type: 'file', required: true, maxFiles: 1, maxSizeMB: 10, accept: ACCEPT.any },
        { key: 'comentarios', label: '35. Comentarios adicionales', type: 'textarea', required: false },
      ],
    },
  ],
};

const STAGES = {
  etapa1: STAGE_1,
  // etapa2: STAGE_2,  <-- agrega aquí la siguiente etapa cuando la definas
};

// Orden en el que se completan las etapas.
const STAGE_ORDER = ['etapa1'];

function getStage(key) {
  return STAGES[key];
}

function allFields(stage) {
  return stage.sections.flatMap((s) => s.fields);
}

function fileFieldKeys(stage) {
  return allFields(stage).filter((f) => f.type === 'file').map((f) => f.key);
}

module.exports = { STAGES, STAGE_ORDER, getStage, allFields, fileFieldKeys };
