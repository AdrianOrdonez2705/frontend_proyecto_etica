# Six Seven Academy: seguridad del frontend

> **Alcance académico actual: OWASP Top 10:2021, A05 y A06.** Consulta [OWASP_2021_A05_A06.md](OWASP_2021_A05_A06.md). Las referencias A02/A10:2025 de este archivo corresponden al historial inicial; cabeceras y ocultamiento de errores se presentan ahora dentro de A05:2021.

Fecha: 5 de diciembre de 2026. Rama local utilizada: **`origin/jean`**.

Repositorio: `frontend_proyecto_etica`, remoto `https://github.com/AdrianOrdonez2705/frontend_proyecto_etica.git`. Al comenzar, `git status --short` no mostraba cambios. No se cambió de rama ni se hicieron commits, push o despliegues. Esta implementación no modifica el backend.

## 1. Alcance y categorías

| Categoría | Relación con la implementación |
| --- | --- |
| [A02:2025 — Security Misconfiguration](https://top10.owasp.org/2025/A02_2025-Security_Misconfiguration/) | OWASP incluye configuraciones de seguridad incorrectas o insuficientes. Se amplía la restricción de capacidades innecesarias del navegador y se corrige una CSP incompatible con recursos legítimos, conservando los controles que ya estaban completos. |
| [A10:2025 — Mishandling of Exceptional Conditions](https://top10.owasp.org/2025/A10_2025-Mishandling_of_Exceptional_Conditions/) | OWASP contempla errores que revelan información, condiciones inesperadas mal gestionadas y continuidad indebida tras fallos. Se normalizan errores HTTP, se rechazan respuestas inesperadas y se corrigen estados de interfaz que podían anunciar éxito o permanecer cargando después de un fallo. |

Las cabeceras básicas de A02 ya estaban implementadas en esta rama. No se presentan como nuevas. Los cambios de A02 son endurecimiento adicional y compatibilidad de una política existente; no se afirma que faltara protección contra iframes, HTTPS o caché de páginas.

## 2. Análisis previo

La aplicación utiliza Vue 3, Vite, Vue Router, Pinia y Axios. Hay un cliente `axios` global, utilizado principalmente por autenticación y logs, y una instancia `api` creada en `src/services.js`, utilizada por los demás módulos. Varios servicios convierten rechazos HTTP en objetos con `exito: false`, mientras otros propagan el error o su cuerpo.

`src/utils/sesion.js` ya registra un interceptor de cierre de sesión ante determinados 401. Excluye los 401 de credenciales, MFA, recuperación y cambio de contraseña. Esta implementación conserva ese archivo y sus reglas. No modifica tokens, almacenamiento de sesión, roles ni permisos.

Los módulos de seguridad, administración, estudiantes, docentes y pagos consumen dos convenciones del backend: `exito/mensaje/errores/data` y `success/message/error/data`. Las vistas de autenticación utilizan campos adicionales como `codigo`, `retry_after_segundos` e `intentos_restantes`.

Se revisaron `vercel.json`, `index.html`, `src/main.js`, `src/config/api.js`, los clientes y servicios HTTP, el interceptor de sesión y los consumidores de errores y modales.

### Cabeceras que ya existían

- `X-Frame-Options: DENY` y CSP `frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy: strict-origin-when-cross-origin`.
- HSTS con `max-age=63072000; includeSubDomains; preload`.
- `Permissions-Policy` para cámara, micrófono y geolocalización.
- CSP con scripts y estilos del mismo origen, sin `unsafe-eval`, scripts inline ni comodines de conexión.
- Origen exacto del backend en `connect-src`.
- CORP y COOP `same-origin`, además de los valores CORS existentes.
- Caché anual e inmutable para `/assets/`; `no-store` para el resto de páginas.
- Reescritura SPA a `/index.html`.

Estos controles se conservaron. El frontend entrega archivos estáticos; la prohibición de almacenar respuestas sensibles de la API sigue siendo responsabilidad adicional del backend.

## 3. Evidencia de deficiencias originales

### A02: capacidades y recursos

La política original de permisos solo enumeraba:

```text
camera=(), microphone=(), geolocation=()
```

La aplicación no utiliza WebUSB ni Payment Request API: sus pagos son simulados mediante formularios y QR. Se agrega la denegación explícita de esas capacidades. Esta restricción no impide introducir datos ni procesar el flujo existente de pago simulado.

La CSP original permitía:

```text
img-src 'self' data: blob:
```

Pero los cuatro menús laterales ya incluían un avatar de `https://cdn-icons-png.flaticon.com/512/149/149071.png`. La política bloqueaba ese recurso legítimo. Se permite únicamente su host, sin ampliar scripts, conexiones ni fuentes.

### A10: errores y formatos no comprobados

Los servicios y vistas podían consumir directamente mensajes del servidor:

```js
mensaje: error.response?.data?.mensaje || 'Error al obtener las materias'
```

Varias vistas de autenticación hacían:

```js
datos?.errores?.join('. ')
```

La navegación opcional no comprueba que `errores` sea un arreglo. Una respuesta con `errores: {}` o una cadena podía causar otra excepción durante el manejo del error.

Además, un error Axios original puede conservar cuerpos y cabeceras de solicitudes en `config`. Algunos consumidores lo enviaban a `console.error`. No se deben propagar credenciales a los consumidores o registros del navegador.

Se verificaron también tres problemas de estado:

1. En `Pagos.vue`, el modal de error usaba `mensajeModal`, aunque el script actualizaba `mensaje`. No había protección contra otro clic mientras el pago seguía pendiente.
2. En `NotasMateria.vue`, el estado `cargandoCertificados` se desactivaba al final de la función, sin `finally`. Una excepción podía dejar el botón bloqueado; un lote con fallos individuales podía mostrar el modal de éxito total.
3. En `AsistenciaMateria.vue`, se actualizaban los datos locales y se mostraba guardado exitoso después de recibir un objeto de servicio con `exito: false`.

## 4. Soluciones implementadas

### A02: ajuste estático de Vercel

`vercel.json` cambia únicamente dos valores:

```text
Permissions-Policy:
camera=(), microphone=(), geolocation=(), payment=(), usb=()

img-src:
'self' data: blob: https://cdn-icons-png.flaticon.com
```

Se conservan las demás directivas, cabeceras, reglas de caché y reescrituras. No se genera la configuración durante el build: Vercel recibe el archivo estático versionado.

### Recursos y orígenes

| Recurso | Configuración final |
| --- | --- |
| API | `connect-src 'self' https://backend-proyecto-etica.onrender.com`. Este origen ya estaba definido en esta rama. |
| Font Awesome | Paquete `@fortawesome/fontawesome-free` existente, importado desde `src/main.js` y compilado como assets locales. No se agrega CDN. |
| SweetAlert2 | Distribución ESM y CSS locales que ya utilizaba esta rama. Se mantiene `style-src 'self'`. |
| Avatares | Se permite el host concreto `https://cdn-icons-png.flaticon.com` en `img-src`. |
| Imágenes y fuentes propias | Se mantienen el mismo origen, `data:` y `blob:` según la directiva existente. |
| Supabase | No se identificó conexión directa del navegador. No se agrega un permiso de conexión a Supabase. |
| SRI | El `index.html` de esta rama no incluye CSS remoto ni atributos SRI; no se elimina ninguno. No se reintroduce la configuración CDN de otras ramas. |

`src/config/api.js` conserva su respaldo de desarrollo `http://localhost:3000/api`. Para el despliegue y la prueba de producción se debe definir `VITE_API_URL` con el origen permitido. No se abre la CSP de producción a localhost para compensar una variable de despliegue ausente.

### A10: normalización central de respuestas

`src/utils/erroresHttp.js` aporta un único tratamiento para ambos clientes Axios. `src/services.js` lo registra en `axios` y `api`, antes de que el arranque registre el interceptor de sesión. Un `WeakSet` impide duplicar el registro en la misma instancia.

No sustituye ni duplica el comportamiento de sesión. No agrega reintentos.

La normalización:

- Conserva el estado HTTP recibido.
- Sustituye mensajes de 500–599 por un mensaje genérico.
- Trata fallos de red sin inventar un estado HTTP.
- Entrega ambas convenciones de mensaje en los errores para los consumidores existentes.
- Garantiza que `errores` y `errors` sean arreglos seguros.
- Conserva validaciones y campos de negocio seguros, incluyendo información de bloqueo y tiempos.
- Filtra HTML, diagnósticos SQL y de proveedores, rutas internas y campos sensibles.
- No copia cuerpos, cabeceras, `request` ni la configuración completa de Axios al error público. Conserva únicamente la URL sin query necesaria para las reglas existentes de sesión.
- Conserva un `X-Request-Id` con formato UUID cuando el backend lo expone; no crea un registro paralelo ni envía telemetría.
- Mantiene las cancelaciones reconocibles por sus consumidores.
- Rechaza respuestas exitosas vacías, HTML o estructuras superiores no reconocidas, evitando que servicios las conviertan en éxito.
- Rechaza una respuesta 2xx que declara explícitamente `exito: false` o `success: false`, conservando su mensaje de negocio seguro.
- Deja pasar las respuestas exitosas válidas sin transformarlas, incluidos sus tokens, MFA, datos y estados 201/202. También admite 204 sin contenido.

Ejemplo del error que reciben los consumidores después de un 503:

```js
{
  response: {
    status: 503,
    data: {
      exito: false,
      success: false,
      mensaje: 'No se pudo completar la operación. Intenta nuevamente más tarde.',
      message: 'No se pudo completar la operación. Intenta nuevamente más tarde.',
      errores: ['No se pudo completar la operación. Intenta nuevamente más tarde.'],
      data: null
    }
  }
}
```

`ModalError.vue` convierte mensajes de cadena, arreglo u objeto en texto seguro mediante interpolación de Vue. No introduce HTML desde errores. Los `v-html` ya existentes de los componentes de iconos siguen usando el catálogo local de SVG; no se conectan a mensajes del servidor.

### Estados y operaciones

- Pagos: se corrige la variable del modal, se bloquea otro envío mientras hay una operación pendiente y se libera el estado en `finally`. Ante fallo se conserva el carrito y no se anuncia éxito. No hay reintento automático de inscripción o pago.
- Certificados: se usa `try/catch/finally`, se evita otro envío concurrente y un lote con `email_enviado: false` no se presenta como éxito total.
- Asistencia: se comprueba `resp.exito` antes de modificar los datos locales; se usa el modal de error existente del proyecto y se valida el arreglo del historial antes de recorrerlo.

No se modifican reglas académicas, importes, contratos de solicitudes, autenticación ni autorizaciones. El frontend sigue dependiendo de las comprobaciones y transacciones del servidor.

## 5. Archivos creados y modificados

| Archivo | Cambio |
| --- | --- |
| `vercel.json` | Ajuste de permisos y host de avatares; conservación de configuración existente. |
| `src/utils/erroresHttp.js` | Nuevo: normalización de errores y registro único por cliente. |
| `src/services.js` | Registro para los dos clientes Axios utilizados. |
| `src/modulos/seguridad/components/ModalError.vue` | Presentación segura como texto, sin cambiar el diseño del modal. |
| `src/modulos/pagos/components/Pagos.vue` | Corrección del mensaje, estado de proceso y control de clics concurrentes. |
| `src/modulos/docentes/views/NotasMateria.vue` | Liberación del estado de carga y tratamiento de lotes parciales. |
| `src/modulos/docentes/views/AsistenciaMateria.vue` | Rechazo de guardado aparente y aviso seguro de error. |
| `tests/cabeceras.test.mjs` | Nuevo: pruebas estáticas de cabeceras y recursos. |
| `tests/errores-http.test.mjs` | Nuevo: errores, Axios, cancelaciones y compatibilidad de sesión. |
| `tests/estados-componentes.test.mjs` | Nuevo: ejecución del script real de los componentes con Vue y servicios simulados. |
| `scripts/verificar-owasp-navegador.mjs` | Nuevo: servidor local con cabeceras y prueba real de Chrome mediante CDP. |
| `package.json` | Comandos de pruebas; sin nuevas dependencias. |
| `OWASP_FRONTEND_IMPLEMENTACION.md` | Este documento. |

## 6. Pruebas ejecutadas

### Pruebas automatizadas de configuración y lógica

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
```

Resultado real: **34 pruebas aprobadas, 0 fallos, 0 omitidas**.

Se verificaron: cabeceras, CSP y recursos, caché y reescrituras; errores 500/503/502/599; fallos de red; respuestas 200 vacías, HTML o malformadas; conservación de validaciones, códigos y bloqueo; arreglos de errores; respuestas exitosas, MFA, tokens y 202; cancelaciones; registro único; ausencia de reintentos; conservación de las reglas originales de cierre de sesión; carga y mensajes de éxito de pagos, certificados y asistencia.

Comprobacion adicional: 26 archivos JavaScript y MJS pasaron `node --check`. `git diff --check` no detecto errores de espacios tras la revision final.

Las pruebas de componentes usan `@vue/compiler-sfc` y Vue, ya disponibles en las dependencias actuales. Ejecutan los scripts reales con servicios simulados; no son un montaje visual de esos componentes en navegador.

### Build de producción

```powershell
$env:VITE_API_URL = 'https://backend-proyecto-etica.onrender.com/api'
npm.cmd run build
```

Resultado real: **compilación exitosa, 252 módulos transformados**. Vite informa un chunk JavaScript mayor de 500 kB; es una advertencia de tamaño y no impide compilar. No se cambió el empaquetado como parte de esta tarea.

### Chrome real, sin nuevas dependencias

Con Node.js 22 o posterior, Chrome instalado y el build anterior:

```powershell
$env:CHROME_EXECUTABLE_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm.cmd run test:owasp:browser
```

Resultado real: **6 comprobaciones aprobadas**:

1. La aplicación compilada inicia con las cabeceras de Vercel aplicadas por el servidor de prueba.
2. Las fuentes locales de Font Awesome cargan con la CSP estricta.
3. La CSP permite el avatar de Flaticon con una respuesta de imagen simulada.
4. El navegador bloquea un script inline insertado.
5. El login recibe un 503 simulado con diagnóstico técnico y formato de errores incorrecto: muestra un mensaje seguro, no crea sesión y libera el botón.
6. Chrome registra el rechazo de un iframe desde otro origen y el documento protegido no se carga dentro de él.

El script utiliza un perfil temporal exclusivo, cierra Chrome y elimina ese perfil. Intercepta las peticiones de API y de imagen: no autentica contra el backend, no envía credenciales reales ni comprueba la disponibilidad real de Flaticon.

Los primeros intentos de esta prueba permitieron corregir dos problemas del propio fixture: la respuesta de preflight CORS y la ausencia de un frame después de que Chrome lo elimina por bloqueo. La ejecución final completó los seis controles.

No se atribuyen las cabeceras al servidor `vite preview`. El script lee `vercel.json` y las aplica explícitamente al servir `dist`; la verificación del despliegue real sigue pendiente.

## 7. Demostración y verificaciones pendientes

Para comprobar el origen configurado de producción:

```powershell
$env:VITE_API_URL = 'https://backend-proyecto-etica.onrender.com/api'
npm.cmd test
```

La prueba de CSP contrasta el origen de esa variable si está presente. Si se cambia el backend de dominio, actualizar la directiva estática `connect-src` antes de desplegar. No se interpola una variable de entorno dentro de `vercel.json` ni se supone que Vercel releerá una configuración generada durante el build.

En el despliegue real, revisar en DevTools las cabeceras del documento y de un asset versionado, la carga de fuentes y avatares, las conexiones de API y los mensajes de error. Verificar manualmente los flujos autenticados de cada rol, MFA y recuperación con las cuentas de prueba autorizadas.

Limitaciones:

- Las pruebas no garantizan todos los flujos de negocio ni sustituyen una evaluación completa de seguridad.
- No se probó un inicio de sesión real, correo, pago, inscripción o mutación de datos contra el backend. Esos servicios se simularon.
- La validación central comprueba el contenedor superior de las respuestas. Los módulos siguen necesitando validar las estructuras específicas de sus datos; se añadieron comprobaciones donde se encontraron fallos concretos en notas y asistencia.
- El filtrado de errores es defensa adicional. El backend debe seguir evitando información sensible y aplicando sus autorizaciones, revocaciones y transacciones.
- El bloqueo de otro clic evita concurrencia dentro del componente mientras sigue montado. No aporta idempotencia entre pestañas, recargas o nuevos intentos posteriores; esa garantía corresponde al backend.
- Se conservan el HSTS con `includeSubDomains/preload`, CORS, CORP y COOP anteriores. Su adecuación definitiva depende del dominio y la infraestructura de producción; no se realizaron cambios en el alojamiento.
- Las restricciones de estilo y script ya estaban presentes. No se habilitaron `unsafe-inline`, `unsafe-eval` ni CDN para evitar problemas de compatibilidad.
- No se crearon manejadores globales que silencien excepciones y permitan continuar operaciones fallidas. Los estados corregidos se resuelven donde se ejecuta la operación.

## 8. Referencias oficiales

- [OWASP A02:2025 — Security Misconfiguration](https://top10.owasp.org/2025/A02_2025-Security_Misconfiguration/)
- [OWASP A10:2025 — Mishandling of Exceptional Conditions](https://top10.owasp.org/2025/A10_2025-Mishandling_of_Exceptional_Conditions/)
