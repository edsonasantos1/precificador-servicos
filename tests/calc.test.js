/* Testes do motor de cálculo. Rodar com: node --test   (Node 18 ou mais novo, sem dependências) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');
const DB = require('../servicos.json');

const perto = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg || ''} esperado ${b}, veio ${a}`);

function cenario(over = {}) {
  const base = {
    empresa: { regime: 'simples', ano: 2027, rbt12: 360000, anexo: 'III', folha12: 90000, issPct: 5, dasMei: 86.05, lucroAlto: false },
    custos: { fixos: [{ nome: 'Aluguel', valor: 2000 }, { nome: 'Outros', valor: 1000 }], proLabore: 5000, salarios: 2000, encargosPct: 36.2,
      pessoas: 2, horasDia: 8, diasMes: 20, produtividadePct: 80 },
    trabalho: { horas: 10, materiais: 300, terceiros: 0, outros: 0, km: 20, rsKm: 1, horasViagem: 0, pedagios: 0,
      comissaoPct: 3, margemPct: 20, comprasComCreditoPct: 100 }
  };
  for (const k of Object.keys(over)) base[k] = Object.assign(base[k] || {}, over[k]);
  return base;
}

test('leitura de números digitados', () => {
  const casos = { '1.5': 1.5, '1,5': 1.5, '1.234,56': 1234.56, '1.500': 1500, '2.000.000': 2000000, 'R$ 1.234,50': 1234.5, '': 0, 'abc': 0, '12': 12 };
  for (const [txt, v] of Object.entries(casos)) assert.equal(C.num(txt), v, txt);
  assert.equal(C.num(7.25), 7.25);
  assert.equal(C.num(NaN), 0);
});

test('tabelas do Simples (LC 123/2006): alíquotas, deduções e repartição', () => {
  // [anexo, RBT12, alíquota efetiva esperada]
  const casos = [
    ['III', 180000, 0.06], ['III', 360000, (360000 * 0.112 - 9360) / 360000], ['III', 1800000, (1800000 * 0.16 - 35640) / 1800000],
    ['IV', 720000, (720000 * 0.102 - 12420) / 720000], ['V', 360000, (360000 * 0.18 - 4500) / 360000], ['III', 0, 0.06]
  ];
  for (const [a, r, ef] of casos) perto(C.simplesEfetiva(a, r).efetiva, ef, 1e-12, `${a} ${r}`);
  // repartição: PIS+Cofins e ISS por faixa, conferidos com os anexos da LC 123
  assert.equal(C.simplesEfetiva('III', 100000).shPisCofins, 0.156);
  assert.equal(C.simplesEfetiva('III', 100000).shIss, 0.335);
  assert.equal(C.simplesEfetiva('V', 100000).shIss, 0.14);
  assert.equal(C.simplesEfetiva('IV', 500000).shPisCofins, 0.24);
  // continuidade entre faixas: a efetiva não pode saltar na troca de faixa
  for (const a of ['III', 'IV', 'V']) {
    for (const lim of [180000, 360000, 720000, 1800000]) { // de 3,6 mi para 4,8 mi há salto previsto na lei
      perto(C.simplesEfetiva(a, lim).efetiva, C.simplesEfetiva(a, lim + 0.01).efetiva, 1e-6, `${a} ${lim}`);
    }
  }
});

test('Simples: ISS dentro do DAS limitado a 5% e excesso repassado aos federais', () => {
  const s = C.simplesEfetiva('III', 3600000);
  perto(s.efetiva * s.shIss, 0.05, 1e-12);
  perto(s.shPisCofins, 0.156 * (1 - 0.05 / s.efetiva) / (1 - 0.335), 1e-12);
  const baixo = C.simplesEfetiva('III', 2000000);
  assert.ok(baixo.efetiva * baixo.shIss <= 0.05);
  assert.equal(C.simplesEfetiva('III', 4000000).issForaDoDas, true);
});

test('Fator R: Anexo V com folha de 28% ou mais vai para o Anexo III', () => {
  assert.equal(C.anexoAplicado({ anexo: 'V', rbt12: 100000, folha12: 28000 }), 'III');
  assert.equal(C.anexoAplicado({ anexo: 'V', rbt12: 100000, folha12: 27000 }), 'V');
  assert.equal(C.anexoAplicado({ anexo: 'IV', rbt12: 100000, folha12: 90000 }), 'IV');
});

test('custo da hora e INSS patronal do pró-labore', () => {
  const s = cenario();
  const ch = C.custoHora(s);
  const mensal = 3000 + 5000 + 2000 * 1.362;
  perto(ch.mensal, mensal);
  perto(ch.horas, 2 * 8 * 20 * 0.8);
  perto(ch.valor, mensal / 256);
  assert.equal(ch.inssProLabore, 0);
  const pres = C.custoHora(cenario({ empresa: { regime: 'presumido' } }));
  perto(pres.inssProLabore, 1000);
  perto(C.custoHora(cenario({ empresa: { anexo: 'IV' } })).inssProLabore, 1000);
});

test('MEI: preço = custo / (1 − comissão − margem), sem tributo por dentro', () => {
  const s = cenario({ empresa: { regime: 'mei', rbt12: 60000 } });
  const r = C.calcular(s);
  perto(r.preco, r.custo / (1 - 0.03 - 0.20));
  assert.equal(r.nota, r.preco);
  assert.equal(r.CBS + r.IBS, 0);
  assert.equal(C.calcular(cenario({ empresa: { regime: 'mei', rbt12: 90000 } })).avisos.length, 1);
});

test('Simples dentro do DAS em 2027: mark-up divisor e crédito do cliente', () => {
  const s = cenario();
  const r = C.calcular(s);
  const ef = (360000 * 0.112 - 9360) / 360000;
  perto(r.preco, r.custo / (1 - ef - 0.03 - 0.20));
  perto(r.nota, r.preco);
  perto(r.creditoCliente, r.preco * ef * 0.171);
  perto(r.margemLiquida, 0.20);
});

test('Simples com CBS/IBS por fora: DAS sem a parcela de PIS/Cofins e CBS/IBS na nota', () => {
  const r = C.calcular(cenario({ empresa: { regime: 'simples_hibrido', ano: 2027 } }));
  const ef = (360000 * 0.112 - 9360) / 360000;
  perto(r.tDentro, ef * (1 - 0.171));
  perto(r.CBS, r.preco * 0.104);
  perto(r.creditoCliente, r.CBS + r.IBS);
  // em 2026 não existe a opção: volta ao Simples normal
  const r26 = C.calcular(cenario({ empresa: { regime: 'simples_hibrido', ano: 2026 } }));
  assert.equal(r26.regime, 'simples');
});

test('Simples acima do sublimite: ISS fora do DAS', () => {
  const r = C.calcular(cenario({ empresa: { rbt12: 4000000, ano: 2027 } }));
  perto(r.issAliq, 0.05);
  assert.ok(r.ISS > 0);
});

test('Lucro Presumido 2027: fórmula fechada com ISS (base inclui CBS/IBS) e CBS/IBS por fora', () => {
  const s = cenario({ empresa: { regime: 'presumido', rbt12: 0 } });
  const r = C.calcular(s);
  const t = 0.32 * 0.15 + 0.32 * 0.09;              // sem PIS/Cofins a partir de 2027
  const div = 1 - t - 0.03 - 0.20;
  const a = 0.104 + 0.001, iss = 0.05;
  const P = r.custo / (div - iss * (1 + a) / (1 + iss * a));
  perto(r.preco, P, 1e-9);
  perto(r.ISS, iss * (P + r.CBS + r.IBS), 1e-9);
  perto(r.CBS, (P - r.ISS) * 0.104, 1e-9);
  perto(r.nota, P + r.CBS + r.IBS, 1e-9);
});

test('Lucro Presumido: adicional do IRPJ pelo faturamento e LC 224/2025', () => {
  perto(C.presuncaoServicos(1000000), 0.32);
  perto(C.presuncaoServicos(10000000), 0.32 + 0.032 * 0.5);
  const r = C.calcular(cenario({ empresa: { regime: 'presumido', rbt12: 1200000, ano: 2026 } }));
  const adicional = 0.32 * 0.10 * (32000 - 20000) / 32000;
  perto(r.tDentro, 0.32 * 0.24 + adicional + 0.0365);
});

test('2033 com redução de 60%: só CBS/IBS, sem ISS', () => {
  const r = C.calcular(cenario({ empresa: { regime: 'presumido', ano: 2033, rbt12: 0 } }), { reducao: { ibs: 60, cbs: 60 } });
  assert.equal(r.ISS, 0);
  perto(r.CBS + r.IBS, r.preco * (0.105 + 0.177) * 0.4, 1e-9);
});

test('Lucro Real: a margem pedida é a margem depois de IRPJ/CSLL', () => {
  for (const lucroAlto of [false, true]) {
    const r = C.calcular(cenario({ empresa: { regime: 'real', lucroAlto } }));
    perto(r.margemLiquida, 0.20, 1e-9);
  }
});

test('2026: CBS/IBS só de teste, destacados sem cobrança', () => {
  const r = C.calcular(cenario({ empresa: { regime: 'presumido', ano: 2026 } }));
  assert.equal(r.CBS + r.IBS, 0);
  assert.ok(r.teste && r.teste.cbs > 0);
});

test('identidade em todos os regimes e anos: preço = custo + tributos + variáveis + IR + lucro', () => {
  for (const regime of ['mei', 'simples', 'simples_hibrido', 'presumido', 'real']) {
    for (const ano of Object.keys(C.ANOS).map(Number)) {
      for (const anexo of ['III', 'IV', 'V']) {
        const r = C.calcular(cenario({ empresa: { regime, ano, anexo } }));
        assert.ok(!r.erro, `${regime} ${ano}`);
        perto(r.custo + r.tribDentro + r.ISS + r.despVar + r.ir + r.lucro, r.preco, 1e-9, `${regime} ${ano} ${anexo}`);
        perto(r.nota, r.preco + r.CBS + r.IBS, 1e-9);
        assert.ok(r.preco > r.custo);
      }
    }
  }
});

test('margem alta demais devolve erro em vez de preço absurdo', () => {
  const r = C.calcular(cenario({ trabalho: { margemPct: 95 } }));
  assert.ok(r.erro);
});

test('parcelas: tabela Price e sem juros', () => {
  const p = C.parcelas(1000, 3, 2);
  perto(p.parcela, 1000 * 0.02 / (1 - Math.pow(1.02, -3)));
  perto(C.parcelas(900, 3, 0).parcela, 300);
  assert.equal(C.parcelas(100, 0, 0).n, 1);
});

test('servicos.json: 200 itens e toda classificação aponta para uma redução válida', () => {
  assert.equal(DB.servicos.length, 200);
  for (const s of DB.servicos) {
    assert.ok(s.nbs.length > 0, s.item);
    for (const nb of s.nbs) for (const c of nb.cClassTrib) {
      const R = DB.reducoes[c];
      assert.ok(R, `${s.item} ${c}`);
      assert.ok(R.reducaoIBS >= 0 && R.reducaoIBS <= 100 && R.reducaoCBS >= 0 && R.reducaoCBS <= 100, c);
    }
  }
});

test('alíquotas padrão: CBS 10,4% e IBS 0,10% em 2027 e 2028', () => {
  for (const ano of [2027, 2028]) {
    const A = C.aliquotasAno({}, ano);
    perto(A.cbs, 0.104, 1e-12); perto(A.ibs, 0.001, 1e-12);
    assert.equal(A.alterada, false);
  }
  const r = C.calcular(cenario({ empresa: { regime: 'presumido', rbt12: 0 } }));
  perto(r.cbsAliq, 0.104, 1e-12); perto(r.ibsAliq, 0.001, 1e-12);
});

test('alíquotas alteradas pelo usuário valem só no ano escolhido; vazio volta ao padrão', () => {
  const s = cenario({ empresa: { regime: 'presumido', rbt12: 0 } });
  s.aliquotas = { 2027: { cbs: '9,5', ibs: '0,2' }, 2028: { cbs: '', ibs: '' } };
  const r = C.calcular(s);
  perto(r.cbsAliq, 0.095, 1e-12); perto(r.ibsAliq, 0.002, 1e-12);
  assert.equal(r.aliquotas.alterada, true);
  perto(r.CBS, (r.preco - r.ISS) * 0.095, 1e-9);
  const r28 = C.calcular(s, { ano: 2028 });
  perto(r28.cbsAliq, 0.104, 1e-12);
  assert.equal(r28.aliquotas.alterada, false);
  // valor inválido é ignorado
  s.aliquotas[2027] = { cbs: 'abc', ibs: '150' };
  perto(C.calcular(s).cbsAliq, 0.104, 1e-12);
  perto(C.calcular(s).ibsAliq, 0.001, 1e-12);
});
