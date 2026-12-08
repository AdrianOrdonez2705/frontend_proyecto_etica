<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import { listarLogs, obtenerLog } from '../servicios/logService';

const borrador = reactive({ categoria: '', tipo_evento: '', resultado: '', desde: '', hasta: '' });
const resultadosPorCategoria = {
  '': ['EXITO', 'FALLO', 'DENEGADO', 'PARCIAL', 'PENDIENTE'],
  SEGURIDAD: ['EXITO', 'FALLO', 'DENEGADO', 'PENDIENTE'],
  APLICACION: ['EXITO', 'FALLO', 'PARCIAL'],
};
const tiposSeguridad = {
  SESION_INICIADA: 'Sesión iniciada', CIERRE_SOLICITADO: 'Cierre de sesión solicitado', CREDENCIALES_RECHAZADAS: 'Credenciales rechazadas',
  MFA_PENDIENTE: 'Verificación pendiente', MFA_RECHAZADO: 'Verificación rechazada', MFA_REENVIADO: 'Código de verificación reenviado',
  CAMBIO_CONTRASENIA_REQUERIDO: 'Cambio de contraseña requerido', CONTRASENIA_CAMBIADA: 'Contraseña cambiada',
  CUENTA_BLOQUEADA: 'Cuenta bloqueada', IP_BLOQUEADA: 'Red bloqueada', ACCESO_DENEGADO: 'Acceso denegado', CUENTA_DESBLOQUEADA: 'Cuenta desbloqueada',
  ROL_CREADO: 'Rol creado', ROL_EDITADO: 'Rol editado', ROL_ELIMINADO: 'Rol eliminado', ROL_ASIGNADO: 'Rol asignado', USUARIO_CREADO: 'Usuario creado',
  PRIVILEGIOS_MODIFICADOS: 'Privilegios modificados', POLITICA_MODIFICADA: 'Política de seguridad modificada',
};
const tiposAplicacion = {
  PROCESO_ETAPA: 'Etapa confirmada', PROCESO_COMPLETADO: 'Proceso completado', PROCESO_PARCIAL: 'Proceso parcial', PROCESO_RECHAZADO: 'Proceso rechazado',
  USUARIOS_CONSULTADOS: 'Consulta de usuarios',
  ERROR_EJECUCION: 'Error de ejecución', DEPENDENCIA_NO_DISPONIBLE: 'Servicio no disponible', APLICACION_INICIADA: 'Aplicación iniciada', RETENCION_APLICADA: 'Retención aplicada',
};
const tipos = { ...tiposSeguridad, ...tiposAplicacion };
const tiposPorCategoria = { '': tipos, SEGURIDAD: tiposSeguridad, APLICACION: tiposAplicacion };
const tiposDisponibles = computed(() => tiposPorCategoria[borrador.categoria]);
const resultadosDisponibles = computed(() => resultadosPorCategoria[borrador.categoria]);
const filas = ref([]), cargando = ref(true), error = ref(''), filtrosError = ref('');
const filtrosVisibles = ref(!window.matchMedia('(max-width: 600px)').matches);
const pagina = ref(0), cursores = ref([null]), siguiente = ref(null), filtrosAplicados = ref({});
const abierto = ref(null), detalle = ref(null), detalleError = ref(''), cargandoDetalle = ref(false);
let peticion, peticionDetalle;
let temporizadorFiltros, limpiando = false;
const categoriaActual = computed(() => filtrosAplicados.value.categoria || '');
const formatoFecha = new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'medium', timeStyle: 'medium' });
const fecha = valor => formatoFecha.format(new Date(valor));
const texto = valor => (tipos[valor] || { EXITO: 'Éxito', FALLO: 'Fallo', DENEGADO: 'Denegado', PARCIAL: 'Parcial', PENDIENTE: 'Pendiente', INFO: 'Información', ADVERTENCIA: 'Advertencia', ERROR: 'Error', CRITICO: 'Crítico', SEGURIDAD: 'Seguridad', APLICACION: 'Aplicación' }[valor] || valor?.replaceAll('_', ' ').toLowerCase());
const modulo = valor => ({ autenticacion: 'Autenticación', usuario: 'Usuarios', roles: 'Roles', configuracion_seguridad: 'Configuración de seguridad', servidor: 'Servidor', http: 'Servidor', retencion: 'Retención', inscripcion: 'Inscripción', pago_simulado: 'Pago simulado', certificados: 'Certificados', actualizacion_academica: 'Actualización académica' }[valor] || (valor ? texto(valor) : 'No disponible'));
const actor = fila => fila.actor_ci || (fila.origen === 'servidor' || fila.origen === 'retencion' ? 'Sistema' : 'Sin identificar');
const recurso = fila => fila.recurso_tipo ? `${texto(fila.recurso_tipo)}${fila.recurso_id ? ' · ' + fila.recurso_id : ''}` : 'No disponible';
const mensajes = { APLICACION_INICIADA: 'La aplicación inició correctamente.', ERROR_EJECUCION: 'Ocurrió un error al procesar la solicitud.', DEPENDENCIA_NO_DISPONIBLE: 'Un servicio necesario no está disponible.', PROCESO_ETAPA: 'Se completó una etapa del proceso.', PROCESO_COMPLETADO: 'El proceso terminó correctamente.', PROCESO_PARCIAL: 'El proceso terminó parcialmente.', PROCESO_RECHAZADO: 'No se pudo completar el proceso.', RETENCION_APLICADA: 'Se aplicó la retención de registros.' };
const mensaje = fila => mensajes[fila.tipo_evento] || texto(fila.tipo_evento) || 'No disponible';
const accionesProceso = {
  inscripcion: 'Crear inscripción', pago_simulado: 'Procesar pago simulado',
  certificados: 'Emitir certificados', actualizacion_academica: 'Actualizar estados académicos',
};
const accionesEtapa = {
  CABECERA_INSCRIPCION: 'Crear inscripción', MATERIA_INSCRITA: 'Registrar materia',
  FACTURA_CREADA: 'Crear factura', PAGO_SIMULADO_PERSISTIDO: 'Registrar pago simulado',
  INSCRIPCION_ACTUALIZADA: 'Actualizar inscripción', ESTADO_INSCRIPCION_MODIFICADO: 'Cambiar estado de inscripción',
  CERTIFICADO_ENVIADO: 'Enviar certificado', RETIRO_CORREGIDO: 'Corregir retiro',
  MATERIA_ACTIVADA: 'Activar materia', MATERIA_FINALIZADA: 'Finalizar materia',
};
function accionAplicacion(fila) {
  const etapa = fila.etapa || fila.metadatos?.etapa;
  if (fila.tipo_evento === 'PROCESO_ETAPA' && accionesEtapa[etapa]) return accionesEtapa[etapa];
  return (fila.tipo_evento.startsWith('PROCESO_') && accionesProceso[fila.origen]) || texto(fila.tipo_evento);
}
function actorAplicacion(fila) {
  if (fila.actor_ci) return fila.actor_nombre || fila.actor_ci;
  return esInterno(fila) ? 'Sistema' : 'Sin identificar';
}
function esInterno(fila) {
  return !fila.actor_ci && !fila.ip_origen && !fila.metadatos?.metodo
    && ['servidor', 'retencion', 'actualizacion_academica'].includes(fila.origen);
}
const motivo = fila => ({ CONTRASENIA_INCORRECTA: 'Contraseña incorrecta', USUARIO_NO_VALIDO: 'Cuenta no identificada', DESAFIO_INVALIDO: 'Verificación inválida', CORREO_MFA: 'Servicio de correo no disponible' }[fila.metadatos?.codigo] || (fila.metadatos?.estado_http ? 'Respuesta HTTP ' + fila.metadatos.estado_http : 'No disponible'));
const rol = (fila, campo) => fila.metadatos?.[campo] == null ? 'Ninguno' : (fila.nombres_roles?.[String(fila.metadatos[campo])] || 'ID ' + fila.metadatos[campo]);
function informacionHttp(fila) {
  const { metodo, ruta, estado_http, duracion_ms, inicio_en, fin_en, cliente } = fila.metadatos || {};
  const campos = [
    ['Método HTTP', metodo],
    ['Patrón de ruta', ruta],
    ['Estado HTTP', estado_http],
    ['Duración', Number.isInteger(duracion_ms) ? `${duracion_ms} ms` : null],
  ].filter(([, valor]) => valor != null);
  if (fila.categoria === 'APLICACION') {
    if (inicio_en && Number.isFinite(Date.parse(inicio_en))) campos.push(['Inicio', fecha(inicio_en)]);
    if (fin_en && Number.isFinite(Date.parse(fin_en))) campos.push(['Fin', fecha(fin_en)]);
    if (cliente) campos.push(['Tipo de cliente', cliente]);
  }
  if (campos.length && fila.correlacion_id) campos.push(['ID de correlación', fila.correlacion_id]);
  return campos;
}
function tieneCambioDeRol(fila) {
  const datos = fila.metadatos || {};
  return Object.hasOwn(datos, 'rol_anterior') && Object.hasOwn(datos, 'rol_nuevo');
}
function tieneCambioDeEstado(fila) {
  return fila.categoria === 'APLICACION' && fila.metadatos?.estado_anterior && fila.metadatos?.estado_nuevo;
}
function mensajeFallo(err) {
  if (err.response?.status === 401) return 'Tu sesión venció. Inicia sesión para continuar.';
  if (err.response?.status === 403) return 'Tu cuenta ya no tiene acceso a estos registros.';
  return err.response?.data?.mensaje || 'No se pudo conectar con el servidor. Intenta nuevamente.';
}
async function cargar() {
  peticion?.abort(); peticionDetalle?.abort();
  const actual = new AbortController(); peticion = actual;
  cargando.value = true; error.value = ''; filas.value = []; abierto.value = null; siguiente.value = null;
  try {
    const datos = await listarLogs({ ...filtrosAplicados.value, limite: '25', ...(cursores.value[pagina.value] ? { cursor: cursores.value[pagina.value] } : {}) }, actual.signal);
    if (actual.signal.aborted) return;
    filas.value = datos.registros; siguiente.value = datos.siguiente_cursor;
  } catch (err) { if (!actual.signal.aborted) error.value = mensajeFallo(err); }
  finally { if (!actual.signal.aborted) cargando.value = false; }
}
function aplicar() {
  const filtros = Object.fromEntries(Object.entries(borrador).filter(([, valor]) => valor));
  if (filtros.tipo_evento) {
    filtros.tipo_evento = filtros.tipo_evento.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{0,79}$/.test(filtros.tipo_evento)) { filtrosError.value = 'El tipo de evento solo admite letras, números y guiones bajos.'; return; }
  }
  if (filtros.desde) filtros.desde += ':00-04:00';
  if (filtros.hasta) filtros.hasta += ':00-04:00';
  if (filtros.desde && filtros.hasta && Date.parse(filtros.desde) >= Date.parse(filtros.hasta)) {
    filtrosError.value = 'La fecha Desde debe ser anterior a Hasta.'; return;
  }
  filtrosError.value = ''; filtrosAplicados.value = filtros; pagina.value = 0; cursores.value = [null]; void cargar();
}
function cambiarCategoria(categoria) {
  borrador.categoria = categoria;
  if (!Object.hasOwn(tiposDisponibles.value, borrador.tipo_evento)) borrador.tipo_evento = '';
  if (!resultadosDisponibles.value.includes(borrador.resultado)) borrador.resultado = '';
}
watch(borrador, () => {
  if (limpiando) return;
  clearTimeout(temporizadorFiltros);
  temporizadorFiltros = setTimeout(aplicar, 350);
}, { deep: true, flush: 'sync' });
function limpiar() {
  clearTimeout(temporizadorFiltros); limpiando = true;
  for (const clave of Object.keys(borrador)) borrador[clave] = '';
  limpiando = false; aplicar();
}
function avanzar() { if (!siguiente.value || cargando.value) return; cursores.value[pagina.value + 1] = siguiente.value; pagina.value++; void cargar(); }
function anterior() { if (pagina.value < 1 || cargando.value) return; pagina.value--; void cargar(); }
async function verDetalle(id) {
  if (abierto.value === id) { abierto.value = null; peticionDetalle?.abort(); return; }
  peticionDetalle?.abort(); const actual = new AbortController(); peticionDetalle = actual;
  abierto.value = id; detalle.value = null; detalleError.value = ''; cargandoDetalle.value = true;
  try { const datos = await obtenerLog(id, actual.signal); if (!actual.signal.aborted) detalle.value = datos; }
  catch (err) { if (!actual.signal.aborted) detalleError.value = mensajeFallo(err); }
  finally { if (!actual.signal.aborted) cargandoDetalle.value = false; }
}
onMounted(cargar);
onUnmounted(() => { clearTimeout(temporizadorFiltros); peticion?.abort(); peticionDetalle?.abort(); });
</script>

<template>
  <section class="logs">
    <header class="cabecera">
      <div><h1>Registros de actividad</h1><p>Consulta eventos de seguridad y aplicación para investigar lo ocurrido.</p></div>
      <span class="solo-lectura">Solo consulta</span>
    </header>

    <details class="form-card filtros-panel" :open="filtrosVisibles" @toggle="filtrosVisibles = $event.target.open">
      <summary>Filtros de consulta <span>{{ Object.keys(filtrosAplicados).length ? 'Filtros aplicados: ' + Object.keys(filtrosAplicados).length : 'Sin filtros aplicados' }}</span></summary>
    <form class="filtros" @submit.prevent>
      <div class="campo"><label for="log-categoria">Categoría</label><select id="log-categoria" :value="borrador.categoria" @change="cambiarCategoria($event.target.value)"><option value="">Todas</option><option value="SEGURIDAD">Seguridad</option><option value="APLICACION">Aplicación</option></select></div>
      <div class="campo">
        <label for="log-tipo">{{ borrador.categoria === 'APLICACION' ? 'Acción o evento' : 'Tipo de evento' }}</label>
        <select id="log-tipo" v-model="borrador.tipo_evento">
          <option value="">Todos</option>
          <option v-for="(nombre, codigo) in tiposDisponibles" :key="codigo" :value="codigo">{{ nombre }}</option>
        </select>
      </div>
      <div class="campo"><label for="log-resultado">Resultado</label><select id="log-resultado" v-model="borrador.resultado"><option value="">Todos</option><option v-for="valor in resultadosDisponibles" :key="valor" :value="valor">{{ texto(valor) }}</option></select></div>
      <div class="campo"><label for="log-desde">Desde · hora de La Paz</label><input id="log-desde" v-model="borrador.desde" type="datetime-local" min="1900-01-01T00:00" max="9999-12-31T23:59" /></div>
      <div class="campo"><label for="log-hasta">Hasta · sin incluir esta hora</label><input id="log-hasta" v-model="borrador.hasta" type="datetime-local" min="1900-01-01T00:00" max="9999-12-31T23:59" /></div>
      <div class="acciones-filtro"><button class="btn-secundario" type="button" @click="limpiar">Restablecer filtros</button></div>
      <p v-if="filtrosError" class="error" role="alert">{{ filtrosError }}</p>
    </form>
    </details>

    <div class="form-card registros" :aria-busy="cargando">
      <div class="barra"><h2>Eventos registrados</h2><span>America/La_Paz · UTC−4</span></div>
      <div v-if="error" class="estado error" role="alert"><p>{{ error }}</p><button class="btn-secundario" @click="cargar">Reintentar</button></div>
      <div v-else-if="cargando" class="estado" role="status"><p>Cargando registros…</p><div class="esqueleto" aria-hidden="true"><span v-for="n in 4" :key="n"></span></div></div>
      <div v-else-if="!filas.length" class="estado" role="status"><h3>No hay eventos con estos filtros</h3><p>Prueba otra categoría o amplía el intervalo de fechas.</p><button class="btn-secundario" @click="limpiar">Limpiar filtros</button></div>
      <div v-else class="table-scroll" tabindex="0" aria-label="Tabla de registros, desplazable horizontalmente">
        <table class="tabla" :class="{ 'tabla-mixta': categoriaActual === '' }">
          <caption class="sr-only">Eventos de seguridad y aplicación. Fechas en hora de La Paz.</caption>
          <thead><tr>
            <th scope="col">Fecha y hora</th>
            <th scope="col">{{ categoriaActual === 'APLICACION' ? 'Acción' : 'Evento' }}</th>
            <th v-if="categoriaActual === 'APLICACION'" scope="col">Entidad o recurso</th>
            <th scope="col">Actor</th>
            <th v-if="categoriaActual !== 'APLICACION'" scope="col">Cuenta o recurso afectado</th>
            <th scope="col">IP de origen</th>
            <th scope="col">Resultado</th>
            <th scope="col">Detalle</th>
          </tr></thead>
          <tbody>
            <template v-for="fila in filas" :key="fila.id">
              <tr>
                <td class="fecha"><time :datetime="fila.creado_en">{{ fecha(fila.creado_en) }}</time></td>
                <template v-if="categoriaActual === 'APLICACION'">
                  <td class="evento"><span class="categoria">{{ modulo(fila.origen) }}</span><strong>{{ accionAplicacion(fila) }}</strong></td>
                  <td>{{ fila.recurso_tipo ? recurso(fila) : modulo(fila.origen) }}</td>
                  <td class="actor">{{ actorAplicacion(fila) }}</td>
                </template>
                <template v-else>
                  <td class="evento"><span class="categoria">{{ texto(fila.categoria) }}</span><strong>{{ texto(fila.tipo_evento) }}</strong></td>
                  <td class="actor">{{ actor(fila) }}</td>
                  <td>{{ recurso(fila) }}</td>
                </template>
                <td class="direccion-ip">{{ fila.ip_origen || (categoriaActual === 'APLICACION' && esInterno(fila) ? 'No aplica' : 'No disponible') }}</td>
                <td><span class="badge" :class="['estado-' + fila.resultado]">{{ texto(fila.resultado) }}</span></td>
                <td><button class="btn-pequeno" :aria-expanded="abierto === fila.id" :aria-controls="'detalle-' + fila.id" :aria-label="(abierto === fila.id ? 'Ocultar' : 'Ver') + ' detalle de ' + (categoriaActual === 'APLICACION' ? accionAplicacion(fila) : texto(fila.tipo_evento))" @click="verDetalle(fila.id)">{{ abierto === fila.id ? 'Ocultar' : 'Ver detalle' }}</button></td>
              </tr>
              <tr v-if="abierto === fila.id" :id="'detalle-' + fila.id"><td colspan="7" class="detalle">
                <p v-if="cargandoDetalle" role="status">Cargando detalle…</p>
                <p v-else-if="detalleError" class="error" role="alert">{{ detalleError }}</p>
                <div v-else-if="detalle" class="detalle-contenido">
                  <dl>
                    <div><dt>Módulo o servicio</dt><dd>{{ modulo(detalle.origen) }}</dd></div>
                    <div><dt>ID de solicitud</dt><dd>{{ detalle.correlacion_id || 'No disponible' }}</dd></div>
                    <template v-if="detalle.categoria === 'SEGURIDAD'">
                      <div><dt>Motivo</dt><dd>{{ motivo(detalle) }}</dd></div>
                      <div><dt>Actor</dt><dd>{{ actor(detalle) }}</dd></div>
                      <div><dt>Cuenta o recurso afectado</dt><dd>{{ recurso(detalle) }}</dd></div>
                      <div><dt>IP de origen</dt><dd>{{ detalle.ip_origen || 'No disponible' }}</dd></div>
                      <div><dt>Identificador del evento</dt><dd>{{ detalle.id }}</dd></div>
                      <div v-if="detalle.ip_hash"><dt>Huella de red</dt><dd>{{ detalle.ip_hash }}</dd></div>
                      <div v-if="detalle.identificador_hash"><dt>Huella del identificador</dt><dd>{{ detalle.identificador_hash }}</dd></div>
                    </template>
                    <template v-else>
                      <div><dt>Acción</dt><dd>{{ accionAplicacion(detalle) }}</dd></div>
                      <div><dt>Resumen</dt><dd>{{ mensaje(detalle) }}</dd></div>
                      <div v-if="detalle.metadatos?.codigo || detalle.metadatos?.estado_http >= 400"><dt>Código de error</dt><dd>{{ detalle.metadatos?.codigo || 'HTTP ' + detalle.metadatos.estado_http }}</dd></div>
                      <div><dt>Resultado</dt><dd>{{ texto(detalle.resultado) }}</dd></div>
                      <div v-if="detalle.recurso_tipo"><dt>Recurso afectado</dt><dd>{{ recurso(detalle) }}</dd></div>
                      <div><dt>Actor</dt><dd>{{ actorAplicacion(detalle) }}</dd></div>
                      <div v-if="!esInterno(detalle) && (detalle.ip_origen || detalle.actor_ci || detalle.metadatos?.metodo || detalle.origen === 'http')"><dt>IP de origen</dt><dd>{{ detalle.ip_origen || 'No disponible' }}</dd></div>
                    </template>
                  </dl>
                  <section v-if="informacionHttp(detalle).length" class="detalle-seccion">
                    <h3>Información técnica</h3>
                    <dl>
                      <div v-for="[campo, valor] in informacionHttp(detalle)" :key="campo">
                        <dt>{{ campo }}</dt><dd>{{ valor }}</dd>
                      </div>
                    </dl>
                  </section>
                  <section v-if="tieneCambioDeRol(detalle) || tieneCambioDeEstado(detalle)" class="detalle-seccion">
                    <h3>Cambios realizados</h3>
                    <table class="tabla-cambios" aria-label="Cambios realizados">
                      <thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead>
                      <tbody>
                        <tr v-if="tieneCambioDeRol(detalle)"><th scope="row">Rol</th><td>{{ rol(detalle, 'rol_anterior') }}</td><td>{{ rol(detalle, 'rol_nuevo') }}</td></tr>
                        <tr v-if="tieneCambioDeEstado(detalle)"><th scope="row">Estado de inscripción</th><td>{{ texto(detalle.metadatos.estado_anterior) }}</td><td>{{ texto(detalle.metadatos.estado_nuevo) }}</td></tr>
                      </tbody>
                    </table>
                  </section>
                </div>
              </td></tr>
            </template>
          </tbody>
        </table>
      </div>
      <nav class="paginacion" aria-label="Paginación de registros"><span role="status">Página {{ pagina + 1 }}<template v-if="!cargando && !error"> · {{ filas.length }} eventos</template></span><div><button class="btn-secundario" :disabled="cargando || pagina === 0" @click="anterior">Anterior</button><button class="btn-secundario" :disabled="cargando || !siguiente || !!error" @click="avanzar">Siguiente</button></div></nav>
    </div>
  </section>
</template>

<style scoped>
.logs { min-width: 0; color: var(--color-text); }
.cabecera { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-6); }
h1 { margin: 0 0 var(--space-2); font-size: var(--text-h1); }
h2 { margin: 0; font-size: var(--text-h3); } h3 { font-size: var(--text-body); }
p { margin: 0; color: var(--color-text-secondary); line-height: 1.6; }
.solo-lectura { white-space: nowrap; color: var(--color-primary); background: var(--color-primary-soft); border-radius: var(--radius-md); padding: var(--space-2) var(--space-3); font-size: var(--text-sm); }
.form-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); margin-bottom: var(--space-5); }
.filtros-panel summary { padding: var(--space-4) var(--space-5); cursor: pointer; font-size: var(--text-sm); font-weight: 600; }
.filtros-panel summary span { font-weight: 400; color: var(--color-text-secondary); margin-left: var(--space-3); }
.filtros-panel[open] summary { border-bottom: 1px solid var(--color-border); }
.filtros { padding: var(--space-5); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-4); align-items: end; }
.campo { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; }
label { font-size: var(--text-sm); font-weight: 600; color: var(--color-text-secondary); }
input, select { min-width: 0; width: 100%; min-height: 42px; padding: var(--space-2) var(--space-3); background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); font: inherit; font-size: var(--text-sm); box-sizing: border-box; }
input::placeholder { color: var(--color-text-secondary); }
.acciones-filtro { grid-column: span 2; display: flex; gap: var(--space-3); }
button { min-height: 40px; padding: var(--space-2) var(--space-4); border: 1px solid var(--color-border-strong); border-radius: var(--radius-md); cursor: pointer; font: inherit; font-size: var(--text-sm); font-weight: 600; transition: background-color var(--transition); }
.btn { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-text-inverse, #fff); }
.btn:hover:enabled { background: var(--color-primary-hover); }
.btn-secundario, .btn-pequeno { background: var(--color-surface); color: var(--color-text-secondary); }
.btn-secundario:hover:enabled, .btn-pequeno:hover:enabled { background: var(--color-surface-hover); color: var(--color-text); }
button:disabled { opacity: .55; cursor: not-allowed; } button:active:enabled { background: var(--color-primary-soft); color: var(--color-primary); }
.barra { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-5); border-bottom: 1px solid var(--color-border); }
.barra span, .categoria { font-size: var(--text-xs); color: var(--color-text-secondary); }
.table-scroll { width: 100%; overflow-x: auto; }
.tabla { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
.tabla-mixta { min-width: 1100px; }
.actor, .direccion-ip { white-space: nowrap; }
th, td { padding: var(--space-4); text-align: left; border-bottom: 1px solid var(--color-border); vertical-align: middle; }
th { color: var(--color-text-secondary); background: var(--color-surface-muted); font-size: var(--text-xs); font-weight: 600; white-space: nowrap; }
tbody tr:hover > td { background: var(--color-surface-hover); }
.evento { min-width: 180px; } .evento strong { display: block; margin-top: var(--space-1); font-weight: 600; } .fecha { min-width: 150px; font-variant-numeric: tabular-nums; }
.badge { display: inline-flex; padding: 3px var(--space-2); border-radius: var(--radius-sm); background: var(--color-surface-muted); color: var(--color-text-secondary); white-space: nowrap; }
.estado-EXITO { background: var(--color-success-soft); color: var(--color-success); } .estado-FALLO, .estado-DENEGADO { background: var(--color-danger-soft); color: var(--color-danger); } .estado-PARCIAL, .estado-PENDIENTE { background: var(--color-warning-soft); color: var(--color-warning); }
.btn-pequeno { padding: var(--space-2) var(--space-3); white-space: nowrap; }
.detalle { background: var(--color-surface-muted); padding: var(--space-5); } .detalle-contenido { max-width: 850px; white-space: normal; }
dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); margin: 0; } dl div { min-width: 0; } dt { color: var(--color-text-secondary); margin-bottom: var(--space-1); text-transform: capitalize; } dd { margin: 0; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: var(--text-xs); }
.estado { padding: var(--space-8) var(--space-5); text-align: center; } .estado h3 { margin-top: 0; } .estado button { margin-top: var(--space-4); } .error, .error p { color: var(--color-danger); } .filtros > .error { grid-column: 1 / -1; }
.esqueleto { display: grid; gap: var(--space-3); margin-top: var(--space-5); } .esqueleto span { height: 32px; background: var(--color-surface-muted); border-radius: var(--radius-sm); }
.paginacion { display: flex; justify-content: space-between; align-items: center; gap: var(--space-4); padding: var(--space-4) var(--space-5); font-size: var(--text-sm); color: var(--color-text-secondary); } .paginacion div { display: flex; gap: var(--space-2); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
@media (max-width: 1200px) { .filtros { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .cabecera, .barra, .paginacion { flex-direction: column; align-items: flex-start; } .cabecera h1 { font-size: var(--text-h2); } .filtros { grid-template-columns: minmax(0, 1fr); padding: var(--space-4); } .acciones-filtro { grid-column: auto; flex-wrap: wrap; } .tabla { min-width: 950px; } dl { grid-template-columns: minmax(0, 1fr); } .detalle-contenido { max-width: 280px; } .paginacion { align-items: stretch; } .paginacion div { justify-content: space-between; } }
.detalle-seccion { margin-top: 1rem; }
.detalle-seccion h3 { margin: 0 0 .5rem; }
.tabla-cambios { width: 100%; border-collapse: collapse; }
</style>
