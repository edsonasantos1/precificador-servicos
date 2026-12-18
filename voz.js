/* Ditado por voz: botão de microfone ao lado do nome do cliente e da nova tarefa.
   Usa o reconhecimento de fala do navegador (Web Speech API) em português do Brasil.
   Onde o navegador não tem esse recurso, o botão explica como usar o microfone do teclado. */
(function (raiz) {
  'use strict';

  // Divide uma frase ditada em tarefas: vírgula, ponto e vírgula, ponto, quebra de linha,
  // ou as palavras "vírgula", "ponto e vírgula", "próxima tarefa" e "outra tarefa" ditas em voz alta.
  function separarTarefas(texto) {
    return String(texto || '')
      .replace(/\b(pr[oó]xima|outra)\s+tarefa\b/gi, ',')
      .replace(/\b(ponto e v[ií]rgula|v[ií]rgula)\b/gi, ',')
      .split(/[,;.\n]+/)
      .map(t => t.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .map(t => t.charAt(0).toUpperCase() + t.slice(1));
  }

  // Nome do cliente: tira pontuação final que o reconhecimento às vezes põe.
  function limparNome(texto) {
    return String(texto || '').replace(/\s+/g, ' ').trim().replace(/[.,;!?]+$/, '');
  }

  const API = { separarTarefas, limparNome };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  raiz.Voz = API;

  const doc = raiz.document;
  const Reconhecimento = raiz.SpeechRecognition || raiz.webkitSpeechRecognition;

  function aviso(msg) {
    const t = doc.getElementById('toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(aviso.h);
    aviso.h = setTimeout(() => { t.hidden = true; }, 6000);
  }

  const MSG_SEM_SUPORTE = 'Este navegador não tem ditado por voz. Toque no campo e use o microfone do teclado do celular, ou abra o app no Chrome, Edge ou Safari.';
  const MSG_ERRO = {
    'not-allowed': 'O microfone está bloqueado. Libere o microfone para este site nas configurações do navegador e tente de novo.',
    'service-not-allowed': 'O ditado por voz não está disponível aqui. Toque no campo e use o microfone do teclado do celular.',
    'audio-capture': 'Nenhum microfone encontrado. Confira se o microfone está ligado.',
    'network': 'O ditado por voz precisa de internet. Sem conexão, use o microfone do teclado do celular.',
    'language-not-supported': 'O ditado em português não está disponível neste navegador. Use o microfone do teclado do celular.',
  };

  let ativo = null; // { rec, botao, input }

  function parar() { if (ativo) { try { ativo.rec.stop(); } catch (e) { /* já parou */ } } }

  function iniciar(botao) {
    if (ativo) { const mesmo = ativo.botao === botao; parar(); if (mesmo) return; }
    if (!Reconhecimento) { aviso(MSG_SEM_SUPORTE); return; }
    const input = doc.getElementById(botao.dataset.voz);
    const modo = botao.dataset.vozModo || 'texto';
    const rec = new Reconhecimento();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    const antes = input.value;
    const placeholder = input.placeholder;
    let final = '';
    ativo = { rec, botao, input };
    botao.classList.add('ouvindo'); botao.setAttribute('aria-pressed', 'true');
    input.placeholder = 'Pode falar…';

    rec.onresult = ev => {
      let parcial = ''; final = '';
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) final += r[0].transcript; else parcial += r[0].transcript;
      }
      // mostra o que está sendo entendido enquanto a pessoa fala
      input.value = (final + parcial).trim() || antes;
    };
    rec.onerror = ev => {
      if (ev.error === 'aborted') return;
      if (ev.error === 'no-speech') aviso('Não ouvi nada. Toque no microfone e fale perto do aparelho.');
      else aviso(MSG_ERRO[ev.error] || 'Não deu para usar o ditado agora. Tente de novo ou digite.');
    };
    rec.onend = () => {
      botao.classList.remove('ouvindo'); botao.setAttribute('aria-pressed', 'false');
      input.placeholder = placeholder;
      ativo = null;
      const texto = final.trim();
      if (!texto) { input.value = antes; return; }
      if (modo === 'tarefas') {
        const tarefas = separarTarefas(texto);
        const form = input.form;
        tarefas.forEach(t => { input.value = t; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); });
        input.value = '';
        if (tarefas.length) aviso(tarefas.length === 1 ? 'Tarefa adicionada: ' + tarefas[0] : tarefas.length + ' tarefas adicionadas');
      } else {
        input.value = limparNome(texto);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    try { rec.start(); } catch (e) { ativo = null; botao.classList.remove('ouvindo'); input.placeholder = placeholder; aviso(MSG_SEM_SUPORTE); }
  }

  doc.querySelectorAll('[data-voz]').forEach(b => {
    b.title = Reconhecimento ? 'Falar em vez de digitar' : 'Ditado por voz indisponível neste navegador';
    b.addEventListener('click', ev => { ev.preventDefault(); iniciar(b); });
  });
  // sair da tela ou trocar de aba encerra o microfone
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) parar(); });
  raiz.addEventListener('hashchange', parar);
})(typeof window !== 'undefined' ? window : globalThis);
