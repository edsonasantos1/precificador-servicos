/* Testes do ditado por voz: como a frase falada vira tarefas e nome do cliente. Rodar com: npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { separarTarefas, limparNome } = require('../voz.js');

test('uma frase vira uma tarefa, com inicial maiúscula', () => {
  assert.deepEqual(separarTarefas('consertar a ventoinha'), ['Consertar a ventoinha']);
});

test('vírgula falada ou escrita separa várias tarefas', () => {
  assert.deepEqual(separarTarefas('consertar a ventoinha vírgula pintar o quarto'), ['Consertar a ventoinha', 'Pintar o quarto']);
  assert.deepEqual(separarTarefas('consertar a ventoinha, pintar o quarto; trocar a tomada.'), ['Consertar a ventoinha', 'Pintar o quarto', 'Trocar a tomada']);
  assert.deepEqual(separarTarefas('limpar o filtro próxima tarefa trocar o gás outra tarefa testar'), ['Limpar o filtro', 'Trocar o gás', 'Testar']);
});

test('a palavra "ponto" no meio da tarefa não separa', () => {
  assert.deepEqual(separarTarefas('instalar ponto de luz na sala'), ['Instalar ponto de luz na sala']);
});

test('fala vazia não cria tarefa', () => {
  assert.deepEqual(separarTarefas('  , ;  '), []);
  assert.deepEqual(separarTarefas(''), []);
});

test('nome do cliente sem pontuação no fim', () => {
  assert.equal(limparNome('  Maria   da Silva. '), 'Maria da Silva');
  assert.equal(limparNome('Padaria Pão Quente'), 'Padaria Pão Quente');
});

test('a tela tem os dois microfones e carrega voz.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('data-voz="o-cliente"'));
  assert.ok(html.includes('data-voz="nova-tarefa" data-voz-modo="tarefas"'));
  assert.ok(html.includes('<script src="voz.js"></script>'));
});
