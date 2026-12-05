import { createApp } from "vue";
import axios from "axios";
import api from "./services";
import { registrarInterceptorSesion } from "./utils/sesion";
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import App from "./App.vue";
import router from "./router";
// Estilos servidos desde el propio origen (sin CDN externo ni <style> inyectados),
// requisito para la CSP estricta `style-src 'self'` definida en vercel.json.
import "@fortawesome/fontawesome-free/css/all.min.css";
import "sweetalert2/dist/sweetalert2.min.css";
import "./style.css";

// Ante un 401 de sesión (token vencido, revocado o usuario desactivado) se cierra la sesión local.
registrarInterceptorSesion(axios);
registrarInterceptorSesion(api);

const app = createApp(App);

const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);
app.use(router);
app.use(pinia);

app.mount("#app");
