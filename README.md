# Controle de Treinamentos — protótipo

Protótipo funcional para substituir o formulário/processo do Pipefy.

## Como rodar

Requer apenas o **Node.js 22.13+** (sem `npm install`, sem dependências).

```powershell
npm start
```

Abra http://localhost:3333 e escolha um perfil (RH ou funcionário).

Para voltar aos dados de exemplo originais (apaga tudo o que foi criado na demo):

```powershell
npm run reset
```

## Demo online (GitHub Pages)

A pasta `public/` é publicada automaticamente no GitHub Pages a cada push na `main`
(workflow em `.github/workflows/pages.yml`). Sem o servidor, o app entra em
**modo demonstração**: a mesma API roda simulada no navegador (`public/mock-api.js`),
com os mesmos dados de exemplo, e tudo o que é feito fica salvo apenas no navegador de
quem acessa. Há um botão "Restaurar dados de exemplo" na tela de entrada.

## O que tem

**Funcionário**
- *Meu progresso*: MDUs válidos no ano, % da meta mínima, categorias com mínimo atingido, horas em análise e um card por categoria com barra de progresso, marcação do mínimo/máximo e status (faltam X para o mínimo / mínimo atingido / máximo atingido).
- *Meus treinamentos*: lista com horas de cada item, filtros por categoria, nome, status e ano. Itens recusados mostram a justificativa e podem ser corrigidos e reenviados; pendentes podem ser cancelados.
- *Enviar certificado*: mesmos campos do form do Pipefy (nome e e-mail vêm do login), com upload obrigatório de UM arquivo (PDF/JPG/PNG, até 10 MB).

**RH**
- *Aprovações*: fila de pendentes com filtros (funcionário, nome do treinamento, categoria), aprovação/recusa individual ou em lote. Recusa exige justificativa.
- *Lançar treinamento*: lança para 1 ou N funcionários de uma vez (busca, "selecionar todos" ou colar lista de e-mails/nomes), já aprovado, com lista de presença opcional.
- *Todos os treinamentos*: consulta geral com filtros de funcionário, nome, categoria, status, origem e ano.
- *Funcionários*: matriz funcionário × categoria colorida por situação (abaixo do mínimo / mínimo atingido / máximo atingido) e detalhe de cada pessoa.
- *Categorias e regras*: mínimo e máximo por categoria editáveis.

## Premissas do protótipo
- 1 hora = 1 MDU; horas acima do máximo da categoria não contam na pontuação.
- O progresso é por ano (data de conclusão; se vazia, data de envio).
- "Processos da Marlabs" e "Comportamentais" não tinham regra na imagem — ficaram sem mínimo/máximo (editável pelo RH).
- Login simulado (escolha de perfil). Dados em `data/` (SQLite + arquivos enviados).
