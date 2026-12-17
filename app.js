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
  // Máscaras dos campos numéricos: vírgula decimal e ponto de milhar (1.234,56).
  // data-mask: moeda (2 casas, completa no fim), dec (até 2 casas), pct (até 2 casas), int (sem casas).
  const MASK = { moeda: 2, dec: 2, pct: 2, int: 0 };
  const fmtMask = (v, m) => {
    if (v === '' || v == null || !/\d/.test(String(v))) return '';
    return C.num(v).toLocaleString('pt-BR', { minimumFractionDigits: m === 'moeda' ? 2 : 0, maximumFractionDigits: MASK[m] ?? 2 });
  };
  function aplicarMascara(el, ev) {
    const dec = MASK[el.dataset.mask] ?? 2;
    let v = el.value, pos = el.selectionStart ?? v.length;
    if (ev && ev.data === '.' && pos > 0 && v[pos - 1] === '.') v = v.slice(0, pos - 1) + ',' + v.slice(pos); // ponto digitado = vírgula
    const antes = v.slice(0, pos);
    let dig = antes.replace(/\D/g, '').length;
    const virgAntes = antes.includes(',');
    const t = v.replace(/[^\d,]/g, ''), i = t.indexOf(',');
    let ip = i < 0 ? t : t.slice(0, i), dp = i < 0 || dec === 0 ? null : t.slice(i + 1).replace(/,/g, '').slice(0, dec);
    const semZeros = ip.replace(/^0+(?=\d)/, '');
    if (!virgAntes) dig = Math.max(0, dig - (ip.length - semZeros.length));
    ip = semZeros;
    if (ip === '' && dp !== null) { ip = '0'; if (virgAntes) dig++; }
    const out = ip.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dp !== null ? ',' + dp : '');
    let k = 0, c = 0;
    while (k < out.length && c < dig) { if (/\d/.test(out[k])) c++; k++; }
    if (virgAntes) { const ci = out.indexOf(','); if (ci >= 0 && k <= ci) k = ci + 1; }
    if (out !== el.value) { el.value = out; if (document.activeElement === el) { try { el.setSelectionRange(k, k); } catch (e) { /* ok */ } } }
  }
  document.addEventListener('input', ev => { const el = ev.target; if (el.dataset && el.dataset.mask) aplicarMascara(el, ev); }, true);
  // Ao sair do campo, completa o formato (ex.: "180" vira "180,00" em reais; "20," vira "20").
  document.addEventListener('focusout', ev => {
    const el = ev.target; if (!el.dataset || !el.dataset.mask || el.value === '') return;
    const f = fmtMask(el.value, el.dataset.mask);
    if (f !== el.value) { el.value = f; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }, true);
  const curto = s => { const t = String(s || '').replace(/\.$/, ''); return t.length > 60 ? t.slice(0, 58).replace(/[ ,]+\S*$/, '') + '…' : t; };

  const EXEMPLO = {
    exemplo: true, cliente: '', orcId: null,
    empresa: { nome: '', regime: 'simples', ano: 2027, rbt12: 360000, anexo: 'III', folha12: 90000, issPct: 5, dasMei: 86.05, lucroAlto: false },
    custos: {
      fixos: [{ nome: 'Aluguel e condomínio', valor: 2200 }, { nome: 'Energia, internet e telefone', valor: 450 },
        { nome: 'Contabilidade', valor: 600 }, { nome: 'Softwares e sistemas', valor: 300 }, { nome: 'Veículo (manutenção e seguro)', valor: 650 }],
      proLabore: 6000, salarios: 2500, encargosPct: 36.2, pessoas: 2, horasDia: 8, diasMes: 21, produtividadePct: 85
    },
    tarefas: ['Consertar a ventoinha', 'Limpar e fazer a manutenção'],
    servico: { item: '01.07', nbs: 0, cclass: '000001', respostas: {} },
    recentes: [],
    aliquotas: {},
    trabalho: { horas: 6, materiais: 180, terceiros: '', outros: '', km: 30, rsKm: 1.1, horasViagem: '', pedagios: '',
      comissaoPct: 3, margemPct: 20, comprasComCreditoPct: 100, parcelas: 3, jurosPct: 2 }
  };
  const VAZIO = {
    exemplo: false, cliente: '', orcId: null,
    empresa: { nome: '', regime: 'simples', ano: 2027, rbt12: '', anexo: 'III', folha12: '', issPct: 5, dasMei: 86.05, lucroAlto: false },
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
  // ---------- dados da empresa: só valem depois de "Salvar dados" ----------
  // Na tela #empresa as mudanças ficam num rascunho (S), mas o que vai para o armazenamento é a última versão salva.
  const dadosEmpresa = x => {
    const { ano, ...empresa } = x.empresa;
    return { empresa, custos: x.custos, servico: x.servico, rsKm: x.trabalho.rsKm };
  };
  const aplicarEmpresa = (x, d) => {
    const d2 = clone(d);
    x.empresa = Object.assign({}, d2.empresa, { ano: x.empresa.ano });
    x.custos = d2.custos; x.servico = d2.servico; x.trabalho.rsKm = d2.rsKm;
  };
  let salvoEmpresa = null; // versão salva enquanto a tela #empresa está aberta
  const empresaAlterada = () => !!salvoEmpresa && JSON.stringify(dadosEmpresa(S)) !== JSON.stringify(salvoEmpresa);
  const save = () => {
    let out = S;
    if (salvoEmpresa) { out = clone(S); aplicarEmpresa(out, salvoEmpresa); }
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) { /* ignora */ }
  };
  const get = p => p.split('.').reduce((o, k) => o?.[k], S);
  const set = (p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((o, k) => o[k], S)[last] = v; };

  // ---------- telas ----------
  // Tela inicial (orçamento) + páginas de apoio, escolhidas pelo # do endereço.
  const VISTAS = { '#empresa': 'empresa', '#ajustes': 'ajustes', '#calculo': 'calculo', '#anos': 'anos', '#prazo': 'prazo', '#aliquotas': 'aliquotas', '#salvos': 'salvos' };
  let vistaAtual = null;
  function mostrar() {
    const v = VISTAS[location.hash] || 'orcamento';
    if (vistaAtual === 'empresa' && v !== 'empresa') sairEmpresa();
    if (v === 'empresa' && vistaAtual !== 'empresa') { salvoEmpresa = clone(dadosEmpresa(S)); marcarEmpresa(); }
    vistaAtual = v;
    ['orcamento', 'empresa', 'ajustes', 'calculo', 'anos', 'prazo', 'aliquotas', 'salvos'].forEach(n => { $('#view-' + n).hidden = n !== v; });
    $('#mobilebar').hidden = v !== 'orcamento';
    $('#go-orcamento').hidden = v === 'orcamento';
    if (v === 'salvos') renderSalvos();
    window.scrollTo(0, 0);
  }
  const ir = h => { if (location.hash !== h) location.hash = h; else mostrar(); };
  const inicio = () => { history.replaceState(null, '', location.pathname + location.search); mostrar(); };
  window.addEventListener('hashchange', mostrar);
  document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => ir(b.dataset.go); });
  document.querySelectorAll('.voltar').forEach(b => { b.onclick = inicio; });
  $('#cfg-agora').onclick = () => ir('#empresa');
  $('#go-orcamento').onclick = $('#cfg-pronto').onclick = inicio;

  function salvarEmpresa() {
    S.exemplo = false; S.empresaSalvaEm = new Date().toISOString();
    salvoEmpresa = clone(dadosEmpresa(S)); save(); marcarEmpresa(); update();
    toast('Dados da empresa salvos');
  }
  function sairEmpresa() {
    if (empresaAlterada()) {
      if (window.confirm('Você mudou os dados da empresa e não salvou.\n\nOK = salvar as mudanças\nCancelar = descartar e manter os dados anteriores')) salvarEmpresa();
      else { aplicarEmpresa(S, salvoEmpresa); fillForm(); renderServico(); toast('Mudanças descartadas'); }
    }
    salvoEmpresa = null; update();
  }
  function marcarEmpresa() {
    const sujo = empresaAlterada();
    $('#salvar-bar').classList.toggle('sujo', sujo);
    $('#cfg-salvar').disabled = !sujo;
    $('#cfg-status').textContent = sujo ? 'Há mudanças não salvas' : S.empresaSalvaEm ? 'Dados salvos em ' + new Date(S.empresaSalvaEm).toLocaleDateString('pt-BR') : S.exemplo ? 'Usando dados de exemplo' : 'Nada alterado';
  }
  $('#cfg-salvar').onclick = salvarEmpresa;
  // Fechar ou recarregar a página com mudanças não salvas: o navegador pergunta antes.
  window.addEventListener('beforeunload', ev => { if (empresaAlterada()) { ev.preventDefault(); ev.returnValue = ''; } });

  // ---------- campos ----------
  const anoSel = $('#empresa-ano');
  Object.keys(C.ANOS).forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a + (a === '2026' ? ' (teste)' : a === '2033' ? ' (sistema completo)' : ''); anoSel.appendChild(o); });

  function fillForm() {
    document.querySelectorAll('[data-k]').forEach(el => {
      const v = get(el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.tagName === 'SELECT') el.value = String(v);
      else el.value = el.dataset.mask ? fmtMask(v, el.dataset.mask) : el.hasAttribute('data-num') ? fmtIn(v) : (v ?? '');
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
      const campo = k => `<span class="pctin"><input class="num" data-mask="pct" inputmode="decimal" data-aliq="${a}.${k}" value="${esc(fmtMask(o[k], 'pct'))}" placeholder="${pctA(P[k]).replace('%', '')}" aria-label="${k.toUpperCase()} de ${a} em %"></span>`;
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
  document.addEventListener('input', ev => {
    const el = ev.target; if (!el.dataset || !el.dataset.k) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.hasAttribute('data-num') && el.tagName === 'SELECT') v = Number(v);
    set(el.dataset.k, v); update();
  });
  const passo = d => { const m = Math.max(0, Math.min(80, C.num(S.trabalho.margemPct) + d)); S.trabalho.margemPct = m; $('#t-margem').value = fmtMask(m, 'pct'); update(); };
  $('#m-menos').onclick = () => passo(-5); $('#m-mais').onclick = () => passo(5);

  function renderFixos() {
    const box = $('#fixos'); box.innerHTML = '';
    S.custos.fixos.forEach((f, i) => {
      const r = document.createElement('div'); r.className = 'fixo';
      r.innerHTML = `<input id="fixo-nome-${i}" aria-label="Despesa" value="${esc(f.nome)}" placeholder="Despesa">
        <input id="fixo-valor-${i}" class="num" data-mask="moeda" inputmode="decimal" aria-label="Valor mensal em reais" value="${esc(fmtMask(f.valor, 'moeda'))}" placeholder="R$/mês">
        <button type="button" aria-label="Remover ${esc(f.nome)}">×</button>`;
      r.children[0].addEventListener('input', e => { f.nome = e.target.value; update(); });
      r.children[1].addEventListener('input', e => { f.valor = e.target.value; update(); });
      r.children[2].addEventListener('click', () => { S.custos.fixos.splice(i, 1); renderFixos(); update(); });
      box.appendChild(r);
    });
  }
  $('#add-fixo').onclick = () => { S.custos.fixos.push({ nome: '', valor: '' }); renderFixos(); $('#fixo-nome-' + (S.custos.fixos.length - 1)).focus(); };
  const confirmarEmpresa = () => { if (salvoEmpresa) salvoEmpresa = clone(dadosEmpresa(S)); };
  $('#btn-exemplo').onclick = () => { S = clone(EXEMPLO); confirmarEmpresa(); fillForm(); renderServico(); update(); };
  const limpar = $('#btn-limpar');
  limpar.onclick = () => {
    if (limpar.dataset.confirmar !== '1') { limpar.dataset.confirmar = '1'; limpar.textContent = 'Toque de novo para apagar'; setTimeout(() => { limpar.dataset.confirmar = ''; limpar.textContent = 'Apagar tudo e começar do zero'; }, 4000); return; }
    limpar.dataset.confirmar = ''; limpar.textContent = 'Apagar tudo e começar do zero';
    S = clone(VAZIO); confirmarEmpresa(); fillForm(); renderServico(); update();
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
    busca.value = ''; lista.hidden = true; renderServico(); update();
  }
  lista.addEventListener('click', e => { const b = e.target.closest('button[data-item]'); if (b) escolher(b.dataset.item); });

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
  let ultimo = null, ultimoTexto = '';

  // Alerta da tela inicial: só aparece se a empresa ainda está com os dados de exemplo ou sem custos preenchidos.
  const temValor = v => C.num(v) > 0;
  function avisoEmpresa() {
    const d = salvoEmpresa ? Object.assign(clone(S), salvoEmpresa) : S;
    const exemplo = S.exemplo && JSON.stringify(dadosEmpresa(S)) === JSON.stringify(dadosEmpresa(EXEMPLO));
    const vazio = !S.exemplo && !temValor(d.custos.proLabore) && !temValor(d.custos.salarios) && !d.custos.fixos.some(f => temValor(f.valor));
    $('#aviso-exemplo').hidden = !(exemplo || vazio);
    $('#aviso-exemplo-txt').textContent = exemplo ? 'Os dados da empresa são de exemplo.' : 'Os custos da empresa ainda não foram preenchidos.';
    const nome = String(S.empresa.nome || '').trim();
    $('#tile-empresa').textContent = nome || 'Minha empresa e custos';
  }

  function update() {
    save();
    const e = S.empresa, reg = e.regime;
    avisoEmpresa();
    if (salvoEmpresa) marcarEmpresa();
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
        <div class="actions"><button type="button" class="primary" id="salvar">${S.orcId ? 'Salvar alterações' : 'Salvar orçamento'}</button><button type="button" id="copiar">Copiar</button>${navigator.share ? '<button type="button" id="compartilhar">Enviar (WhatsApp, e-mail…)</button>' : ''}</div>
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
      <div class="row"><label class="f"><span>Parcelas</span><input id="t-parcelas" class="num" data-mask="int" inputmode="numeric" value="${esc(fmtMask(S.trabalho.parcelas, 'int'))}"></label>
      <label class="f"><span>Juros ao mês (%)</span><input id="t-juros" class="num" data-mask="pct" inputmode="decimal" value="${esc(fmtMask(S.trabalho.jurosPct, 'pct'))}"></label></div>
      <div class="lines"><div><span>${par.n}× de</span><span>${brl(par.parcela)}</span></div><div class="sub"><span>Total a prazo</span><span>${brl(par.total)}</span></div></div></div>`;

    anosBox.querySelectorAll('.yr').forEach(b => b.onclick = () => { S.empresa.ano = +b.dataset.ano; anoSel.value = b.dataset.ano; renderAliquotas(); update(); });
    const keep = (id, k) => { const el = $(id); el.oninput = ev => { S.trabalho[k] = el.value; const pos = el.selectionStart; update(); if (!ev.isTrusted) return; const n2 = $(id); n2.focus(); try { n2.setSelectionRange(pos, pos); } catch (er) { /* ok */ } }; };
    keep('#t-parcelas', 'parcelas'); keep('#t-juros', 'jurosPct');
    ultimoTexto = textoOrcamento(r, s, par);
    $('#salvar').onclick = salvarOrcamento;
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
      String(S.empresa.nome || '').trim() || null,
      'Orçamento',
      S.cliente ? 'Cliente: ' + S.cliente : null,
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
    if (acao) { const b = document.createElement('button'); b.type = 'button'; b.textContent = acao.texto; b.onclick = () => { t.hidden = true; acao.fn(); }; t.append(' ', b); toast.h = setTimeout(() => { t.hidden = true; }, 6000); return; }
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
    const blob = new Blob([JSON.stringify(Object.assign({ app: 'precificador', exportadoEm: new Date().toISOString() }, S, { orcamentos: ORCS }), null, 2)], { type: 'application/json' });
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
      if (Array.isArray(o.orcamentos)) { ORCS = o.orcamentos.filter(x => x && x.id); gravarOrcs(); }
      delete o.orcamentos;
      S = carregar(o); S.exemplo = false; confirmarEmpresa(); fillForm(); renderServico(); update(); toast('Dados restaurados');
    }).catch(() => toast('Este arquivo não é uma cópia do Precificador.')).finally(() => { ev.target.value = ''; });
  };

  // ---------- novo orçamento e orçamentos salvos ----------
  const KEY_ORC = 'precificador.orcamentos';
  let ORCS = [];
  try { ORCS = JSON.parse(localStorage.getItem(KEY_ORC) || '[]'); if (!Array.isArray(ORCS)) ORCS = []; } catch (e) { ORCS = []; }
  const gravarOrcs = () => { try { localStorage.setItem(KEY_ORC, JSON.stringify(ORCS)); } catch (e) { toast('Não foi possível salvar: o armazenamento do aparelho está cheio.'); } contarSalvos(); };
  const contarSalvos = () => { $('#n-salvos').textContent = ORCS.length; };
  const tituloOrc = o => o.cliente || (o.tarefas && o.tarefas[0]) || 'Orçamento sem nome';
  const CAMPOS_TRABALHO = ['horas', 'materiais', 'terceiros', 'outros', 'km', 'horasViagem', 'pedagios'];

  $('#btn-novo').onclick = () => {
    const antes = clone(S);
    S.tarefas = []; S.cliente = ''; S.orcId = null;
    CAMPOS_TRABALHO.forEach(k => { S.trabalho[k] = ''; });
    S.trabalho.parcelas = 1; S.trabalho.jurosPct = 0;
    fillForm(); renderServico(); inicio(); update();
    $('#o-cliente').focus();
    toast('Novo orçamento em branco', { texto: 'Desfazer', fn: () => { S = antes; fillForm(); renderServico(); update(); } });
  };

  function salvarOrcamento() {
    if (!ultimo) { toast('Complete o orçamento antes de salvar.'); return; }
    const r = ultimo;
    const reg = {
      id: S.orcId || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      salvoEm: new Date().toISOString(), cliente: S.cliente || '', tarefas: S.tarefas.slice(), trabalho: clone(S.trabalho),
      ano: r.ano, regime: r.regime, valor: r.nota, preco: r.preco, cbs: r.CBS, ibs: r.IBS, lucro: r.lucro, margem: r.margemLiquida, texto: ultimoTexto
    };
    const i = ORCS.findIndex(o => o.id === reg.id);
    if (i >= 0) ORCS.splice(i, 1);
    ORCS.unshift(reg);
    S.orcId = reg.id; gravarOrcs(); update();
    toast(i >= 0 ? 'Alterações salvas' : 'Orçamento salvo neste aparelho', { texto: 'Ver salvos', fn: () => ir('#salvos') });
  }

  function baixarOrc(o) {
    const nome = norm(tituloOrc(o)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'orcamento';
    const blob = new Blob(['\ufeff' + o.texto.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `orcamento-${nome}-${o.salvoEm.slice(0, 10)}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Arquivo baixado');
  }

  function renderSalvos() {
    const box = $('#salvos-corpo');
    if (!ORCS.length) { box.innerHTML = '<p class="vazio">Nenhum orçamento salvo ainda. Use o botão "Salvar orçamento" no cartão do preço.</p>'; return; }
    box.innerHTML = ORCS.map(o => `<div class="salvo${o.id === S.orcId ? ' atual' : ''}">
      <div><b>${esc(tituloOrc(o))}</b><div class="meta">${new Date(o.salvoEm).toLocaleDateString('pt-BR')} · ${esc((o.tarefas || []).join(', ') || 'sem tarefas')} · ${esc(NOMES[o.regime] || '')} ${o.ano}</div></div>
      <span class="v">${brl(o.valor)}</span>
      <div class="acoes"><button type="button" class="primary" data-abrir="${esc(o.id)}">Abrir</button><button type="button" data-baixar="${esc(o.id)}">Baixar arquivo</button><button type="button" data-apagar="${esc(o.id)}">Apagar</button></div>
    </div>`).join('');
  }
  $('#salvos-corpo').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const id = b.dataset.abrir || b.dataset.baixar || b.dataset.apagar, o = ORCS.find(x => x.id === id); if (!o) return;
    if (b.dataset.abrir) {
      S.trabalho = mesclar(S.trabalho, o.trabalho); S.tarefas = (o.tarefas || []).slice(); S.cliente = o.cliente || ''; S.orcId = o.id;
      if (C.ANOS[o.ano]) S.empresa.ano = o.ano;
      fillForm(); renderServico(); inicio(); update(); toast('Orçamento aberto');
    } else if (b.dataset.baixar) baixarOrc(o);
    else if (b.dataset.confirmar !== '1') { b.dataset.confirmar = '1'; b.textContent = 'Toque de novo para apagar'; setTimeout(() => { if (b.isConnected) { b.dataset.confirmar = ''; b.textContent = 'Apagar'; } }, 4000); }
    else { ORCS = ORCS.filter(x => x.id !== id); if (S.orcId === id) S.orcId = null; gravarOrcs(); renderSalvos(); update(); toast('Orçamento apagado'); }
  });
  contarSalvos();

  $('#mb-ver').onclick = () => $('#preco').scrollIntoView({ behavior: 'smooth', block: 'start' });
  fillForm(); renderServico(); mostrar(); update();
  // Instalação, offline e atualização ficam em pwa.js.
})();
