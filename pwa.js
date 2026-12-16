/* PWA: convite para instalar, instruções por aparelho, funcionamento offline e aviso de versão nova. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const ua = navigator.userAgent || '';
  const KEY_CONVITE = 'precificador.conviteInstalar';
  const DIAS_SEM_CONVITE = 30;

  // ---------- onde o app está rodando ----------
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const samsung = /SamsungBrowser/i.test(ua);
  const firefox = /Firefox|FxiOS/i.test(ua);
  const edge = /Edg(e|A|iOS)?\//i.test(ua);
  const chromeIos = /CriOS/i.test(ua);
  const appInterno = /FBAN|FBAV|Instagram|Line\/|WhatsApp|; wv\)|LinkedInApp|TikTok/i.test(ua); // navegador dentro de outro app
  const safariMac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua);
  const celular = ios || android;
  const instalado = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches ||
    matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;

  // ---------- aviso rápido (mesma caixa usada por app.js) ----------
  function toast(msg, acao, fixo) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h);
    if (acao) { const b = document.createElement('button'); b.type = 'button'; b.textContent = acao.texto; b.onclick = acao.fn; t.append(' ', b); }
    if (!acao && !fixo) toast.h = setTimeout(() => { t.hidden = true; }, 3500);
  }

  // ---------- instruções passo a passo ----------
  const SVG_COMPART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const sym = (txt, nome) => `<span class="sym" role="img" aria-label="${nome}">${txt}</span>`;
  const COMPART = sym(SVG_COMPART, 'Compartilhar');
  const GUIAS = {
    iosSafari: { onde: 'iPhone ou iPad, no Safari', passos: [
      `Toque no botão Compartilhar ${COMPART} na barra do Safari (embaixo no iPhone, em cima no iPad). Se não aparecer, toque antes em ${sym('⋯', 'Mais')}.`,
      'Role a lista e toque em <b>Adicionar à Tela de Início</b>.',
      'Se aparecer a opção <b>Abrir como app da Web</b>, deixe ligada. Toque em <b>Adicionar</b>.',
      'Abra o Precificador pelo ícone novo na tela de início.'] },
    iosOutro: { onde: 'iPhone ou iPad, no Chrome, Edge ou Firefox', passos: [
      `Toque no botão Compartilhar ${COMPART} (no Chrome fica na barra de endereço; no Firefox e no Edge, dentro do menu ${sym('☰', 'Menu')} ou ${sym('⋯', 'Mais')}).`,
      'Toque em <b>Adicionar à Tela de Início</b>. Se a opção não existir, abra este endereço no Safari e siga as instruções de lá.',
      'Toque em <b>Adicionar</b> e abra o Precificador pelo ícone novo.'] },
    androidChrome: { onde: 'Android, no Chrome ou Edge', passos: [
      `Toque no menu ${sym('⋮', 'Menu')} no canto superior direito (no Edge, ${sym('⋯', 'Mais')} embaixo).`,
      'Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.',
      'Confirme em <b>Instalar</b>. O ícone aparece na tela inicial e na gaveta de apps.'] },
    samsung: { onde: 'Samsung Internet', passos: [
      `Se aparecer o ícone de instalar ${sym('⤓', 'Instalar')} na barra de endereço, toque nele. Senão, toque no menu ${sym('☰', 'Menu')} embaixo, à direita.`,
      'Toque em <b>Adicionar página a</b> e depois em <b>Tela inicial</b> (em versões novas, direto em <b>Adicionar à tela inicial</b>).',
      'Confirme em <b>Adicionar</b>.'] },
    firefoxAndroid: { onde: 'Android, no Firefox', passos: [
      `Toque no menu ${sym('⋮', 'Menu')}.`,
      'Toque em <b>Instalar</b> ou <b>Adicionar à tela inicial</b> (pode estar dentro de <b>Mais</b>).',
      'Confirme em <b>Adicionar</b>.'] },
    desktop: { onde: 'Computador, no Chrome ou Edge', passos: [
      `Clique no ícone de instalar ${sym('⤓', 'Instalar')} no fim da barra de endereço.`,
      `Se ele não aparecer: no Chrome, menu ${sym('⋮', 'Menu')} › <b>Transmitir, salvar e compartilhar</b> › <b>Instalar página como app</b>; no Edge, menu ${sym('⋯', 'Mais')} › <b>Aplicativos</b> › <b>Instalar este site como um aplicativo</b>.`,
      'O Precificador abre em janela própria e ganha atalho no menu Iniciar ou no Dock.'] },
    safariMac: { onde: 'Mac, no Safari', passos: [
      'No menu do Safari, clique em <b>Arquivo</b> › <b>Adicionar ao Dock</b>.',
      'Clique em <b>Adicionar</b>. O Precificador abre em janela própria pelo Dock.'] },
    firefoxDesktop: { onde: 'Computador, no Firefox', passos: [
      'O Firefox no computador ainda não instala apps da web na maioria dos sistemas. Abra este endereço no Chrome ou no Edge e clique no ícone de instalar na barra de endereço.',
      'Ou guarde nos favoritos: o app funciona normalmente pelo navegador e também sem internet.'] },
    appInterno: { onde: 'Navegador dentro de outro app', passos: [
      `Você abriu o link dentro de outro app (WhatsApp, Instagram ou similar), que não permite instalar. Toque em ${sym('⋮', 'Menu')} ou ${sym('⋯', 'Mais')} e escolha <b>Abrir no navegador</b> (ou no Safari, no iPhone).`,
      'No navegador, toque em <b>Instalar app</b> no topo do Precificador e siga os passos.'] }
  };
  function guiaAtual() {
    if (appInterno) return 'appInterno';
    if (ios) return (chromeIos || firefox || edge || /OPiOS|GSA\//.test(ua)) ? 'iosOutro' : 'iosSafari';
    if (android) return samsung ? 'samsung' : firefox ? 'firefoxAndroid' : 'androidChrome';
    if (safariMac) return 'safariMac';
    if (firefox) return 'firefoxDesktop';
    return 'desktop';
  }
  const passosHtml = g => g.passos.map(p => `<li>${p}</li>`).join('');

  const dlg = $('#dlg-instalar');
  function abrirInstrucoes() {
    const id = guiaAtual(), g = GUIAS[id];
    $('#dlg-instalar-onde').textContent = 'Passos para: ' + g.onde;
    $('#dlg-instalar-passos').innerHTML = passosHtml(g);
    $('#dlg-instalar-outros').innerHTML = ['iosSafari', 'androidChrome', 'samsung', 'firefoxAndroid', 'desktop', 'safariMac']
      .filter(k => k !== id).map(k => `<p><b>${GUIAS[k].onde}:</b> ${GUIAS[k].passos.slice(0, 2).join(' ')}</p>`).join('');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  const fecharDlg = () => { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); };
  $('#dlg-instalar-ok').onclick = fecharDlg;
  dlg.addEventListener('click', e => { if (e.target === dlg) fecharDlg(); });

  // ---------- botão e convite ----------
  let pedido = null; // evento beforeinstallprompt guardado (Chrome, Edge, Samsung, Opera)
  const btn = $('#btn-instalar'), convite = $('#instalar-convite'), aviso = $('#aviso-legal');
  const conviteDispensado = () => {
    try { const t = Number(localStorage.getItem(KEY_CONVITE)); return t && (Date.now() - t) < DIAS_SEM_CONVITE * 864e5; } catch (e) { return false; }
  };
  function atualizarUI() {
    const ja = instalado();
    btn.hidden = ja;
    // O convite aparece no celular (ou quando o navegador oferece instalação), depois do aviso legal e se não foi dispensado.
    convite.hidden = ja || conviteDispensado() || !(celular || pedido) || (aviso && !aviso.hidden);
  }
  async function instalar() {
    if (pedido) {
      const p = pedido; pedido = null;
      try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') { convite.hidden = true; return; } } catch (e) { abrirInstrucoes(); return; }
      atualizarUI(); return;
    }
    abrirInstrucoes();
  }
  btn.onclick = instalar;
  $('#convite-instalar').onclick = instalar;
  $('#convite-depois').onclick = () => { try { localStorage.setItem(KEY_CONVITE, String(Date.now())); } catch (e) { /* ignora */ } convite.hidden = true; };
  if (aviso) $('#aviso-ok').addEventListener('click', () => setTimeout(atualizarUI, 0));

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedido = e; atualizarUI(); });
  window.addEventListener('appinstalled', () => {
    pedido = null; convite.hidden = true; btn.hidden = true; fecharDlg();
    toast('Precificador instalado. Abra pelo ícone na tela inicial.');
  });
  try { matchMedia('(display-mode: standalone)').addEventListener('change', atualizarUI); } catch (e) { /* navegador antigo */ }
  atualizarUI();

  // Pede ao navegador para não apagar os dados salvos quando faltar espaço.
  if (navigator.storage && navigator.storage.persist && instalado()) navigator.storage.persist().catch(() => {});

  // ---------- offline ----------
  window.addEventListener('offline', () => toast('Sem internet. O app continua funcionando normalmente.'));

  // ---------- service worker e versão nova ----------
  if (!('serviceWorker' in navigator)) return;
  const tinhaVersao = !!navigator.serviceWorker.controller;
  let atualizando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (atualizando) return;
    // Não recarrega sozinho para não perder o que está sendo digitado.
    if (tinhaVersao) toast('Nova versão do app disponível.', { texto: 'Atualizar', fn: () => { atualizando = true; location.reload(); } });
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'activated' && !tinhaVersao) toast('Pronto: o Precificador agora funciona sem internet.');
      });
    });
    // Procura versão nova ao voltar para o app (no máximo uma vez por hora) e ao reconectar.
    let ultima = Date.now();
    const checar = () => { if (Date.now() - ultima > 36e5 && navigator.onLine) { ultima = Date.now(); reg.update().catch(() => {}); } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checar(); });
    window.addEventListener('online', () => { ultima = 0; checar(); });
  }).catch(() => {});
})();
