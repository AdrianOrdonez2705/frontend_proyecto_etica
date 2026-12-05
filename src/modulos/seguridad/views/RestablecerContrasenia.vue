<template>
  <div class="restablecer-container">
    <div class="restablecer-card">
      <h2>Nueva contraseña</h2>

      <div v-if="estado === 'verificando'" class="estado">
        <p>Verificando el enlace...</p>
      </div>

      <div v-else-if="estado === 'invalido'" class="estado">
        <p class="error">El enlace es inválido o expiró.</p>
        <p class="volver">
          <router-link to="/recuperar-contrasenia"
            >Solicitar un nuevo enlace</router-link
          >
        </p>
      </div>

      <div v-else-if="estado === 'listo'" class="estado">
        <p class="mensaje">Contraseña restablecida exitosamente.</p>
        <p class="volver">
          <router-link to="/login">Volver al inicio de sesión</router-link>
        </p>
      </div>

      <form v-else @submit.prevent="guardar">
        <div class="form-group">
          <CampoContrasenia
            v-model="nueva"
            label="Nueva contraseña"
            autocomplete="new-password"
            mostrar-requisitos
            :politica="politica"
          />
        </div>

        <div class="form-group">
          <CampoContrasenia
            v-model="confirmar"
            label="Confirmar contraseña"
            autocomplete="new-password"
          />
          <p v-if="noCoinciden" class="error-campo" role="alert">
            Las contraseñas no coinciden
          </p>
        </div>

        <div class="form-actions">
          <button type="submit" :disabled="cargando || !puedeEnviar">
            {{ cargando ? "Guardando..." : "Restablecer contraseña" }}
          </button>
        </div>

        <p v-if="error" class="error">{{ error }}</p>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import CampoContrasenia from "../components/CampoContrasenia.vue";
import {
  POLITICA_POR_DEFECTO,
  obtenerPolitica,
  validarContrasenia,
  cumplePolitica,
} from "@/utils/politicaContrasenia";
import { useRoute, useRouter } from "vue-router";
import authService from "../servicios/AuthServicio";

const route = useRoute();
const router = useRouter();
const estado = ref("verificando"); // "verificando" | "invalido" | "formulario" | "listo"
const token = ref("");
const nueva = ref("");
const confirmar = ref("");
const error = ref("");
const cargando = ref(false);
const politica = ref(POLITICA_POR_DEFECTO);

const noCoinciden = computed(
  () => confirmar.value !== "" && nueva.value !== confirmar.value,
);
const puedeEnviar = computed(
  () => cumplePolitica(nueva.value, politica.value) && nueva.value === confirmar.value,
);

async function verificarEnlace() {
  // El enlace del correo trae el token en el fragmento (#token=...), que el
  // navegador nunca envía a servidores ni a la cabecera Referer. Se acepta
  // ?token= solo por compatibilidad con enlaces emitidos antes del cambio.
  const fragmento = new URLSearchParams(String(route.hash || "").replace(/^#/, ""));
  token.value = String(fragmento.get("token") || route.query.token || "");

  // Se quita el token de la barra de direcciones y del historial de inmediato.
  if (route.hash || route.query.token) {
    router.replace({ path: route.path });
  }

  if (!token.value) {
    estado.value = "invalido";
    return;
  }

  try {
    const response = await authService.verificarTokenRecuperacion(
      token.value,
    );
    estado.value = response.data?.data?.valido ? "formulario" : "invalido";
  } catch (err) {
    estado.value = "invalido";
  }
}

async function guardar() {
  error.value = "";

  if (nueva.value !== confirmar.value) {
    error.value = "La confirmación no coincide";
    return;
  }

  const pendientes = validarContrasenia(nueva.value, politica.value).filter((r) => !r.cumple);
  if (pendientes.length > 0) {
    error.value = "Falta: " + pendientes.map((r) => r.regla.toLowerCase()).join(", ");
    return;
  }

  cargando.value = true;
  try {
    const response = await authService.restablecerContrasenia(
      token.value,
      nueva.value,
    );

    if (response.data?.exito) {
      estado.value = "listo";
      nueva.value = "";
      confirmar.value = "";
      router.replace({ path: "/restablecer-contrasenia" });
    } else {
      error.value = response.data?.mensaje || "No se pudo restablecer";
    }
  } catch (err) {
    const datos = err.response?.data;
    error.value =
      (datos?.errores && datos.errores.join(". ")) ||
      datos?.mensaje ||
      "Error de conexión con el servidor";
  } finally {
    cargando.value = false;
  }
}

onMounted(() => {
  obtenerPolitica().then((valor) => (politica.value = valor));
  verificarEnlace();
});
</script>

<style scoped>
.recuperacion-container,
.restablecer-container,
.cambio-container {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: var(--color-bg);
  padding: var(--space-8) var(--space-4);
}

.recuperacion-card,
.restablecer-card,
.cambio-card {
  width: 100%;
  max-width: 440px;
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  padding: var(--space-8);
  box-shadow: var(--shadow-sm);
}

.recuperacion-card h2,
.restablecer-card h2,
.cambio-card h2 {
  margin: 0 0 var(--space-2) 0;
  font-size: var(--text-h1);
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--color-text);
}

.descripcion,
.aviso {
  margin-bottom: var(--space-6);
  font-size: var(--text-sm);
  line-height: 1.6;
  color: var(--color-text-muted);
}

.estado {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.form-group {
  margin-bottom: var(--space-4);
}

label {
  display: block;
  margin-bottom: 6px;
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text-secondary);
}

input {
  width: 100%;
  height: 40px;
  padding: 0 var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  font-size: var(--text-body);
  color: var(--color-text);
  box-shadow: var(--shadow-xs);
  transition: border-color var(--transition), box-shadow var(--transition);
}

input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring);
}

input:disabled {
  background: var(--color-surface-muted);
  color: var(--color-text-muted);
}

.politica {
  margin: var(--space-2) 0 var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--text-xs);
  line-height: 1.6;
  color: var(--color-text-muted);
}

.form-actions {
  display: flex;
  margin-top: var(--space-6);
}

button {
  width: 100%;
  min-height: 40px;
  padding: 0 var(--space-4);
  background: var(--color-primary);
  color: var(--color-text-inverse);
  border: none;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--transition), opacity var(--transition);
}

button:hover:not(:disabled) {
  background: var(--color-primary-hover);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.mensaje,
.error {
  margin-top: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  line-height: 1.5;
}

.mensaje {
  background: var(--color-success-soft);
  border-color: var(--color-success-border);
  color: var(--color-success);
}

.error {
  background: var(--color-danger-soft);
  border-color: var(--color-danger-border);
  color: var(--color-danger);
}

.estado .mensaje,
.estado .error {
  margin-top: 0;
}

.volver {
  margin-top: var(--space-6);
  text-align: center;
  font-size: var(--text-sm);
}

.estado .volver {
  margin-top: var(--space-2);
}

.volver a {
  color: var(--color-primary);
  font-weight: 600;
  text-decoration: none;
}

.volver a:hover {
  text-decoration: underline;
}

@media (max-width: 768px) {
  .recuperacion-container,
  .restablecer-container,
  .cambio-container {
    align-items: flex-start;
    padding: var(--space-6) var(--space-4);
  }

  .recuperacion-card,
  .restablecer-card,
  .cambio-card {
    padding: var(--space-6) var(--space-5);
  }
}

.error-campo {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-danger);
}
</style>
