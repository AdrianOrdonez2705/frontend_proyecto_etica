import { test } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { MENSAJE_INTERNO, MENSAJE_RED, MENSAJE_RESPUESTA, normalizarErrorHttp, registrarInterceptorErrores, textoErrorSeguro, validarRespuestaHttp, mensajeModalSeguro } from '../src/utils/erroresHttp.js';
import { registrarInterceptorSesion, debeCerrarSesion } from '../src/utils/sesion.js';

const secreto = 'dato-que-no-debe-exponerse';
const detalle = `SELECT contrasenia FROM usuario; Supabase 42P01 C:\\servidor\\privado.js ${secreto}`;
const error = (status, data, url = '/cursos') => ({ isAxiosError: true, message: detalle, config: { url, headers: { Authorization: `Bearer ${secreto}` }, data: JSON.stringify({ password: secreto }) }, response: { status, data, headers: { 'x-request-id': 'ec5b0099-d588-4b3b-9860-d939ca66965f' } } });

for (const status of [500, 503, 502, 599]) {
  test(`oculta errores ${status} en los dos formatos`, () => {
    for (const datos of [{ exito: false, mensaje: detalle, errores: [detalle], data: { token: secreto } }, { success: false, message: detalle, error: detalle, stack: detalle }]) {
      const seguro = normalizarErrorHttp(error(status, datos));
      assert.equal(seguro.response.status, status);
      assert.equal(seguro.response.data.mensaje, MENSAJE_INTERNO);
      assert.equal(seguro.response.data.message, MENSAJE_INTERNO);
      assert.equal(seguro.response.data.data, null);
      assert.equal(seguro.response.headers['x-request-id'], 'ec5b0099-d588-4b3b-9860-d939ca66965f');
      assert.ok(!JSON.stringify(seguro).includes(secreto));
      assert.ok(!JSON.stringify(seguro).includes('SELECT'));
    }
  });
}

test('normaliza fallos de red sin fabricar un estado HTTP ni exponer configuración', () => {
  const seguro = normalizarErrorHttp({ message: detalle, config: { headers: { Authorization: secreto } } });
  assert.equal(seguro.message, MENSAJE_RED);
  assert.equal(seguro.response, undefined);
  assert.ok(!JSON.stringify(seguro).includes(secreto));
});

for (const data of [null, undefined, '', '<html>error privado</html>', 42, [], {}, { error: detalle }]) {
  test(`rechaza respuesta 200 inesperada: ${JSON.stringify(data)}`, () => {
    assert.throws(() => validarRespuestaHttp({ status: 200, data }), { message: MENSAJE_RESPUESTA });
  });
}

test('conserva validación segura, estado 422 y códigos de negocio', () => {
  const data = { exito: false, mensaje: 'Datos inválidos', errores: ['El nombre es obligatorio'], codigo: 'VALIDACION', data: { campos_faltantes: ['nombre'] } };
  const seguro = normalizarErrorHttp(error(422, data));
  assert.equal(seguro.response.status, 422);
  assert.equal(seguro.response.data.codigo, 'VALIDACION');
  assert.deepEqual(seguro.response.data.errores, data.errores);
  assert.deepEqual(seguro.response.data.data, data.data);
});

test('conserva bloqueo, tiempos e intentos utilizados por el login', () => {
  const data = { exito: false, mensaje: 'Demasiados intentos fallidos', codigo: 'CUENTA_BLOQUEADA', data: { bloqueado: true, retry_after_segundos: 900, intentos_restantes: 0 } };
  const seguro = normalizarErrorHttp(error(429, data, '/auth/login'));
  assert.deepEqual(seguro.response.data.data, data.data);
  assert.equal(seguro.response.data.codigo, data.codigo);
});

test('garantiza arreglos de errores aunque el proveedor envíe tipos inesperados', () => {
  for (const errores of ['texto', {}, null, 8]) {
    const seguro = normalizarErrorHttp(error(400, { mensaje: 'Datos inválidos', errores }));
    assert.ok(Array.isArray(seguro.response.data.errores));
    assert.doesNotThrow(() => seguro.response.data.errores.join('. '));
  }
});

test('oculta HTML, SQL, rutas y campos sensibles incluso en un 400', () => {
  const seguro = normalizarErrorHttp(error(400, { mensaje: detalle, errores: ['<img src=x onerror=alert(1)>'], data: { token: secreto, password: secreto, hint: detalle, campos_faltantes: ['nombre'] } }));
  assert.equal(seguro.response.data.mensaje, MENSAJE_INTERNO);
  assert.deepEqual(seguro.response.data.data, { campos_faltantes: ['nombre'] });
  assert.ok(!JSON.stringify(seguro).includes(secreto));
  assert.equal(mensajeModalSeguro({ message: detalle }), MENSAJE_INTERNO);
  assert.equal(mensajeModalSeguro(['Nombre obligatorio']), 'Nombre obligatorio');
});

test('conserva respuestas normales, MFA, tokens y aprobaciones pendientes sin transformarlas', () => {
  for (const status of [200, 201, 202]) {
    const data = { exito: true, data: { token: secreto, mfa_requerido: true, desafio_id: 'fixture' } };
    const respuesta = { status, data };
    assert.equal(validarRespuestaHttp(respuesta), respuesta);
    assert.equal(respuesta.data, data);
  }
  const sinContenido = { status: 204, data: '' };
  assert.equal(validarRespuestaHttp(sinContenido), sinContenido);
});

test('una respuesta 200 que declara fallo no se convierte en éxito', () => {
  assert.throws(() => validarRespuestaHttp({ status: 200, data: { success: false, message: 'No hay cupos' } }), { message: 'No hay cupos' });
});

test('conserva cancelaciones para los componentes que descartan solicitudes anteriores', () => {
  const cancelado = new axios.CanceledError('cancelado');
  assert.equal(normalizarErrorHttp(cancelado), cancelado);
  assert.equal(axios.isCancel(normalizarErrorHttp(cancelado)), true);
});

test('registrar dos veces no duplica el interceptor y nunca reintenta una escritura', async () => {
  let solicitudes = 0;
  const api = axios.create({ adapter: async () => { solicitudes++; throw error(503, { message: detalle }); } });
  registrarInterceptorErrores(api);
  registrarInterceptorErrores(api);
  assert.equal(api.interceptors.response.handlers.filter(Boolean).length, 1);
  await assert.rejects(api.post('/pagos/inscripciones/1/pagar', { password: secreto }), { message: MENSAJE_INTERNO });
  assert.equal(solicitudes, 1);
});

test('conserva el comportamiento del interceptor existente de sesión', async () => {
  let cierres = 0, redirecciones = 0;
  globalThis.localStorage = { clear() { cierres++; } };
  globalThis.window = { location: { pathname: '/estudiante', assign() { redirecciones++; } } };
  try {
    for (const [status, url, cerrar] of [[401, '/cursos', true], [401, '/auth/login', false], [401, '/auth/verificar-codigo', false], [401, '/auth/cambiar-contrasenia', false], [403, '/cursos', false]]) {
      const api = axios.create({ adapter: async () => { throw error(status, { mensaje: 'No autorizado' }, url); } });
      registrarInterceptorErrores(api);
      registrarInterceptorSesion(api);
      assert.equal(debeCerrarSesion(normalizarErrorHttp(error(status, {}, url))), cerrar);
      await assert.rejects(api.get(url));
    }
    assert.equal(cierres, 1);
    assert.equal(redirecciones, 1);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.window;
  }
});

test('texto seguro no propaga objetos, cadenas vacías o detalles extensos', () => {
  for (const valor of [undefined, null, {}, '', 'x'.repeat(2001)]) assert.equal(textoErrorSeguro(valor), MENSAJE_INTERNO);
});
