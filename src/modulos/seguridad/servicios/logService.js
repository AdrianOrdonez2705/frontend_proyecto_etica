import axios from 'axios';
import { API_URL } from '@/config/api.js';
import { puedeConsultarLogs } from './AuthServicio';
const opciones = (signal) => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }, signal, timeout: 8000 });
function fallo(error) {
  if ([401, 403].includes(error.response?.status)) puedeConsultarLogs.value = false;
  throw error;
}
export async function listarLogs(filtros, signal) {
  try {
    const { data } = await axios.get(`${API_URL}/logs`, { ...opciones(signal), params: filtros });
    return data.data;
  } catch (error) { return fallo(error); }
}
export async function obtenerLog(id, signal) {
  try {
    const { data } = await axios.get(`${API_URL}/logs/${encodeURIComponent(id)}`, opciones(signal));
    return data.data;
  } catch (error) { return fallo(error); }
}
