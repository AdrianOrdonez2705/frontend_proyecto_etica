import axios from "axios";
import { API_URL } from "./config/api.js";
import { registrarInterceptorErrores } from './utils/erroresHttp.js';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

registrarInterceptorErrores(axios);
registrarInterceptorErrores(api);

export default api;
