/* Interface do Precificador de Serviços: orçamento rápido + configuração da empresa */
(function () {
  'use strict';
  const C = window.Calc;
  const KEY = 'precificador.v1';
  const $ = s => document.querySelector(s);
  const brl = v => (isFinite(v) ? v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const pct = v => ((isFinite(v) ? v : 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
  // Alíquotas de CBS/IBS: mostra 2 casas quando é menor que 1% (ex.: 0,10%).
  const pctA = v => ((isFinite(v) ? v : 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: v < 0.01 ? 2 : 1, maximumFractionDigits: 2 }) + '%';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmtIn = v => (v === '' || v == null) ? '' : String(v).replace('.', ',');
  const curto = s => { const t = String(s || '').replace(/\.$/, ''); return t.length > 60 ? t.slice(0, 58).replace(/[ ,]+\S*$/, '') + '…' : t; };

  const EXEMPLO = {
    exemplo: true,
    empresa: { regime: 'simples', ano: 2027, rbt12: 360000, anexo: 'III', folha12: 90000, issPct: 5, dasMei: 86.05, lucroAlto: false },
    custos: {
      fixos: [{ nome: 'Aluguel e condomínio', valor: 2200 }, { nome: 'Energia, internet e telefone', valor: 450 },
        { nome: 'Contabilidade', valor: 600 }, { nome: 'Softwares e sistemas', valor: 300 }, { nome: 'Veículo (manutenção e seguro)', valor: 650 }],
      proLabore: 6000, salarios: 2500, encargosPct: 36.2, pessoas: 2, horasDia: 8, diasMes: 21, produtividadePct: 85
    },
    tarefas: ['Consertar a ventoinha', 'Limpar e fazer a manutenção'],
    servico: { item: '01.07', nbs: 0, cclass: '000001', respostas: {} },
    recentes: ['01.07', '14.02', '07.10'],
    aliquotas: {},
    trabalho: { horas: 6, materiais: 180, terceiros: '', outros: '', km: 30, rsKm: 1.1, horasViagem: '', pedagios: '',
      comissaoPct: 3, margemPct: 20, comprasComCreditoPct: 100, parcelas: 3, jurosPct: 2 }
  };
  const VAZIO = {
    exemplo: false,
    empresa: { regime: 'simples', ano: 2027, rbt12: '', anexo: 'III', folha12: '', issPct: 5, dasMei: 86.05, lucroAlto: false },
    custos: { fixos: [{ nome: 'Aluguel', valor: '' }], proLabore: '', salarios: '', encargosPct: 36.2, pessoas: 1, horasDia: 8, diasMes: 21, produtividadePct: 85 },
    tarefas: [],
    servico: { item: null, nbs: 0, cclass: '000001', respostas: {} },
    recentes: [],
    aliquotas: {},
    trabalho: { horas: '', materiais: '', terceiros: '', outros: '', km: '', rsKm: 1.1, horasViagem: '', pedagios: '',
      comissaoPct: '', margemPct: 20, comprasComCreditoPct: 100, parcelas: 1, jurosPct: 0 }
  };

  const clone = o => JSON.parse(JSON.stringify(o));
  let S = clone(EXEMPLO), DB = null;
  // Junta o que estava salvo com os valores padrão, campo a campo, para versões novas não perderem campos.
  const mesclar = (base, salvo) => {
    if (!salvo || typeof salvo !== 'object' || Array.isArray(salvo)) return salvo === undefined ? base : salvo;
    const out = Object.assign({}, base);
    for (const k of Object.keys(salvo)) out[k] = (base && typeof base[k] === 'object' && base[k] && !Array.isArray(base[k])) ? mesclar(base[k], salvo[k]) : salvo[k];
    return out;
  };
  const carregar = obj => {
    const x = mesclar(clone(EXEMPLO), obj);
    if (!Array.isArray(x.recentes)) x.recentes = [];
    if (!Array.isArray(x.tarefas) || (obj && !Array.isArray(obj.tarefas) && !x.exemplo)) x.tarefas = [];
    if (!Array.isArray(x.custos.fixos)) x.custos.fixos = [];
    if (!x.aliquotas || typeof x.aliquotas !== 'object' || Array.isArray(x.aliquotas)) x.aliquotas = {};
    if (!x.servico || typeof x.servico.respostas !== 'object') x.servico = clone(VAZIO.servico);
    return x;
  };
  try { const raw = localStorage.getItem(KEY); if (raw) S = carregar(JSON.parse(raw)); } catch (e) { /* sem armazenamento */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignora */ } };
  const get = p => p.split('.').reduce((o, k) => o?.[k], S);
  const set = (p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((o, k) => o[k], S)[last] = v; };

  // ---------- telas ----------
  // Tela inicial (orçamento) + páginas de apoio, escolhidas pelo # do endereço.
  const VISTAS = { '#empresa': 'empresa', '#ajustes': 'ajustes', '#calculo': 'calculo', '#anos': 'anos', '#prazo': 'prazo', '#aliquotas': 'aliquotas' };
  function mostrar() {
    const v = VISTAS[location.hash] || 'orcamento';
    ['orcamento', 'empresa', 'ajustes', 'calculo', 'anos', 'prazo', 'aliquotas'].forEach(n => { $('#view-' + n).hidden = n !== v; });
    $('#mobilebar').hidden = v !== 'orcamento';
    $('#go-orcamento').hidden = v === 'orcamento';
    window.scrollTo(0, 0);
  }
  const ir = h => { if (location.hash !== h) location.hash = h; else mostrar(); };
  const inicio = () => { history.replaceState(null, '', location.pathname + location.search); mostrar(); };
  window.addEventListener('hashchange', mostrar);
  document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => ir(b.dataset.go); });
  document.querySelectorAll('.voltar').forEach(b => { b.onclick = inicio; });
  $('#cfg-agora').onclick = () => ir('#empresa');
  $('#go-orcamento').onclick = $('#cfg-pronto').onclick = inicio;

  // ---------- campos ----------
  const anoSel = $('#empresa-ano');
  Object.keys(C.ANOS).forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a + (a === '2026' ? ' (teste)' : a === '2033' ? ' (sistema completo)' : ''); anoSel.appendChild(o); });

  function fillForm() {
    document.querySelectorAll('[data-k]').forEach(el => {
      const v = get(el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.tagName === 'SELECT') el.value = String(v);
      else el.value = el.hasAttribute('data-num') ? fmtIn(v) : (v ?? '');
    });
    renderFixos();
    renderAliquotas();
  }

  // ---------- alíquotas de CBS e IBS (padrão por ano, com troca pelo usuário) ----------
  function renderAliquotas() {
    const corpo = $('#aliq-corpo');
    corpo.innerHTML = Object.keys(C.ANOS).map(a => {
      const P = C.ANOS[a], o = S.aliquotas[a] || {};
      const nota = a === '2026' ? 'teste, sem cobrança' : a <= '2028' ? 'definida' : a === '2033' ? 'estimada, sistema completo' : 'estimada';
      const campo = k => `<span class="pctin"><input class="num" inputmode="decimal" data-aliq="${a}.${k}" value="${esc(o[k] ?? '')}" placeholder="${pctA(P[k]).replace('%', '')}" aria-label="${k.toUpperCase()} de ${a} em %"></span>`;
      return `<tr data-ano="${a}"><td>${a}<small>${nota}</small></td><td>${campo('cbs')}</td><td>${campo('ibs')}</td></tr>`;
    }).join('');
    marcarAliquotas();
  }
  function marcarAliquotas() {
    $('#aliq-corpo').querySelectorAll('tr').forEach(tr => {
      const a = tr.dataset.ano;
      tr.classList.toggle('mudou', C.aliquotasAno(S, +a).alterada);
      tr.classList.toggle('atual', +a === +S.empresa.ano);
    });
  }
  $('#aliq-corpo').addEventListener('input', ev => {
    const k = ev.target.dataset.aliq; if (!k) return;
    const [a, t] = k.split('.');
    S.aliquotas[a] = Object.assign({}, S.aliquotas[a], { [t]: ev.target.value });
    update();
  });
  $('#aliq-padrao').onclick = () => { S.aliquotas = {}; renderAliquotas(); update(); toast('Alíquotas voltaram ao padrão'); };
  const naoExemplo = el => { if (el.closest('#view-empresa')) S.exemplo = false; };
  document.addEventListener('input', ev => {
    const el = ev.target; if (!el.dataset || !el.dataset.k) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.hasAttribute('data-num') && el.tagName === 'SELECT') v = Number(v);
    set(el.dataset.k, v); naoExemplo(el); update();
  });
  const passo = d => { const m = Math.max(0, Math.min(80, C.num(S.trabalho.margemPct) + d)); S.trabalho.margemPct = m; $('#t-margem').value = fmtIn(m); update(); };
  $('#m-menos').onclick = () => passo(-5); $('#m-mais').onclick = () => passo(5);

  function renderFixos() {
    const box = $('#fixos'); box.innerHTML = '';
    S.custos.fixos.forEach((f, i) => {
      const r = document.createElement('div'); r.className = 'fixo';
      r.innerHTML = `<input id="fixo-nome-${i}" aria-label="Despesa" value="${esc(f.nome)}" placeholder="Despesa">
        <input id="fixo-valor-${i}" class="num" inputmode="decimal" aria-label="Valor mensal em reais" value="${esc(fmtIn(f.valor))}" placeholder="R$/mês">
        <button type="button" aria-label="Remover ${esc(f.nome)}">×</button>`;
      r.children[0].addEventListener('input', e => { f.nome = e.target.value; S.exemplo = false; save(); });
      r.children[1].addEventListener('input', e => { f.valor = e.target.value; S.exemplo = false; update(); });
      r.children[2].addEventListener('click', () => { S.custos.fixos.splice(i, 1); renderFixos(); update(); });
      box.appendChild(r);
    });
  }
  $('#add-fixo').onclick = () => { S.custos.fixos.push({ nome: '', valor: '' }); renderFixos(); $('#fixo-nome-' + (S.custos.fixos.length - 1)).focus(); };
  $('#btn-exemplo').onclick = () => { S = clone(EXEMPLO); fillForm(); renderServico(); update(); };
  const limpar = $('#btn-limpar');
  limpar.onclick = () => {
    if (limpar.dataset.confirmar !== '1') { limpar.dataset.confirmar = '1'; limpar.textContent = 'Toque de novo para apagar'; setTimeout(() => { limpar.dataset.confirmar = ''; limpar.textContent = 'Apagar tudo e começar do zero'; }, 4000); return; }
    limpar.dataset.confirmar = ''; limpar.textContent = 'Apagar tudo e começar do zero';
    S = clone(VAZIO); fillForm(); renderServico(); update();
  };

  // ---------- tarefas do orçamento ----------
  function renderTarefas() {
    const ul = $('#tarefas');
    ul.innerHTML = S.tarefas.length
      ? S.tarefas.map((t, i) => `<li><span>${esc(t)}</span><button type="button" data-rm="${i}" aria-label="Remover ${esc(t)}">×</button></li>`).join('')
      : '<li class="hint" style="border:0;padding:0">Nenhuma tarefa ainda.</li>';
    ul.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { S.tarefas.splice(+b.dataset.rm, 1); renderTarefas(); save(); });
  }
  $('#form-tarefa').onsubmit = e => {
    e.preventDefault();
    const inp = $('#nova-tarefa'), v = inp.value.trim(); if (!v) return;
    S.tarefas.push(v); inp.value = ''; renderTarefas(); save(); inp.focus();
  };

  // ---------- serviços ----------
  const busca = $('#busca'), lista = $('#resultados');
  fetch('servicos.json').then(r => r.json()).then(d => {
    DB = d; DB.servicos.forEach(s => { s._q = norm(s.item + ' ' + s.descricao + ' ' + s.nbs.map(n => n.descricao).join(' ')); });
    renderServico(); update();
  }).catch(() => { $('#svc-now').innerHTML = '<span class="hint">Não foi possível carregar a lista de serviços. O cálculo segue sem redução de CBS/IBS.</span>'; update(); });

  busca.addEventListener('input', () => {
    const q = norm(busca.value).trim();
    if (!DB || q.length < 2) { lista.hidden = true; return; }
    const termos = q.split(/\s+/);
    const achados = DB.servicos.filter(s => termos.every(t => s._q.includes(t))).slice(0, 40);
    lista.innerHTML = achados.length ? achados.map(s => `<button type="button" data-item="${s.item}"><span class="code">${s.item}</span><span>${esc(s.descricao)}</span></button>`).join('')
      : '<p class="hint" style="padding:10px">Nenhum serviço encontrado. Tente outra palavra ou o código.</p>';
    lista.hidden = false;
  });
  busca.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { busca.value = ''; lista.hidden = true; }
    else if (ev.key === 'Enter') { const b = lista.querySelector('button[data-item]'); if (!lista.hidden && b) { ev.preventDefault(); escolher(b.dataset.item); } }
    else if (ev.key === 'ArrowDown') { const b = lista.querySelector('button[data-item]'); if (!lista.hidden && b) { ev.preventDefault(); b.focus(); } }
  });
  lista.addEventListener('keydown', ev => {
    const b = ev.target.closest('button[data-item]'); if (!b) return;
    if (ev.key === 'ArrowDown' && b.nextElementSibling) { ev.preventDefault(); b.nextElementSibling.focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); (b.previousElementSibling || busca).focus(); }
    else if (ev.key === 'Escape') { lista.hidden = true; busca.focus(); }
  });
  function escolher(item) {
    if (S.servico.item !== item) S.servico = { item, nbs: 0, cclass: null, respostas: {} };
    S.recentes = [item, ...S.recentes.filter(x => x !== item)].slice(0, 6);
    busca.value = ''; lista.hidden = true; renderServico(); update();
  }
  lista.addEventListener('click', e => { const b = e.target.closest('button[data-item]'); if (b) escolher(b.dataset.item); });
  $('#recentes').addEventListener('click', e => { const b = e.target.closest('button[data-item]'); if (b) escolher(b.dataset.item); });

  const servicoAtual = () => DB && S.servico.item ? DB.servicos.find(s => s.item === S.servico.item) : null;

  // Redução só vale com "sim" quando há pergunta; sem pergunta, aplica direto.
  function decidirClasse(nbs) {
    const cs = nbs.cClassTrib;
    for (const c of cs) {
      if (c === '000001') continue;
      const R = DB.reducoes[c];
      if (!R.pergunta || S.servico.respostas[c] === true) return c;
    }
    return cs.includes('000001') ? '000001' : (cs.find(c => S.servico.respostas[c] !== false) || '000001');
  }

  function renderServico() {
    renderTarefas();
    const s = servicoAtual();
    $('#recentes').innerHTML = DB ? S.recentes.filter(i => DB.servicos.some(x => x.item === i)).map(i => {
      const x = DB.servicos.find(y => y.item === i);
      return `<button type="button" data-item="${i}" aria-pressed="${S.servico.item === i}" title="${esc(x.descricao)}">${esc(curto(x.descricao).split(/[,(]/)[0])}</button>`;
    }).join('') : '';
    if (!s) { $('#svc-now').innerHTML = DB ? '<span class="hint">Nenhuma atividade escolhida. Sem ela, o cálculo segue sem redução de CBS/IBS.</span>' : '<span class="hint">Carregando serviços…</span>'; $('#perguntas').innerHTML = ''; $('#nbs-box').innerHTML = ''; return; }
    if (S.servico.nbs >= s.nbs.length) S.servico.nbs = 0;
    const nb = s.nbs[S.servico.nbs];
    S.servico.cclass = decidirClasse(nb);
    $('#svc-now').innerHTML = `<span class="code">${s.item}</span><b>${esc(curto(s.descricao))}</b>`;
    const perguntas = nb.cClassTrib.filter(c => c !== '000001' && DB.reducoes[c].pergunta);

    // O tipo de serviço (NBS) é detalhe fiscal: fica na página "Mais ajustes".
    $('#nbs-box').innerHTML = s.nbs.length > 1 ? `<div class="card"><div class="body"><label class="f"><span>Tipo de serviço (NBS)</span>
        <select id="sel-nbs">${s.nbs.map((n, i) => `<option value="${i}" ${i === S.servico.nbs ? 'selected' : ''}>${esc((n.nbs || 's/ código') + ' · ' + n.descricao)}</option>`).join('')}</select></label>
        <p class="hint">Só mude se o tipo já escolhido não for o do seu serviço.</p></div></div>` : '';
    $('#perguntas').innerHTML = `
      ${perguntas.map(c => { const v = S.servico.respostas[c]; const id = 'q-' + c; return `<div class="q" role="group" aria-labelledby="${id}"><span id="${id}">${esc(DB.reducoes[c].pergunta)}</span>
        <div class="opts"><button type="button" data-q="${c}" data-v="1" aria-pressed="${v === true}">Sim</button><button type="button" data-q="${c}" data-v="0" aria-pressed="${v === false}">Não</button></div></div>`; }).join('')}`;
    const sel = $('#sel-nbs'); if (sel) sel.onchange = e => { S.servico.nbs = +e.target.value; S.servico.respostas = {}; renderServico(); update(); };
    $('#perguntas').querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
      S.servico.respostas[b.dataset.q] = b.dataset.v === '1'; renderServico(); update();
      const de = $(`#perguntas [data-q="${b.dataset.q}"][data-v="${b.dataset.v}"]`); if (de) de.focus();
    });
  }

  // ---------- cálculo e resultado ----------
  function reducao() {
    if (!DB || !S.servico.item) return { ibs: 0, cbs: 0, info: null };
    const R = DB.reducoes[S.servico.cclass] || DB.reducoes['000001'];
    return { ibs: R.reducaoIBS, cbs: R.reducaoCBS, info: R };
  }
  const NOMES = { mei: 'MEI', simples: 'Simples Nacional', simples_hibrido: 'Simples com CBS/IBS por fora', presumido: 'Lucro Presumido', real: 'Lucro Real' };
  const HINTS = {
    mei: 'O DAS-MEI é um valor fixo por mês e entra como custo fixo. O MEI não pode optar por CBS/IBS por fora.',
    simples: 'Tudo é pago no DAS. A partir de 2027, o cliente empresa só aproveita como crédito a parte de CBS/IBS que está dentro do DAS. O ISS do município só entra à parte se o faturamento passar de R$ 3,6 milhões.',
    simples_hibrido: 'O DAS fica sem a parte de CBS/IBS, que é cobrada por fora com crédito integral para o cliente empresa. Opção em setembro (vale em janeiro) ou março (vale em julho), a partir de 2027. O ISS do município só entra à parte se o faturamento passar de R$ 3,6 milhões.',
    presumido: 'IRPJ e CSLL sobre 32% da receita, ISS do município e, a partir de 2027, CBS/IBS por fora da nota.',
    real: 'IRPJ e CSLL sobre o lucro. A margem pedida já é a margem depois desses tributos.'
  };
  let ultimo = null;

  function update() {
    save();
    const e = S.empresa, reg = e.regime;
    $('#aviso-exemplo').hidden = !S.exemplo;
    document.querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(reg); });
    $('#hint-regime').textContent = HINTS[reg] || '';
    const red = reducao();
    const calc = o => C.calcular(S, Object.assign({ reducao: red }, o));
    const r = calc({ ano: +e.ano });
    const ch = C.custoHora(S);
    $('#out-custohora').textContent = ch.horas > 0 ? `${brl(ch.valor)} · ${ch.horas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h/mês` : 'Informe as horas';
    $('#out-mensal').textContent = brl(ch.mensal);
    $('#linha-inss').hidden = !(ch.inssProLabore > 0);
    $('#out-inss').textContent = brl(ch.inssProLabore);

    const box = $('#preco'), corpo = $('#calc-corpo'), anosBox = $('#anos-corpo'), prazoBox = $('#prazo-corpo');
    $('#mb-total').textContent = r.erro ? '–' : brl(r.nota);
    anunciar(r.erro ? r.erro : 'Cobre ' + brl(r.nota));
    if (r.erro) {
      const msg = `<div class="price-head"><span class="eyebrow">Não deu para calcular</span><p class="alert">${esc(r.erro)}</p></div>`;
      box.innerHTML = corpo.innerHTML = anosBox.innerHTML = prazoBox.innerHTML = msg; ultimo = null; return;
    }
    ultimo = r;
    const s = servicoAtual();
    const tributos = r.tribDentro + r.ISS + r.ir + r.CBS + r.IBS;

    const partes = [['Custos', r.custo, 'var(--c-custo)'], ['Tributos', r.tribDentro + r.ISS + r.ir, 'var(--c-trib)'],
      ['Comissões e taxas', r.despVar, 'var(--c-var)'], ['Lucro', Math.max(r.lucro, 0), 'var(--c-lucro)'], ['CBS + IBS', r.CBS + r.IBS, 'var(--c-fora)']].filter(p => p[1] > 0.005);
    const tot = partes.reduce((a, p) => a + p[1], 0) || 1;

    const anos = Object.keys(C.ANOS).map(Number);
    const porAno = anos.map(a => ({ a, r: calc({ ano: a }) }));
    const maxNota = Math.max(...porAno.map(x => x.r.nota || 0)) || 1;

    let cmp = '';
    if ((reg === 'simples' || reg === 'simples_hibrido') && +e.ano >= 2027) {
      const p = calc({ ano: +e.ano, regime: 'simples' }), h = calc({ ano: +e.ano, regime: 'simples_hibrido' });
      const melhor = p.custoClienteEmpresa <= h.custoClienteEmpresa ? 'p' : 'h';
      cmp = `<div class="sec"><span class="eyebrow">Simples: dentro ou fora do DAS</span>
        <div class="cmp">
          <div class="${melhor === 'p' ? 'best' : ''}"><b>Dentro do DAS</b><span>Nota: <span class="mono">${brl(p.nota)}</span></span><span>Custo p/ cliente empresa: <span class="mono">${brl(p.custoClienteEmpresa)}</span></span></div>
          <div class="${melhor === 'h' ? 'best' : ''}"><b>Por fora</b><span>Nota: <span class="mono">${brl(h.nota)}</span></span><span>Custo p/ cliente empresa: <span class="mono">${brl(h.custoClienteEmpresa)}</span></span></div>
        </div><p class="hint">A opção destacada sai mais barata para cliente empresa, depois do crédito.</p></div>`;
    }

    const par = C.parcelas(r.nota, S.trabalho.parcelas, S.trabalho.jurosPct);
    const alertas = [...r.avisos];
    if (ch.horas <= 0) alertas.push('Informe as horas disponíveis em "Minha empresa e custos" para calcular o custo da hora.');
    if (red.info && red.info.regimeEspecifico) alertas.push('Serviço com regime específico de CBS/IBS. Confirme o cálculo com seu contador.');
    if (red.info && (red.ibs || red.cbs) && (r.regime === 'simples' || r.regime === 'mei')) alertas.push('A redução de CBS/IBS deste serviço só vale para quem recolhe CBS/IBS por fora. No DAS a alíquota do Simples não muda.');
    if (!s && DB) alertas.push('Escolha o serviço para aplicar a redução de CBS/IBS correta.');
    const temRed = red.info && (red.info.reducaoIBS || red.info.reducaoCBS);

    // ----- Tela inicial: só o preço, o essencial e os botões de ação -----
    const partesPreco = partes.map(p => `<i style="width:${(p[1] / tot * 100).toFixed(2)}%;background:${p[2]}"></i>`).join('');
    const alq = r.aliquotas, mostraAlq = r.ano >= 2026;
    box.innerHTML = `
      <div class="price-hero">
        <div class="price-head">
          <div class="price-top"><span class="lbl">Cobre do cliente</span>
            ${mostraAlq ? `<button type="button" class="aliq-chip${alq.alterada ? ' alt' : ''}" id="chip-aliq" title="Ver ou alterar as alíquotas">CBS ${pctA(alq.cbs)} · IBS ${pctA(alq.ibs)}${alq.alterada ? ' (alterada)' : ''}</button>` : ''}</div>
          <span class="big">${brl(r.nota)}</span>
          <span class="price-sub">${r.CBS + r.IBS > 0 ? `Serviço ${brl(r.preco)} + CBS/IBS ${brl(r.CBS + r.IBS)} na nota` : 'Valor total da nota fiscal'}</span>
        </div>
        <div class="kpis">
          <div class="kpi lucro"><span>Seu lucro</span><b>${brl(r.lucro)}</b><em>${pct(r.margemLiquida)} de margem</em></div>
          <div class="kpi trib"><span>Total de tributos</span><b>${brl(tributos)}</b><em>${pct(tributos / (r.nota || 1))} da nota</em></div>
          <div class="kpi"><span>Custos</span><b>${brl(r.custo)}</b><em>${brl(r.custoHora.valor)}/h</em></div>
        </div>
        <div style="display:grid;gap:6px">
          <div class="bar" role="img" aria-label="Para onde vai o dinheiro da nota">${partesPreco}</div>
          <div class="legend">${partes.map(p => `<span style="--dot:${p[2]}">${p[0]} ${pct(p[1] / tot)}</span>`).join('')}</div>
        </div>
        <span class="price-ctx">${NOMES[r.regime]} · ano ${r.ano}${r.teste ? ' · CBS/IBS de teste, sem cobrança' : ''}</span>
      </div>
      <div class="price-foot">
        ${alertas.map(a => `<p class="alert">${esc(a)}</p>`).join('')}
        <div class="actions"><button type="button" class="primary" id="copiar">Copiar orçamento</button>${navigator.share ? '<button type="button" id="compartilhar">Enviar (WhatsApp, e-mail…)</button>' : ''}</div>
      </div>`;
    const chip = $('#chip-aliq'); if (chip) chip.onclick = () => ir('#aliquotas');
    marcarAliquotas();

    // ----- Página "Como o preço é formado" -----
    corpo.innerHTML = `
      <div class="sec"><span class="eyebrow">Para onde vai o dinheiro</span>
        <div class="bar" role="img" aria-label="Composição do valor da nota">${partes.map(p => `<i style="width:${(p[1] / tot * 100).toFixed(2)}%;background:${p[2]}"></i>`).join('')}</div>
        <div class="legend">${partes.map(p => `<span style="--dot:${p[2]}">${p[0]} ${pct(p[1] / tot)}</span>`).join('')}</div></div>
      <div class="sec"><span class="eyebrow">Composição do preço</span>
        <div class="lines">
          <div><span>Mão de obra (${C.num(S.trabalho.horas).toLocaleString('pt-BR')} h × ${brl(r.custoHora.valor)})</span><span>${brl(r.maoDeObra)}</span></div>
          ${r.compras ? `<div><span>Material e terceiros</span><span>${brl(r.compras)}</span></div>` : ''}
          ${r.credito ? `<div class="sub"><span>(−) crédito de CBS/IBS nas compras</span><span>−${brl(r.credito)}</span></div>` : ''}
          ${r.deslocamento ? `<div><span>Deslocamento</span><span>${brl(r.deslocamento)}</span></div>` : ''}
          ${r.outros ? `<div><span>Outros custos</span><span>${brl(r.outros)}</span></div>` : ''}
          <div class="tot"><span>Custo do serviço</span><span>${brl(r.custo)}</span></div>
          ${r.tribDentro ? `<div><span>${r.simples ? `DAS (${pct(r.tDentro)}, Anexo ${r.simples.anexo}, faixa ${r.simples.faixa})` : `Tributos sobre a receita (${pct(r.tDentro)})`}</span><span>${brl(r.tribDentro)}</span></div>` : ''}
          ${r.ISS ? `<div><span>ISS (${pct(r.issAliq)})</span><span>${brl(r.ISS)}</span></div>` : ''}
          ${r.despVar ? `<div><span>Comissões e taxas</span><span>${brl(r.despVar)}</span></div>` : ''}
          ${r.ir ? `<div><span>IRPJ e CSLL sobre o lucro</span><span>${brl(r.ir)}</span></div>` : ''}
          <div class="tot"><span>Lucro</span><span>${brl(r.lucro)}</span></div>
          <div class="tot"><span>Preço do serviço</span><span>${brl(r.preco)}</span></div>
          ${r.CBS ? `<div><span>CBS (${pctA(r.cbsAliq)})</span><span>${brl(r.CBS)}</span></div>` : ''}
          ${r.IBS ? `<div><span>IBS (${pctA(r.ibsAliq)})</span><span>${brl(r.IBS)}</span></div>` : ''}
          <div class="tot"><span>Valor da nota</span><span>${brl(r.nota)}</span></div>
          ${r.teste ? `<div class="sub"><span>Teste de 2026 destacado na nota, sem cobrança: CBS ${brl(r.teste.cbs)} · IBS ${brl(r.teste.ibs)}</span><span></span></div>` : ''}
        </div>
        ${s ? `<p class="hint">${s.item} · NBS ${esc(s.nbs[S.servico.nbs].nbs || 's/ código')} · cClassTrib ${S.servico.cclass}${red.info && red.info.artigoLC214 ? ' · LC 214/2025, ' + esc(red.info.artigoLC214) : ''}</p>` : ''}
        ${s ? `<p><span class="chip ${temRed ? 'good' : ''}">${temRed ? 'CBS/IBS −' + (red.ibs === red.cbs ? red.ibs + '%' : red.ibs + '/' + red.cbs + '%') : 'CBS/IBS cheia'}</span>${red.info && red.info.regimeEspecifico ? ' <span class="chip warn">regime específico</span>' : ''}</p>` : ''}
      </div>
      ${r.ano >= 2027 && r.regime !== 'mei' ? `<div class="sec"><span class="eyebrow">Se o cliente for empresa</span>
        <div class="lines"><div><span>Crédito de CBS/IBS que ele aproveita</span><span>${brl(r.creditoCliente)}</span></div>
        <div class="tot"><span>Custo real para ele</span><span>${brl(r.custoClienteEmpresa)}</span></div></div></div>` : ''}
      ${cmp}`;

    // ----- Página "Preço em outros anos" -----
    anosBox.innerHTML = `<div class="sec"><span class="eyebrow">O mesmo serviço em cada ano</span>
      <div class="years">${porAno.map(x => `<button type="button" class="yr" data-ano="${x.a}" aria-pressed="${x.a === +e.ano}"><span>${x.a}</span><span class="track"><i style="width:${((x.r.nota || 0) / maxNota * 100).toFixed(1)}%"></i></span><span class="v">${x.r.erro ? '–' : brl(x.r.nota)}</span></button>`).join('')}</div>
      <p class="hint">Valor da nota por ano, com os mesmos custos e margem. Toque num ano para usá-lo no orçamento.</p></div>`;

    // ----- Página "Preço a prazo" -----
    prazoBox.innerHTML = `<div class="sec"><span class="eyebrow">Preço a prazo</span>
      <div class="row"><label class="f"><span>Parcelas</span><input id="t-parcelas" class="num" inputmode="numeric" value="${esc(fmtIn(S.trabalho.parcelas))}"></label>
      <label class="f"><span>Juros ao mês (%)</span><input id="t-juros" class="num" inputmode="decimal" value="${esc(fmtIn(S.trabalho.jurosPct))}"></label></div>
      <div class="lines"><div><span>${par.n}× de</span><span>${brl(par.parcela)}</span></div><div class="sub"><span>Total a prazo</span><span>${brl(par.total)}</span></div></div></div>`;

    anosBox.querySelectorAll('.yr').forEach(b => b.onclick = () => { S.empresa.ano = +b.dataset.ano; anoSel.value = b.dataset.ano; renderAliquotas(); update(); });
    const keep = (id, k) => { const el = $(id); el.oninput = () => { S.trabalho[k] = el.value; const pos = el.selectionStart; update(); const n2 = $(id); n2.focus(); try { n2.setSelectionRange(pos, pos); } catch (er) { /* ok */ } }; };
    keep('#t-parcelas', 'parcelas'); keep('#t-juros', 'jurosPct');
    $('#copiar').onclick = () => copiar(textoOrcamento(r, s, par));
    const sh = $('#compartilhar');
    if (sh) sh.onclick = () => navigator.share({ title: 'Orçamento', text: textoOrcamento(r, s, par) }).catch(() => { /* cancelado */ });
  }

  // Leitores de tela: anuncia só o valor, com atraso, em vez de reler o painel inteiro a cada tecla.
  function anunciar(msg) { clearTimeout(anunciar.h); anunciar.h = setTimeout(() => { const el = $('#sr-status'); if (el.textContent !== msg) el.textContent = msg; }, 900); }

  function textoOrcamento(r, s, par) {
    const hoje = new Date();
    const validade = new Date(hoje.getTime() + 15 * 864e5).toLocaleDateString('pt-BR');
    return [
      'Orçamento',
      ...(S.tarefas.length ? ['Serviços:', ...S.tarefas.map(x => '- ' + x)] : (s ? [curto(s.descricao)] : [])),
      'Data: ' + hoje.toLocaleDateString('pt-BR'),
      'Valor: ' + brl(r.nota),
      r.CBS + r.IBS > 0 ? `(serviço ${brl(r.preco)} + CBS ${brl(r.CBS)} + IBS ${brl(r.IBS)})` : null,
      par.n > 1 ? `Ou ${par.n}x de ${brl(par.parcela)}` : null,
      'Válido até ' + validade + '.'
    ].filter(Boolean).join('\n');
  }

  function copiar(linhas) {
    const ok = () => toast('Orçamento copiado');
    try { navigator.clipboard.writeText(linhas).then(ok, () => fallback(linhas)); } catch (e) { fallback(linhas); }
  }
  function fallback(txt) {
    const t = document.createElement('textarea'); t.value = txt; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignora */ }
    document.body.removeChild(t);
    toast(ok ? 'Orçamento copiado' : 'Não foi possível copiar. Anote o valor: ' + (txt.split('\n').find(l => l.startsWith('Valor')) || ''));
  }
  function toast(msg, acao) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h);
    if (acao) { const b = document.createElement('button'); b.type = 'button'; b.textContent = acao.texto; b.onclick = acao.fn; t.append(' ', b); return; }
    toast.h = setTimeout(() => { t.hidden = true; }, 2500);
  }

  // ---------- aviso legal (uma vez) ----------
  const aviso = $('#aviso-legal');
  const KEY_AVISO = 'precificador.avisoAceito';
  let aceito = null; try { aceito = localStorage.getItem(KEY_AVISO); } catch (e) { /* sem armazenamento */ }
  aviso.hidden = !!aceito;
  $('#aviso-ok').onclick = () => { try { localStorage.setItem(KEY_AVISO, new Date().toISOString()); } catch (e) { /* ignora */ } aviso.hidden = true; };

  // ---------- cópia de segurança ----------
  $('#btn-exportar').onclick = () => {
    const blob = new Blob([JSON.stringify(Object.assign({ app: 'precificador', exportadoEm: new Date().toISOString() }, S), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'precificador-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Cópia de segurança salva');
  };
  $('#btn-importar').onclick = () => $('#arq-importar').click();
  $('#arq-importar').onchange = ev => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    f.text().then(txt => {
      const o = JSON.parse(txt);
      if (!o || o.app !== 'precificador' || !o.empresa || !o.custos) throw new Error('arquivo');
      delete o.app; delete o.exportadoEm;
      S = carregar(o); S.exemplo = false; fillForm(); renderServico(); update(); toast('Dados restaurados');
    }).catch(() => toast('Este arquivo não é uma cópia do Precificador.')).finally(() => { ev.target.value = ''; });
  };

  $('#mb-ver').onclick = () => $('#preco').scrollIntoView({ behavior: 'smooth', block: 'start' });
  fillForm(); renderServico(); mostrar(); update();
  // Instalação, offline e atualização ficam em pwa.js.
})();
