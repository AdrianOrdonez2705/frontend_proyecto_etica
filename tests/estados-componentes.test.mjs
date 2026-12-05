import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, compileScript } from '@vue/compiler-sfc';
import { ref, reactive, computed } from 'vue';
import { mensajeError, textoErrorSeguro } from '../src/utils/erroresHttp.js';

// Ejecuta el script real del componente, con Vue reactivo y servicios simulados.
// El compilador identifica los imports; no se replica la función que se prueba.
function cargarComponente(archivo, dobles, nombres) {
  const fuente = readFileSync(new URL(`../src/${archivo}`, import.meta.url), 'utf8');
  const { descriptor } = parse(fuente);
  const compilado = compileScript(descriptor, { id: 'fixture' });
  const imports = compilado.scriptSetupAst.filter(n => n.type === 'ImportDeclaration');
  let codigo = descriptor.scriptSetup.content;
  for (const nodo of [...imports].reverse()) codigo = codigo.slice(0, nodo.start) + codigo.slice(nodo.end);
  const contexto = { ref, reactive, computed, onMounted() {}, watch() {}, useRoute: () => ({ params: { id_materia: 'SIS-111' } }), useRouter: () => ({}), mensajeError, textoErrorSeguro, ...dobles };
  for (const nodo of imports) for (const especificador of nodo.specifiers) contexto[especificador.local.name] ??= {};
  return new Function(...Object.keys(contexto), `${codigo}\nreturn { ${nombres.join(',')} };`)(...Object.values(contexto));
}

function pagos(inscribirMaterias, pagarInscripcion) {
  let vaciados = 0;
  const carrito = { cursos: [{ id_materia: 'SIS-111', monto: 100 }], vaciarCarrito() { vaciados++; } };
  const componente = cargarComponente('modulos/pagos/components/Pagos.vue', { usarCarrito: () => carrito, inscribirMaterias, pagarInscripcion }, ['procesarPagoQR', 'procesandoPago', 'mostrarError', 'mostrarExito', 'mensaje']);
  return { ...componente, vaciados: () => vaciados };
}

test('pago fallido libera el estado de carga, conserva carrito y no muestra éxito', async () => {
  let inscripciones = 0, cobros = 0;
  const c = pagos(async () => { inscripciones++; return { data: { inscripcion: { id_inscripcion: 1 } } }; }, async () => { cobros++; throw { response: { status: 503, data: { message: 'SELECT secreto FROM usuario' } } }; });
  await c.procesarPagoQR();
  assert.equal(c.procesandoPago.value, false);
  assert.equal(c.mostrarError.value, true);
  assert.equal(c.mostrarExito.value, false);
  assert.equal(c.vaciados(), 0);
  assert.equal(inscripciones, 1);
  assert.equal(cobros, 1);
  assert.ok(!c.mensaje.value.includes('SELECT'));
});

test('dos clics durante un pago pendiente no duplican inscripción ni pago', async () => {
  let resolver, inscripciones = 0, cobros = 0;
  const pendiente = new Promise(resolve => { resolver = resolve; });
  const c = pagos(async () => { inscripciones++; return pendiente; }, async () => { cobros++; return { success: true }; });
  const primero = c.procesarPagoQR();
  assert.equal(c.procesandoPago.value, true);
  await c.procesarPagoQR();
  assert.equal(inscripciones, 1);
  resolver({ data: { inscripcion: { id_inscripcion: 1 } } });
  await primero;
  assert.equal(cobros, 1);
  assert.equal(c.procesandoPago.value, false);
  assert.equal(c.mostrarExito.value, true);
  assert.equal(c.vaciados(), 1);
});

test('una excepción al enviar certificados no deja el botón en carga', async () => {
  const c = cargarComponente('modulos/docentes/views/NotasMateria.vue', { enviarCertificadosLote: async () => { throw new Error('detalle privado'); } }, ['procesarEnvioCertificados', 'cargandoCertificados', 'estudiantes', 'mostrarError', 'mostrarExito']);
  c.estudiantes.value = [{ nombre: 'Ana', notas: [] }];
  await c.procesarEnvioCertificados();
  assert.equal(c.cargandoCertificados.value, false);
  assert.equal(c.mostrarError.value, true);
  assert.equal(c.mostrarExito.value, false);
});

test('un lote con certificados fallidos no muestra éxito total', async () => {
  const c = cargarComponente('modulos/docentes/views/NotasMateria.vue', { enviarCertificadosLote: async () => ({ exito: true, mensaje: 'Se enviaron 0 de 1 certificados', data: [{ email_enviado: false }] }) }, ['procesarEnvioCertificados', 'cargandoCertificados', 'estudiantes', 'mostrarError', 'mostrarExito']);
  c.estudiantes.value = [{ nombre: 'Ana', notas: [] }];
  await c.procesarEnvioCertificados();
  assert.equal(c.cargandoCertificados.value, false);
  assert.equal(c.mostrarError.value, true);
  assert.equal(c.mostrarExito.value, false);
});

test('asistencia rechazada no modifica los datos locales ni anuncia guardado', async () => {
  const c = cargarComponente('modulos/docentes/views/AsistenciaMateria.vue', { registrarAsistenciaClase: async () => ({ exito: false, mensaje: 'No se pudo guardar la asistencia' }) }, ['confirmarGuardado', 'estudiantes', 'nuevaFechaActual', 'mostrarModalExito', 'mostrarErrorAsistencia', 'modoRegistro']);
  c.nuevaFechaActual.value = '2026-12-05';
  c.modoRegistro.value = true;
  c.estudiantes.value = [{ id_estudiante: 'fixture', asistenciasTemp: { '2026-12-05': true }, asistencias: {} }];
  await c.confirmarGuardado();
  assert.deepEqual(c.estudiantes.value[0].asistencias, {});
  assert.equal(c.mostrarModalExito.value, false);
  assert.equal(c.mostrarErrorAsistencia.value, true);
  assert.equal(c.modoRegistro.value, true);
});
