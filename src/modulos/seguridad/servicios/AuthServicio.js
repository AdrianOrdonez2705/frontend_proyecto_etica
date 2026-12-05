import axios from "axios";
import { ref } from 'vue';
import { API_URL } from "@/config/api.js";
import { cerrarSesionLocal } from "@/utils/sesion";

const getApiUrl = () => `${API_URL}/auth`;

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
});

export const puedeConsultarLogs = ref(false);
export async function consultarCapacidadLogs() {
  const token = localStorage.getItem('token');
  puedeConsultarLogs.value = false;
  if (!token) return false;
  try {
    const { data } = await axios.get(`${getApiUrl()}/verificar`, { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 });
    if (localStorage.getItem('token') !== token) return false;
    puedeConsultarLogs.value = data.exito === true && data.data?.puede_consultar_logs === true;
    return puedeConsultarLogs.value;
  } catch { return false; }
}

// Revalida la sesión contra el backend una vez por carga de la aplicación.
let sesionValidadaEnCarga = false;
export async function validarSesionUnaVez() {
  if (sesionValidadaEnCarga) return true;
  const token = localStorage.getItem("token");
  if (!token) return false;
  try {
    const { data } = await axios.get(`${getApiUrl()}/verificar`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 5000,
    });
    sesionValidadaEnCarga = true;
    puedeConsultarLogs.value = data.exito === true && data.data?.puede_consultar_logs === true;
    return true;
  } catch (error) {
    if (error.response?.status === 401) {
      cerrarSesionLocal();
      return false;
    }
    // Sin conexión: no se bloquea la navegación; el backend valida cada solicitud.
    return true;
  }
}

export function tienePermiso(codigo) {
  try {
    const permisos = JSON.parse(localStorage.getItem("permisos") || "[]");
    return Array.isArray(permisos) && permisos.includes(codigo);
  } catch (error) {
    return false;
  }
}

export function guardarSesion(data) {
  puedeConsultarLogs.value = false;
  localStorage.removeItem("token_cambio_contrasenia");
  localStorage.setItem("token", data.token);
  localStorage.setItem("login_id", data.usuario.login_id || "");
  localStorage.setItem("nombre", data.usuario.nombre_completo || data.usuario.nombre);
  localStorage.setItem("ci", data.usuario.ci);
  localStorage.setItem("rol", data.usuario.rol.nombre);
  localStorage.setItem("permisos", JSON.stringify(data.usuario.permisos || []));
}

export default {
  login(login_id, password) {
    return axios.post(`${getApiUrl()}/login`, {
      login_id,
      password,
    });
  },

  verificarCodigo(desafio_id, codigo) {
    return axios.post(`${getApiUrl()}/verificar-codigo`, {
      desafio_id,
      codigo,
    });
  },

  reenviarCodigo(desafio_id) {
    return axios.post(`${getApiUrl()}/reenviar-codigo`, {
      desafio_id,
    });
  },

  cambiarContrasenia(actual, nueva) {
    return axios.post(
      `${getApiUrl()}/cambiar-contrasenia`,
      { actual, nueva },
      { headers: authHeaders() },
    );
  },

  cambiarContraseniaVencida(nueva) {
    return axios.post(
      `${getApiUrl()}/cambiar-contrasenia-vencida`,
      { nueva },
      {
        headers: {
          Authorization: `Bearer ${
            localStorage.getItem("token_cambio_contrasenia") || ""
          }`,
        },
      },
    );
  },

  estadoContrasenia() {
    return axios.get(`${getApiUrl()}/estado-contrasenia`, {
      headers: authHeaders(),
    });
  },

  verificarToken(token) {
    return axios.get(`${getApiUrl()}/verificar`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  },

  obtenerPermisos() {
    return axios.get(`${getApiUrl()}/permisos`, { headers: authHeaders() });
  },

  solicitarRecuperacion(identificador) {
    return axios.post(`${getApiUrl()}/recuperar-contrasenia`, {
      identificador,
    });
  },

  verificarTokenRecuperacion(token) {
    // El token viaja en el cuerpo (POST), nunca en la URL (CWE-598).
    return axios.post(`${getApiUrl()}/recuperar-contrasenia/verificar`, {
      token,
    });
  },

  restablecerContrasenia(token, nueva) {
    return axios.post(`${getApiUrl()}/restablecer-contrasenia`, {
      token,
      nueva,
    });
  },

  logout() {
    return axios.post(`${getApiUrl()}/logout`, {}, { headers: authHeaders() });
  },
};
