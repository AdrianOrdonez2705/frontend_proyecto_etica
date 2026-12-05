// Chrome + CDP mediante WebSocket nativo de Node: sin dependencias adicionales.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(raiz, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(raiz, 'vercel.json'), 'utf8'));
const globales = config.headers.find(r => r.source === '/(.*)').headers;
const csp = globales.find(h => h.key === 'Content-Security-Policy').value;
const api = csp.match(/connect-src\s+'self'\s+(https:\/\/[^; ]+)/)?.[1];
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));

async function hasta(tarea, descripcion) {
  const limite = Date.now() + 15000;
  while (Date.now() < limite) {
    const resultado = await tarea();
    if (resultado) return resultado;
    await esperar(50);
  }
  throw new Error(`Tiempo agotado: ${descripcion}`);
}

async function escuchar(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function conectar(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let siguiente = 0;
  const pendientes = new Map();
  const eventos = new Map();
  ws.addEventListener('message', e => {
    const mensaje = JSON.parse(e.data);
    if (mensaje.id) {
      const pendiente = pendientes.get(mensaje.id);
      pendientes.delete(mensaje.id);
      if (pendiente) { clearTimeout(pendiente.timer); mensaje.error ? pendiente.reject(new Error(mensaje.error.message)) : pendiente.resolve(mensaje.result); }
    } else for (const fn of eventos.get(mensaje.method) || []) fn(mensaje.params);
  });
  return {
    enviar(method, params = {}) {
      const id = ++siguiente;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pendientes.delete(id); reject(new Error(`CDP sin respuesta: ${method}`)); }, 15000);
        pendientes.set(id, { resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(nombre, fn) { eventos.set(nombre, [...eventos.get(nombre) || [], fn]); },
    cerrar() { for (const p of pendientes.values()) { clearTimeout(p.timer); p.reject(new Error('Conexión cerrada')); } pendientes.clear(); ws.close(); },
  };
}

async function verificar() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'Primero genera el build del frontend');
  const chrome = process.env.CHROME_EXECUTABLE_PATH;
  assert.ok(chrome && fs.existsSync(chrome), 'Define CHROME_EXECUTABLE_PATH con la ruta de Chrome o Chromium');
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
  const servidor = http.createServer((req, res) => {
    for (const h of globales) res.setHeader(h.key, h.value);
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const regla = config.headers.find(r => r.source === (pathname.startsWith('/assets/') ? '/assets/(.*)' : '/((?!assets/).*)'));
    for (const h of regla?.headers || []) res.setHeader(h.key, h.value);
    const candidato = path.resolve(dist, '.' + pathname);
    if (!candidato.startsWith(dist + path.sep) && candidato !== dist) return res.writeHead(403).end();
    const archivo = fs.existsSync(candidato) && fs.statSync(candidato).isFile() ? candidato : path.join(dist, 'index.html');
    res.setHeader('Content-Type', tipos[path.extname(archivo)] || 'application/octet-stream');
    fs.createReadStream(archivo).pipe(res);
  });
  let atacante, chromeProceso, cdp;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'sixseven-chrome-'));
  try {
    const origen = await escuchar(servidor);
    atacante = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(`<iframe src="${origen}/"></iframe>`); });
    const origenAtacante = await escuchar(atacante);
    chromeProceso = spawn(chrome, ['--headless', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    let falloInicio;
    chromeProceso.on('error', err => { falloInicio = err; });
    const puerto = await hasta(() => {
      if (falloInicio) throw falloInicio;
      const archivo = path.join(perfil, 'DevToolsActivePort');
      return fs.existsSync(archivo) ? Number(fs.readFileSync(archivo, 'utf8').split('\n')[0]) : null;
    }, 'inicio de Chrome');
    const paginas = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
    cdp = await conectar(paginas.find(p => p.type === 'page').webSocketDebuggerUrl);
    const fallos = [];
    const excepciones = [];
    const logs = [];
    const bloqueosIframe = [];
    cdp.on('Log.entryAdded', e => { if (/frame-ancestors|X-Frame-Options/i.test(e.entry.text)) bloqueosIframe.push(e.entry.text); });
    cdp.on('Runtime.exceptionThrown', e => excepciones.push(e.exceptionDetails.text));
    cdp.on('Runtime.consoleAPICalled', e => logs.push(JSON.stringify(e.args)));
    cdp.on('Fetch.requestPaused', e => {
      const png = new URL(e.request.url).hostname === 'cdn-icons-png.flaticon.com';
      const preflight = e.request.method === 'OPTIONS';
      const body = preflight ? '' : png ? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=' : Buffer.from(JSON.stringify({ exito: false, mensaje: 'SELECT secreto FROM usuario; Supabase', errores: 'tipo-invalido' })).toString('base64');
      void cdp.enviar('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: preflight ? 204 : png ? 200 : 503, responseHeaders: [{ name: 'Content-Type', value: png ? 'image/png' : 'application/json' }, { name: 'Access-Control-Allow-Origin', value: origen }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' }, { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' }], body }).catch(err => fallos.push(err.message));
    });
    await cdp.enviar('Runtime.enable');
    await cdp.enviar('Log.enable');
    await cdp.enviar('Page.enable');
    await cdp.enviar('Fetch.enable', { patterns: [{ urlPattern: `${api}/*` }, { urlPattern: 'https://cdn-icons-png.flaticon.com/*' }] });
    async function evaluar(expression) {
      const resultado = await cdp.enviar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (resultado.exceptionDetails) throw new Error(resultado.exceptionDetails.text);
      return resultado.result.value;
    }
    await cdp.enviar('Page.navigate', { url: origen });
    await hasta(() => evaluar('!!document.querySelector(".login-card")'), 'carga del login');
    assert.deepEqual(excepciones, []);
    console.log('OK: build Vue inicia con las cabeceras de Vercel.');

    const fuentes = await evaluar(`(async()=>{await document.fonts.load('900 16px "Font Awesome 6 Free"');return document.fonts.check('900 16px "Font Awesome 6 Free"');})()`);
    assert.equal(fuentes, true);
    console.log('OK: las fuentes locales de Font Awesome cargan con la CSP estricta.');

    const avatar = await evaluar(`new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src='https://cdn-icons-png.flaticon.com/512/149/149071.png';document.body.append(img);})`);
    assert.equal(avatar, true);
    console.log('OK: avatar permitido por CSP (respuesta de imagen simulada).');

    await evaluar(`window.__violaciones=[];document.addEventListener('securitypolicyviolation',e=>window.__violaciones.push(e.effectiveDirective));const script=document.createElement('script');script.textContent='window.__inyeccion=true';document.body.append(script);`);
    await hasta(() => evaluar('window.__violaciones.some(d=>d.startsWith("script-src"))'), 'bloqueo del script inline');
    assert.equal(await evaluar('window.__inyeccion === undefined'), true);
    console.log('OK: scripts inline bloqueados por el navegador.');

    await evaluar(`for(const input of document.querySelectorAll('form input')){input.value=input.type==='password'?'password-fixture':'usuario.fixture';input.dispatchEvent(new Event('input',{bubbles:true}));}document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));`);
    await hasta(() => evaluar('!!document.querySelector(".error") && !document.querySelector("button[type=submit]").disabled'), 'respuesta segura de login');
    const mensaje = await evaluar('document.querySelector(".error").textContent');
    assert.ok(!/SELECT|Supabase|secreto|tipo-invalido/.test(mensaje));
    assert.ok(mensaje.includes('No se pudo completar'));
    assert.equal(await evaluar('localStorage.getItem("token")'), null);
    assert.ok(!logs.some(l => /password-fixture|SELECT secreto/.test(l)));
    assert.deepEqual(excepciones, []);
    console.log('OK: 503 de login oculto, sin sesión creada ni estado de carga atascado.');

    await cdp.enviar('Page.navigate', { url: origenAtacante });
    await hasta(() => bloqueosIframe.length > 0, 'rechazo de iframe registrado por Chrome');
    const arbol = await cdp.enviar('Page.getFrameTree');
    assert.ok(!(arbol.frameTree.childFrames || []).some(f => f.frame.url.startsWith(origen + '/')));
    assert.deepEqual(fallos, []);
    console.log('OK: iframe de otro origen bloqueado.');
  } finally {
    if (cdp) { await cdp.enviar('Browser.close').catch(() => {}); cdp.cerrar(); }
    if (chromeProceso && chromeProceso.exitCode === null) chromeProceso.kill();
    for (const server of [servidor, atacante]) if (server?.listening) await new Promise(resolve => server.close(resolve));
    // El perfil es temporal y exclusivo de esta ejecución; nunca es el perfil del usuario.
    if (path.resolve(perfil).startsWith(path.resolve(os.tmpdir()) + path.sep + 'sixseven-chrome-')) {
      await esperar(200);
      fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

verificar().catch(error => { console.error(error.message); process.exitCode = 1; });
