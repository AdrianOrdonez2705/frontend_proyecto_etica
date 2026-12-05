import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(readFileSync(path.join(raiz, 'vercel.json'), 'utf8'));
const headers = Object.fromEntries(config.headers.find(r => r.source === '/(.*)').headers.map(h => [h.key.toLowerCase(), h.value]));
const csp = Object.fromEntries(headers['content-security-policy'].split(';').filter(v => v.trim()).map(v => { const [nombre, ...fuentes] = v.trim().split(/\s+/); return [nombre, fuentes]; }));

test('conserva las cabeceras que ya protegían MIME, referencias, HTTPS e iframes', () => {
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['strict-transport-security'], /max-age=63072000/);
  assert.deepEqual(csp['frame-ancestors'], ["'none'"]);
  assert.deepEqual(csp['object-src'], ["'none'"]);
});

test('conserva scripts y estilos locales sin inline, eval ni comodines', () => {
  assert.deepEqual(csp['script-src'], ["'self'"]);
  assert.deepEqual(csp['style-src'], ["'self'"]);
  assert.ok(!headers['content-security-policy'].includes('*'));
  const html = readFileSync(path.join(raiz, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /cdnjs\.cloudflare\.com/);
  const main = readFileSync(path.join(raiz, 'src/main.js'), 'utf8');
  assert.match(main, /@fortawesome\/fontawesome-free\/css\/all.min.css/);
  assert.match(main, /sweetalert2\/dist\/sweetalert2.min.css/);
});

test('permite los avatares externos que usan los componentes', () => {
  const fuentes = csp['img-src'];
  assert.ok(fuentes.includes('https://cdn-icons-png.flaticon.com'));
  for (const modulo of ['admin', 'docentes', 'estudiantes', 'seguridad']) {
    const contenido = readFileSync(path.join(raiz, `src/modulos/${modulo}/components/Sidebar.vue`), 'utf8');
    for (const [, url] of contenido.matchAll(/src="(https:\/\/[^\"]+)"/g)) assert.ok(fuentes.includes(new URL(url).origin));
  }
  for (const origen of ["'self'", 'data:', 'blob:']) assert.ok(fuentes.includes(origen));
});

test('limita las conexiones al backend exacto y conserva los assets locales', () => {
  assert.deepEqual(csp['connect-src'], ["'self'", 'https://backend-proyecto-etica.onrender.com']);
  assert.ok(!headers['content-security-policy'].includes('supabase'));
  if (process.env.VITE_API_URL) {
    const raw = process.env.VITE_API_URL.trim().replace(/^["']|["']$/g, '');
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    assert.ok(csp['connect-src'].includes(url.origin), 'VITE_API_URL requiere actualizar connect-src con su origen exacto antes de desplegar');
  }
});

test('mantiene caché de assets versionados y no almacena las páginas', () => {
  const assets = config.headers.find(r => r.source === '/assets/(.*)');
  const paginas = config.headers.find(r => r.source === '/((?!assets/).*)');
  assert.ok(assets.headers.some(h => h.key === 'Cache-Control' && h.value === 'public, max-age=31536000, immutable'));
  assert.ok(paginas.headers.some(h => h.key === 'Cache-Control' && h.value.includes('no-store')));
  assert.ok(!config.headers[0].headers.some(h => h.key === 'Cache-Control'));
});

test('restringe permisos innecesarios y conserva la reescritura SPA', () => {
  for (const capacidad of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) assert.ok(headers['permissions-policy'].includes(`${capacidad}=()`));
  assert.ok(config.rewrites.some(r => r.source === '/(.*)' && r.destination === '/index.html'));
});
