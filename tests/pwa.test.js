/* Testes do PWA: manifesto, ícones e lista de arquivos guardados para uso offline. Rodar com: npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f));
const man = JSON.parse(ler('manifest.webmanifest'));
const tamanhoPng = f => { const b = ler(f); assert.equal(b.toString('ascii', 1, 4), 'PNG', f); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

test('manifesto tem o necessário para instalar', () => {
  for (const k of ['id', 'name', 'short_name', 'start_url', 'scope', 'display', 'theme_color', 'background_color', 'lang']) assert.ok(man[k], k);
  assert.equal(man.display, 'standalone');
  assert.equal(man.lang, 'pt-BR');
  // caminhos relativos: o app funciona em https://usuario.github.io/precificador-servicos/ e em qualquer outra pasta
  for (const k of ['id', 'start_url', 'scope']) assert.ok(!man[k].startsWith('/') && !/^https?:/.test(man[k]), k);
  const propositos = man.icons.map(i => i.purpose || 'any');
  assert.ok(propositos.includes('any') && propositos.includes('maskable'));
  assert.ok(man.icons.some(i => i.sizes === '512x512' && (i.purpose || 'any') === 'any'));
  assert.ok(man.icons.some(i => i.sizes === '192x192'));
});

test('ícones, atalhos e capturas existem e têm o tamanho declarado', () => {
  const imgs = [...man.icons, ...man.screenshots, ...man.shortcuts.flatMap(s => s.icons || [])];
  for (const i of imgs) assert.equal(tamanhoPng(i.src), i.sizes, i.src);
  assert.equal(tamanhoPng('apple-touch-icon.png'), '180x180');
  assert.ok(man.screenshots.some(s => s.form_factor === 'wide') && man.screenshots.some(s => s.form_factor === 'narrow'));
  for (const s of man.shortcuts) assert.ok(s.url.startsWith('./'), s.url);
});

test('index.html liga manifesto, ícone do iPhone e scripts que o service worker guarda', () => {
  const html = ler('index.html').toString();
  for (const t of ['rel="manifest"', 'rel="apple-touch-icon" href="apple-touch-icon.png"', 'apple-mobile-web-app-capable', 'viewport-fit=cover', 'name="theme-color"'])
    assert.ok(html.includes(t), t);
  const sw = ler('sw.js').toString();
  const lista = eval(sw.match(/const ARQUIVOS = (\[[\s\S]*?\]);/)[1]);
  for (const f of lista) if (f !== './') assert.ok(fs.existsSync(path.join(RAIZ, f)), 'falta ' + f);
  for (const m of html.matchAll(/(?:src|href)="([^":#]+\.(?:js|css|png|webmanifest))"/g)) assert.ok(lista.includes(m[1]), 'sw.js não guarda ' + m[1]);
  for (const i of man.icons) assert.ok(lista.includes(i.src), 'sw.js não guarda ' + i.src);
  assert.match(sw.match(/const VERSAO = '([^']+)'/)[1], /^precificador-\d{4}-\d{2}-\d{2}[a-z]$/);
});
