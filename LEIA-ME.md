# Precificador de Serviços: como publicar

Esta pasta é o app completo. Ele funciona em qualquer hospedagem de arquivos estáticos com HTTPS, sem servidor nem banco de dados.

## Onde está publicado

O app é publicado pelo GitHub Pages a partir da branch `main` deste repositório:
https://edsonasantos1.github.io/precificador-servicos/

Para atualizar: troque os arquivos na branch `main` e, antes, mude o valor de `VERSAO` no arquivo `sw.js`, para os celulares baixarem a versão nova. O Pages publica sozinho em 1 a 2 minutos.

## Instalar no celular e no computador

O app é um PWA: instala direto do navegador, sem loja. Ele mesmo mostra o botão **Instalar app** no topo e, no celular, um convite com as instruções do aparelho em uso.

- Android (Chrome, Edge, Samsung Internet): o botão abre a janela de instalação do próprio navegador. Sem ela, o app mostra o caminho pelo menu (⋮ › Instalar app; na Samsung, ☰ › Adicionar página a › Tela inicial).
- iPhone e iPad (Safari, ou Chrome e Edge no iOS 16.4+): Compartilhar › Adicionar à Tela de Início. A Apple não deixa o site abrir essa janela sozinho; o app mostra os passos.
- Firefox no Android: ⋮ › Instalar.
- Computador: Chrome ou Edge (ícone de instalar na barra de endereço) e Safari no Mac (Arquivo › Adicionar ao Dock).
- Link aberto dentro do WhatsApp ou Instagram: o app pede para abrir no navegador antes.

Depois de aberto uma vez, o app funciona sem internet. Quando sai uma versão nova, aparece o aviso "Nova versão do app disponível" com o botão Atualizar. Os dados ficam só no aparelho.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| index.html | Telas do app |
| app.js | Interface (orçamento rápido e configuração da empresa) |
| pwa.js | Botão e convite para instalar, instruções por aparelho, aviso de versão nova e de sem internet |
| calc.js | Motor de cálculo (regimes, transição 2026–2033, reduções) |
| servicos.json | 200 itens da LC 116 com NBS, cClassTrib e reduções |
| sw.js | Funcionamento offline |
| manifest.webmanifest, icon-*.png, apple-touch-icon.png, favicon-32.png | Instalação: nome, cores, atalhos e ícones (inclusive os recortáveis do Android, `icon-maskable-*`) |
| screenshots/ | Imagens mostradas na janela de instalação do Android e do computador |
| termos.html, privacidade.html | Termos de uso e política de privacidade (LGPD) |
| fonts/ | Fontes servidas pelo próprio app (funcionam offline e sem chamar o Google) |
| tests/calc.test.js | Testes automáticos do motor de cálculo |
| tests/pwa.test.js | Testes do manifesto, ícones e da lista de arquivos offline |

As alíquotas padrão por ano (CBS 10,4% e IBS 0,10% em 2027 e 2028) e as tabelas do Simples ficam no topo de `calc.js` (`ANOS` e `SIMPLES`). O usuário pode trocar CBS e IBS de cada ano na tela "Alíquotas de CBS e IBS"; o que ele digita fica guardado no aparelho.

## Testes

Com o Node.js 18 ou mais novo instalado, rode `npm test` nesta pasta. Os testes conferem as tabelas do Simples, cada regime, a transição 2026–2033 e a lista de serviços. No GitHub, eles rodam sozinhos a cada envio (aba Actions). Mude `calc.js` só com os testes passando.
