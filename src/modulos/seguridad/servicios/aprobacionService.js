import api from "../../../services";

const headers = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

export const listarSolicitudes = async (estado = "PENDIENTE") => {
  const response = await api.get("/aprobaciones", {
    params: { estado },
    headers: headers(),
  });
  return response.data;
};

export const aprobarSolicitud = async (id) => {
  const response = await api.post(`/aprobaciones/${encodeURIComponent(id)}/aprobar`, {}, { headers: headers() });
  return response.data;
};

export const rechazarSolicitud = async (id) => {
  const response = await api.post(`/aprobaciones/${encodeURIComponent(id)}/rechazar`, {}, { headers: headers() });
  return response.data;
};
