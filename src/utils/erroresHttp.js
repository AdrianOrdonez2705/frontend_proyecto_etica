export const MENSAJE_INTERNO = 'No se pudo completar la operación. Intenta nuevamente más tarde.';
export const MENSAJE_RED = 'No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.';
export const MENSAJE_RESPUESTA = 'El servidor devolvió una respuesta inesperada. Intenta nuevamente más tarde.';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const esObjeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const tiene = (objeto, clave) => Object.prototype.hasOwnProperty.call(objeto, clave);

export function textoErrorSeguro(valor, alternativa = MENSAJE_INTERNO) {
  if (typeof valor !== 'string' || !valor.trim() || valor.length > 2000) return alternativa;
  const tecnico = /<\/?[a-z!]|\b(?:PGRST\d+|SQLSTATE|Supabase|PostgREST|ECONN\w+|ENOTFOUND|ETIMEDOUT|SUPABASE_\w+|BREVO_\w+)\b|\b(?:SELECT\b.{0,150}\bFROM|INSERT\s+INTO|DELETE\s+FROM|UPDATE\b.{0,150}\bSET)\b|\b(?:42[0-9A-Z]{3}|23[0-9A-Z]{3})\b|[A-Z]:[\\/]|\/(?:home|usr|app|var)\/|node_modules|\n\s*at\s|\b(?:Bearer\s+\S+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/i;
  return tecnico.test(valor) ? alternativa : valor.trim();
}

function limpiarValidacion(valor, nivel = 0) {
  if (nivel > 8) return null;
  if (typeof valor === 'string') return textoErrorSeguro(valor);
  if (Array.isArray(valor)) return valor.map(v => limpiarValidacion(v, nivel + 1));
  if (esObjeto(valor)) {
    const limpio = {};
    for (const [clave, contenido] of Object.entries(valor)) {
      if (/^(?:stack|details|hint|code|cause|query|sql|body|password|contrasenia|token|authorization|api[_-]?key|secret|__proto__|constructor|prototype)$/i.test(clave)) continue;
      limpio[clave] = limpiarValidacion(contenido, nivel + 1);
    }
    return limpio;
  }
  return valor;
}

export function datosErrorSeguro(datos, status, alternativa = MENSAJE_INTERNO) {
  const original = esObjeto(datos) ? datos : {};
  const negocio = status >= 400 && status < 500 || status >= 200 && status < 300;
  const mensaje = negocio ? textoErrorSeguro(original.mensaje ?? original.message, alternativa) : alternativa;
  const lista = original.errores ?? original.errors;
  const errores = negocio && Array.isArray(lista)
    ? lista.map(valor => textoErrorSeguro(esObjeto(valor) ? valor.error ?? valor.mensaje ?? valor.message : valor, mensaje))
    : [mensaje];
  return {
    ...(negocio ? limpiarValidacion(original) : {}),
    exito: false, success: false, mensaje, message: mensaje,
    errores, errors: errores, error: mensaje,
    data: negocio ? limpiarValidacion(original.data ?? null) : null,
  };
}

export function esCancelacion(error) {
  return error?.code === 'ERR_CANCELED' || error?.__CANCEL__ === true;
}

export function normalizarErrorHttp(error, alternativa) {
  if (esCancelacion(error)) return error;
  const status = Number(error?.response?.status) || 0;
  const mensajeBase = alternativa || (status ? MENSAJE_INTERNO : MENSAJE_RED);
  const datos = datosErrorSeguro(error?.response?.data, status, mensajeBase);
  const seguro = new Error(datos.mensaje);
  seguro.name = 'ErrorHttp';
  seguro.mensaje = datos.mensaje;
  seguro.errores = datos.errores;
  seguro.isAxiosError = error?.isAxiosError === true;
  // Solo la URL sin query es necesaria para el interceptor de sesión existente.
  // No copiar headers, cuerpos, request ni config con credenciales.
  seguro.config = { url: typeof error?.config?.url === 'string' ? error.config.url.split(/[?#]/)[0] : '' };
  const correlacion = error?.response?.headers?.get?.('x-request-id') ?? error?.response?.headers?.['x-request-id'];
  if (status) seguro.response = { status, data: datos, headers: UUID.test(correlacion || '') ? { 'x-request-id': correlacion } : {} };
  return seguro;
}

export function validarRespuestaHttp(respuesta) {
  if (respuesta.status === 204) return respuesta;
  const datos = respuesta.data;
  const reconocida = esObjeto(datos) && (typeof datos.exito === 'boolean' || typeof datos.success === 'boolean' || tiene(datos, 'data'));
  if (!reconocida) throw normalizarErrorHttp({ response: respuesta, config: respuesta.config }, MENSAJE_RESPUESTA);
  if (datos.exito === false || datos.success === false) throw normalizarErrorHttp({ response: respuesta, config: respuesta.config });
  return respuesta;
}

const registrados = new WeakSet();
export function registrarInterceptorErrores(instancia) {
  if (registrados.has(instancia)) return;
  registrados.add(instancia);
  instancia.interceptors.response.use(validarRespuestaHttp, error => Promise.reject(normalizarErrorHttp(error)));
}

export function mensajeError(error, alternativa = MENSAJE_INTERNO) {
  return normalizarErrorHttp(error, alternativa).mensaje || alternativa;
}

export function mensajeModalSeguro(valor) {
  if (Array.isArray(valor)) return valor.map(v => textoErrorSeguro(esObjeto(v) ? v.error ?? v.mensaje ?? v.message : v)).join('. ') || MENSAJE_INTERNO;
  return textoErrorSeguro(esObjeto(valor) ? valor.mensaje ?? valor.message : valor);
}
