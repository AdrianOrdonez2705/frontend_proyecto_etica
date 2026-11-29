# Convenciones frontend verificadas

Base: `d740a886390e9694b97b658b0ba949abcf6de072`, rama `Octa`, revisión 2026-11-29. La etapa 2 fue aprobada y el módulo de logs se integra en estos patrones. Su ruta usa `meta.soloOSI` y una capacidad consultada al servidor, sin permisos de localStorage como sustituto.

## Arquitectura y dependencias

- Vue 3.5.44, Vue Router 4.6.4, Vite 7.3.7, JavaScript y componentes `.vue` con Composition API y `<script setup>`. Mantener esta organización, sin introducir TypeScript ni otra biblioteca de componentes para el módulo.
- Axios 1.20.0 realiza las llamadas; Pinia 3.0.4 y su plugin de persistencia se usan en el carrito. Chart.js/vue-chartjs y SweetAlert2 están instalados. No hay Tailwind, Bootstrap ni una biblioteca de tablas instalada. Fuentes: `package.json`, lockfile, `src/store/carrito.js`, `src/main.js`.
- Organizar por `src/modulos/<modulo>/{views,components,servicios}`. Hay variantes históricas `services`; el módulo de seguridad vigente usa `servicios`. Seguir el vecino funcional más reciente.

## Referencias y reutilización obligatoria cuando cubran el caso

| Elemento | Referencia real | Uso y límites |
|---|---|---|
| Shell de seguridad | `src/layouts/SeguridadLayout.vue` | Reutilizar el layout y su `router-view`; no duplicar la navegación. |
| Navegación | `src/modulos/seguridad/components/Sidebar.vue` | Agregar allí el acceso aprobado; conservar menú móvil y estado activo. |
| Iconos | `src/modulos/seguridad/components/Icon.vue`, `src/icons/lib.js` | Props `iconName`, `iconColor`, `to`, `message`. Reutilizar el catálogo, sin paquetes nuevos ni HTML procedente de eventos. |
| Búsqueda libre | `src/modulos/seguridad/components/SearchBar.vue` | Emite `update:search`; usar solo si se necesita búsqueda textual. No sustituye filtros de fecha o selects. |
| Error modal | `src/modulos/seguridad/components/ModalError.vue` | Props `visible`, `message`, evento `close`. Su API es reutilizable; antes de usarlo como diálogo debe resolver foco, Escape y semántica accesible. |
| Tarjeta de usuario | `src/modulos/seguridad/components/ActionCard.vue` | Prop `user`, eventos `edit` y `delete`. Es específica de usuarios y no corresponde a una fila de log de consulta. |
| Tabla y filtros | `src/modulos/seguridad/views/GestionUsuarios.vue` | Copiar el patrón visual `.barra`, `.form-card`, `.table-scroll`, `.tabla`, `.badge`, `.btn-pequeno`, junto con sus estilos scoped. No son componentes o clases globales importables. |
| Detalle y formularios | `src/modulos/seguridad/views/DetalleRol.vue`, `ConfiguracionSeguridad.vue` | Reutilizar su vocabulario visual y formularios nativos; evitar otro shell. |
| Carga y sesión | `src/modulos/seguridad/views/Login.vue` | Estado `cargando`, botón deshabilitado, `try/catch/finally`, mensajes de negocio y de conexión separados. |

No existe un componente común de paginación ni una tabla genérica en el código revisado. Para logs se requiere paginación del servidor, con controles nativos coherentes; no cargar todo para paginar en el navegador.

## Tokens y estilos admitidos

La fuente de verdad es `src/style.css`, actualizado por la sincronización. Usar `var(...)` en estilos scoped.

- Tema claro: `--color-bg: #f6f7f9`, superficie blanca, bordes `--color-border`/`--color-border-strong`, texto `--color-text`/`--color-text-secondary`/`--color-text-muted`.
- Primario `--color-primary: #0f5e73`, hover `#0b4b5c`, active `#083a47`, soft `#e7f1f3`. Estados success/danger/warning/info tienen tokens propios de texto, fondo suave y borde. No comunicar el resultado solo con color.
- Tipografía `--font-sans` (Segoe UI y fallbacks del sistema), `--font-mono` para identificadores técnicos. Tamaños `--text-display`, `--text-h1/h2/h3`, `--text-body/sm/xs`.
- Espaciado de 4, 8, 12, 16, 20, 24, 32, 40 y 48 px mediante `--space-*`. Radios 6/8/12/16 px mediante `--radius-*`; sombras y transición mediante tokens existentes.
- Shell: sidebar 260 px; contenido con padding 32/24/16 px en los puntos de 1024/768 px. Conservar `min-width: 0` y scroll interno de tablas. Referencia: `SeguridadLayout.vue`.
- Mantener `:focus-visible` y la reducción de movimiento global. El foco no puede quedar recortado por el contenedor nuevo.

## Estado, servicios y permisos

- Estado de vistas en `ref`, derivados en `computed` y carga en `onMounted`; seguir `GestionUsuarios.vue`. Pinia no es el almacén de autenticación vigente.
- Importar `API_URL` de `src/config/api.js` y colocar llamadas en un servicio del módulo. El frontend local usa `VITE_API_URL=http://localhost:3000/api`. Nunca incluir claves de Supabase del servidor en variables `VITE_*`.
- `AuthServicio.guardarSesion` guarda token, rol y permisos en `localStorage`; `tienePermiso` es un control de interfaz, no una autorización de servidor.
- `src/router/index.js` exige token para rutas privadas. Un array `meta.permiso` se evalúa con `some` (OR), no AND. No utilizar ese patrón como sustituto de la exclusividad OSI.
- El acceso nuevo a logs debe derivarse de una comprobación verificada del backend, tanto en navegación como en ruta. El rol o permisos editados en `localStorage` nunca habilitan la API.
- Respetar los dos contratos existentes: seguridad usa `exito/mensaje/data/errores`; inscripción/pagos usan `success/message/data`. El servicio del nuevo módulo usará el contrato de seguridad.

## Plantilla derivada de GestionUsuarios

Ejemplo documental; no agrega una pantalla al producto:

```vue
<script setup>
import { ref, onMounted } from 'vue';
// Importar la función del servicio del módulo, que entrega exito/mensaje/data.
const filas = ref([]);
const cargando = ref(false);
const error = ref('');
async function cargar() {
  cargando.value = true;
  error.value = '';
  try {
    const respuesta = await consultar();
    if (respuesta.exito) filas.value = respuesta.data.registros;
    else error.value = respuesta.mensaje || 'No se pudo cargar la información';
  } catch (err) {
    error.value = err.response?.data?.mensaje || 'Error de conexión con el servidor';
  } finally { cargando.value = false; }
}
onMounted(cargar);
</script>
<template>
  <section :aria-busy="cargando">
    <h2>Registros</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="cargando" role="status">Cargando registros…</p>
    <div v-else class="form-card">
      <div class="table-scroll"><!-- tabla semántica con caption y th scope --></div>
      <p v-if="filas.length === 0">No hay registros para los filtros seleccionados.</p>
    </div>
  </section>
</template>
```

Copiar los estilos scoped de la vista de referencia y adaptarlos con los tokens; la plantilla no presupone clases globales ni una función `consultar` ya implementada.

## Brechas observadas y antipatrones

- En la revisión de navegador, login y los dos filtros de usuarios carecen de etiquetas asociadas; agregar `label for/id` o nombre accesible en los controles nuevos.
- El toggle de contraseña es un `span` con click; no copiarlo para una acción nueva. Los iconos accionables deben estar en botones con nombre accesible.
- El menú móvil no se cerró con Escape. Los modales revisados no implementan un contrato completo de diálogo/foco. Registrar estas brechas y no propagarlas al módulo.
- `GestionUsuarios` tiene estados vacío/error, pero no un estado de carga explícito. El módulo nuevo debe distinguir carga, vacío y fallo, sin mostrar “sin registros” durante una petición.
- No copiar los `console.log` de datos académicos/pagos, `alert/confirm` como primera opción, colores nuevos, iconos remotos o datos de evento en `v-html`.
- La tabla requiere scroll horizontal en móvil; se verificó sin desbordamiento del documento a 390 px. La evidencia usa únicamente fixtures.
