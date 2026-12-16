/* Motor de cálculo do Precificador de Serviços.
   Regras: documento "Regras de cálculo do app de precificação" (22/11/2026). */
(function (root) {
  'use strict';

  // Alíquotas por ano. cbs/ibs = alíquota cheia do ano; iss = fração da alíquota municipal ainda vigente;
  // ibsProp = parte do ISS do DAS que já virou IBS (Simples); cobra = CBS/IBS efetivamente cobrados (2026 é teste).
  // 2027 e 2028: CBS de 10,4% (referência de 10,5% da Resolução do Senado nº 61/2026, menos 0,1 ponto do art. 347
  // da LC 214/2025) e IBS de 0,1% (0,05% estadual + 0,05% municipal, art. 344). De 2029 em diante: CBS de referência
  // de 10,5% e IBS estimado em 17,7% no sistema completo, em transição de 10% ao ano. O usuário pode trocar
  // qualquer valor na tela "Alíquotas de CBS e IBS" (veja aliquotasAno).
  const ANOS = {
    2026: { cbs: 0.009, ibs: 0.001, iss: 1.0, ibsProp: 0,   pisCofins: true,  cobra: false },
    2027: { cbs: 0.104, ibs: 0.001, iss: 1.0, ibsProp: 0,   pisCofins: false, cobra: true },
    2028: { cbs: 0.104, ibs: 0.001, iss: 1.0, ibsProp: 0,   pisCofins: false, cobra: true },
    2029: { cbs: 0.105, ibs: 0.0177, iss: 0.9, ibsProp: 0.1, pisCofins: false, cobra: true },
    2030: { cbs: 0.105, ibs: 0.0354, iss: 0.8, ibsProp: 0.2, pisCofins: false, cobra: true },
    2031: { cbs: 0.105, ibs: 0.0531, iss: 0.7, ibsProp: 0.3, pisCofins: false, cobra: true },
    2032: { cbs: 0.105, ibs: 0.0708, iss: 0.6, ibsProp: 0.4, pisCofins: false, cobra: true },
    2033: { cbs: 0.105, ibs: 0.177,  iss: 0.0, ibsProp: 1.0, pisCofins: false, cobra: true }
  };

  // Alíquotas do ano, com as que o usuário digitou (em %, ex.: "10,4") no lugar das padrão.
  // s.aliquotas = { 2027: { cbs: '10,4', ibs: '0,1' }, ... }; campo vazio = usa o padrão.
  function aliquotasAno(s, ano) {
    const base = ANOS[ano] || ANOS[2027];
    const o = s && s.aliquotas && s.aliquotas[ano];
    const A = Object.assign({}, base, { cbsPadrao: base.cbs, ibsPadrao: base.ibs, alterada: false });
    if (o) for (const k of ['cbs', 'ibs']) {
      const t = o[k];
      if (t == null || !/\d/.test(String(t))) continue;
      const v = n(t);
      if (v >= 0 && v < 100) { A[k] = v / 100; if (Math.abs(A[k] - base[k]) > 1e-12) A.alterada = true; }
    }
    return A;
  }

  // Simples Nacional (LC 123/2006): [limite RBT12, alíquota nominal, parcela a deduzir, % PIS+Cofins no DAS, % ISS no DAS]
  const SIMPLES = {
    III: [[180000, .06, 0, .156, .335], [360000, .112, 9360, .171, .32], [720000, .135, 17640, .166, .325],
          [1800000, .16, 35640, .166, .325], [3600000, .21, 125640, .156, .335], [4800000, .33, 648000, .195, 0]],
    IV:  [[180000, .045, 0, .215, .445], [360000, .09, 8100, .25, .40], [720000, .102, 12420, .24, .40],
          [1800000, .14, 39780, .23, .40], [3600000, .22, 183780, .22, .40], [4800000, .33, 828000, .25, 0]],
    V:   [[180000, .155, 0, .1715, .14], [360000, .18, 4500, .1715, .17], [720000, .195, 9900, .1815, .19],
          [1800000, .205, 17100, .1915, .21], [3600000, .23, 62100, .1715, .235], [4800000, .305, 540000, .20, 0]]
  };
  const LIMITE_MEI = 81000;
  const SUBLIMITE_SIMPLES = 3600000;   // acima disso o ISS sai do DAS (LC 123, art. 13-A)
  const LIMITE_SIMPLES = 4800000;
  const ISS_MAX_DAS = 0.05;            // teto do ISS dentro do DAS (notas dos Anexos III e IV)
  const PRESUMIDO_LIMITE_LC224 = 5000000; // LC 224/2025: presunção +10% na receita anual acima de R$ 5 mi

  // Converte texto digitado em número. Aceita "1.234,56", "1234,56", "1,5" e também "1.5" (teclado com ponto).
  // Um único ponto seguido de 3 dígitos é tratado como milhar ("1.500" = 1500).
  function n(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let t = String(v ?? '').trim().replace(/\s|R\$/g, '');
    if (!t) return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t.replace(/^-/, ''))) t = t.replace(/\./g, '');
    const x = parseFloat(t);
    return isFinite(x) ? x : 0;
  }

  function simplesEfetiva(anexo, rbt12) {
    const tab = SIMPLES[anexo] || SIMPLES.III;
    const f = tab.find(r => rbt12 <= r[0]) || tab[tab.length - 1];
    const ef = Math.max(rbt12 > 0 ? (rbt12 * f[1] - f[2]) / rbt12 : f[1], 0);
    let shPisCofins = f[3], shIss = f[4];
    // ISS efetivo no DAS limitado a 5%; o excesso vai, proporcionalmente, para os tributos federais da faixa.
    if (ef > 0 && ef * shIss > ISS_MAX_DAS) {
      const novoIss = ISS_MAX_DAS / ef;
      shPisCofins *= (1 - novoIss) / (1 - shIss);
      shIss = novoIss;
    }
    return { efetiva: ef, nominal: f[1], faixa: tab.indexOf(f) + 1, shPisCofins, shIss, issForaDoDas: rbt12 > SUBLIMITE_SIMPLES };
  }

  // Percentual de presunção médio do Lucro Presumido para serviços (32%), com o acréscimo da LC 224/2025.
  function presuncaoServicos(rbt12) {
    const base = 0.32;
    if (!(rbt12 > PRESUMIDO_LIMITE_LC224)) return base;
    return base + base * 0.10 * (rbt12 - PRESUMIDO_LIMITE_LC224) / rbt12;
  }

  // INSS patronal de 20% sobre o pró-labore: devido fora do DAS no Presumido, no Real e no Anexo IV do Simples.
  function inssProLaboreAliq(e) {
    if (!e) return 0;
    if (e.regime === 'presumido' || e.regime === 'real') return 0.20;
    if ((e.regime === 'simples' || e.regime === 'simples_hibrido') && anexoAplicado(e) === 'IV') return 0.20;
    return 0;
  }

  function anexoAplicado(e) {
    if (e.anexo === 'V' && n(e.rbt12) > 0 && n(e.folha12) / n(e.rbt12) >= 0.28) return 'III';
    return e.anexo || 'III';
  }

  function custoHora(s) {
    const c = s.custos;
    const fixos = (c.fixos || []).reduce((a, x) => a + n(x.valor), 0);
    const folha = n(c.salarios) * (1 + n(c.encargosPct) / 100);
    const das = s.empresa.regime === 'mei' ? n(s.empresa.dasMei) : 0;
    const inssProLabore = n(c.proLabore) * inssProLaboreAliq(s.empresa);
    const horas = n(c.pessoas) * n(c.horasDia) * n(c.diasMes) * n(c.produtividadePct) / 100;
    const mensal = fixos + n(c.proLabore) + inssProLabore + folha + das;
    return { fixos, folha, das, inssProLabore, mensal, horas, valor: horas > 0 ? mensal / horas : 0 };
  }

  // Calcula o preço de um serviço para um ano e regime.
  function calcular(s, opts) {
    opts = opts || {};
    const ano = opts.ano || n(s.empresa.ano) || 2027;
    const A = aliquotasAno(s, ANOS[ano] ? ano : 2027);
    const regimeIn = opts.regime || s.empresa.regime;
    const regime = (regimeIn === 'simples_hibrido' && ano < 2027) ? 'simples' : regimeIn;
    const red = opts.reducao || s.reducao || { ibs: 0, cbs: 0 };
    const t = s.trabalho, e = s.empresa;
    const avisos = [];

    const ch = custoHora(s);
    const horasServ = n(t.horas), horasViagem = n(t.horasViagem);
    const maoDeObra = horasServ * ch.valor;
    const deslocamento = n(t.km) * n(t.rsKm) + horasViagem * ch.valor + n(t.pedagios);
    const compras = n(t.materiais) + n(t.terceiros);
    const regular = ['presumido', 'real', 'simples_hibrido'].includes(regime);
    let credito = 0;
    if (regular && A.cobra) {
      const a = A.cbs + A.ibs;
      credito = compras * (n(t.comprasComCreditoPct) / 100) * a / (1 + a);
    }
    const C = maoDeObra + deslocamento + compras + n(t.outros) - credito;

    // Tributos por dentro (t), ISS separado nos regimes fora do Simples
    let tDentro = 0, issAliq = 0, sn = null, irLucro = 0;
    const issMun = n(e.issPct) / 100;
    const rbt12 = n(e.rbt12);
    let presuncao = 0;
    if (regime === 'mei') {
      tDentro = 0;
      if (rbt12 > LIMITE_MEI) avisos.push('O faturamento informado passa do limite anual do MEI (R$ 81.000).');
    } else if (regime === 'simples' || regime === 'simples_hibrido') {
      sn = simplesEfetiva(anexoAplicado(e), rbt12);
      sn.anexo = anexoAplicado(e);
      tDentro = regime === 'simples' ? sn.efetiva : sn.efetiva * (1 - sn.shPisCofins - sn.shIss * A.ibsProp);
      if (sn.issForaDoDas) {
        issAliq = issMun * A.iss;
        avisos.push('Faturamento acima do sublimite de R$ 3,6 milhões: o ISS é pago fora do DAS, pela alíquota do município. Confirme com seu contador.');
      }
      if (rbt12 > LIMITE_SIMPLES) avisos.push('O faturamento informado passa do limite do Simples Nacional (R$ 4,8 milhões). A empresa deve sair do Simples.');
      if (e.anexo === 'V' && sn.anexo === 'III') avisos.push('Fator R de 28% ou mais: o cálculo usa o Anexo III no lugar do Anexo V.');
    } else if (regime === 'presumido') {
      presuncao = presuncaoServicos(rbt12);
      // Adicional de 10% do IRPJ sobre a base acima de R$ 20 mil/mês: calculado pelo faturamento, se informado.
      let adicional = e.lucroAlto ? presuncao * 0.10 : 0;
      if (rbt12 > 0) {
        const baseMes = rbt12 / 12 * presuncao;
        adicional = baseMes > 20000 ? presuncao * 0.10 * (baseMes - 20000) / baseMes : 0;
      }
      tDentro = presuncao * 0.15 + presuncao * 0.09 + adicional + (A.pisCofins ? 0.0365 : 0);
      issAliq = issMun * A.iss;
      if (rbt12 > PRESUMIDO_LIMITE_LC224) avisos.push('Faturamento acima de R$ 5 milhões: a presunção de lucro sobe 10% na parte excedente (LC 224/2025).');
    } else if (regime === 'real') {
      tDentro = A.pisCofins ? 0.0925 : 0;
      issAliq = issMun * A.iss;
      irLucro = e.lucroAlto ? 0.34 : 0.24;
    }
    const v = n(t.comissaoPct) / 100;
    const m = n(t.margemPct) / 100;
    const mBruta = irLucro ? m / (1 - irLucro) : m;
    const divisor = 1 - tDentro - v - mBruta;
    if (divisor <= 0.05) {
      return { erro: 'A soma de tributos, despesas variáveis e margem chega perto de 100% do preço. Reduza a margem ou as despesas variáveis.' };
    }
    const porFora = regular && A.cobra;
    const cbsAliq = A.cbs * (1 - n(red.cbs) / 100), ibsAliq = A.ibs * (1 - n(red.ibs) / 100);
    const issNaBase = ano >= 2027 && ano <= 2032;
    let P = C / divisor, ISS = 0, CBS = 0, IBS = 0;
    for (let i = 0; i < 60; i++) {
      const B = P - ISS;
      CBS = porFora ? B * cbsAliq : 0;
      IBS = porFora ? B * ibsAliq : 0;
      ISS = issAliq * (issNaBase ? P + CBS + IBS : P);
      const Pn = (C + ISS) / divisor;
      if (Math.abs(Pn - P) < 1e-7) { P = Pn; break; }
      P = Pn;
    }
    // 2026: CBS/IBS de teste, só destacados (sem cobrança)
    const teste = !A.cobra && ['presumido', 'real'].includes(regime)
      ? { cbs: P * A.cbs * (1 - n(red.cbs) / 100), ibs: P * A.ibs * (1 - n(red.ibs) / 100) } : null;

    const tribDentro = P * tDentro;
    const despVar = P * v;
    const lucroAntesIR = P - C - tribDentro - ISS - despVar;
    const ir = irLucro ? lucroAntesIR * irLucro : 0;
    const lucro = lucroAntesIR - ir;
    const nota = P + CBS + IBS;

    let creditoCliente = 0;
    if (porFora) creditoCliente = CBS + IBS;
    else if (regime === 'simples' && A.cobra) creditoCliente = P * sn.efetiva * (sn.shPisCofins + sn.shIss * A.ibsProp);

    if (regimeIn === 'simples_hibrido' && ano < 2027) avisos.push('A opção pelo regime regular de CBS/IBS só vale a partir de 2027; o cálculo de 2026 usa o Simples normal.');

    return {
      ano, regime, custoHora: ch, maoDeObra, deslocamento, compras, outros: n(t.outros), credito, custo: C,
      tDentro, presuncao, tribDentro, ISS, issAliq, despVar, ir, lucro, margemLiquida: P > 0 ? lucro / P : 0,
      preco: P, CBS, IBS, cbsAliq: porFora ? cbsAliq : 0, ibsAliq: porFora ? ibsAliq : 0, nota, teste,
      aliquotas: { cbs: A.cbs, ibs: A.ibs, alterada: A.alterada },
      creditoCliente, custoClienteEmpresa: nota - creditoCliente, simples: sn, avisos
    };
  }

  function parcelas(valor, nParc, jurosMesPct) {
    const k = Math.max(1, Math.round(n(nParc))), j = n(jurosMesPct) / 100;
    const p = j > 0 ? valor * j / (1 - Math.pow(1 + j, -k)) : valor / k;
    return { parcela: p, total: p * k, n: k };
  }

  const api = { ANOS, aliquotasAno, SIMPLES, LIMITE_MEI, SUBLIMITE_SIMPLES, LIMITE_SIMPLES, calcular, custoHora, simplesEfetiva, anexoAplicado,
    presuncaoServicos, inssProLaboreAliq, parcelas, num: n };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(this);
