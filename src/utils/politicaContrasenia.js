import axios from "axios";
import { API_URL } from "@/config/api.js";

// Valores de respaldo si el backend no responde. La fuente de verdad es
// GET /api/auth/politica-contrasenia (backend/src/utils/password.js).
export const POLITICA_POR_DEFECTO = Object.freeze({
  longitud_minima: 14,
  especiales: "!@#$%^&*",
});

let politicaEnCache = null;

export async function obtenerPolitica() {
  if (politicaEnCache) return politicaEnCache;
  try {
    const { data } = await axios.get(`${API_URL}/auth/politica-contrasenia`, { timeout: 5000 });
    const longitud = Number(data?.data?.longitud_minima);
    const especiales = data?.data?.especiales;
    if (data?.exito && Number.isInteger(longitud) && longitud > 0 && typeof especiales === "string" && especiales) {
      politicaEnCache = { longitud_minima: longitud, especiales };
      return politicaEnCache;
    }
  } catch {
    // Se usa la política por defecto.
  }
  return POLITICA_POR_DEFECTO;
}

/**
 * Evalúa la contraseña contra la política y devuelve cada regla con su estado.
 * @returns {{ regla: string, cumple: boolean }[]}
 */
export function validarContrasenia(valor, politica = POLITICA_POR_DEFECTO) {
  const texto = typeof valor === "string" ? valor : "";
  const longitud = politica?.longitud_minima ?? POLITICA_POR_DEFECTO.longitud_minima;
  const especiales = politica?.especiales ?? POLITICA_POR_DEFECTO.especiales;

  return [
    { regla: `Al menos ${longitud} caracteres`, cumple: texto.length >= longitud },
    { regla: "Una letra mayúscula", cumple: /[A-Z]/.test(texto) },
    { regla: "Una letra minúscula", cumple: /[a-z]/.test(texto) },
    { regla: "Un número", cumple: /[0-9]/.test(texto) },
    {
      regla: `Un carácter especial (${especiales})`,
      cumple: [...texto].some((caracter) => especiales.includes(caracter)),
    },
  ];
}

export function cumplePolitica(valor, politica) {
  return validarContrasenia(valor, politica).every((r) => r.cumple);
}
