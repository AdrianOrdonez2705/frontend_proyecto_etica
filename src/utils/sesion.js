// Cierre de sesión local uniforme (mediación completa en el cliente).
export function cerrarSesionLocal() {
  try {
    localStorage.clear();
  } catch {
    // El almacenamiento puede no estar disponible; igual se redirige.
  }
  if (window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

// Rutas de /auth que responden 401 por motivos que no son de sesión
// (credenciales, desafío MFA, contraseña actual incorrecta, token de cambio o de recuperación).
const RUTAS_401_SIN_CIERRE = [
  "/auth/login",
  "/auth/verificar-codigo",
  "/auth/reenviar-codigo",
  "/auth/recuperar-contrasenia",
  "/auth/restablecer-contrasenia",
  "/auth/cambiar-contrasenia",
  "/auth/cambiar-contrasenia-vencida",
];

export function debeCerrarSesion(error) {
  if (error?.response?.status !== 401) return false;
  const url = String(error.config?.url || "");
  return !RUTAS_401_SIN_CIERRE.some((ruta) => url.includes(ruta));
}

export function registrarInterceptorSesion(instancia) {
  instancia.interceptors.response.use(
    (respuesta) => respuesta,
    (error) => {
      if (debeCerrarSesion(error)) cerrarSesionLocal();
      return Promise.reject(error);
    },
  );
}
