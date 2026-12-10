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

**Categorias (4)**

| Categoria | Mínimo | Máximo |
|---|---|---|
| Treinamentos Técnicos e Comportamentais | 10 | 80 |
| Aulas de Inglês | 10 | 80 |
| Treinamentos das regras de negócio | — | 15 |
| Eventos Corporativos e Processos Marlabs | 5 | 15 |

As antigas "Treinamentos Comportamentais" e "Treinamentos dos processos da Marlabs" foram unidas
a "Técnicos" e "Eventos". Bases antigas são migradas automaticamente ao iniciar.

**Funcionário**
- *Meu progresso*: meta anual no formato "26,5 / 100 MDUs" com barra e %, o que falta, mínimos pendentes, horas em análise e um card por categoria com barra de progresso, marcação do mínimo/máximo e status (faltam X para o mínimo / mínimo atingido / máximo atingido).
- *Meus treinamentos*: lista com horas de cada item, filtros por categoria, nome, status e ano. Itens recusados mostram a justificativa e podem ser corrigidos e reenviados; pendentes podem ser cancelados.
- *Enviar certificado*: mesmos campos do form do Pipefy (nome e e-mail vêm do login), com upload obrigatório de UM arquivo (PDF/JPG/PNG, até 10 MB).

**RH**
- *Painel geral*: progresso da empresa no ano (quantos cumpriram a meta, média por funcionário vs. meta, total de MDUs, pendentes), funcionários por faixa de progresso, média por categoria com o mínimo marcado, MDUs aprovados por mês e os mais distantes da meta.
- *Importar planilha*: carga em massa (.xlsx ou .csv) do histórico já realizado. Reconhece as colunas pelo nome (mesmas do form do Pipefy), ajusta sozinho as categorias antigas, ignora linhas já cadastradas (reimportar não duplica) e mostra uma pré-visualização com erros antes de confirmar. Há um modelo para baixar e um exemplo em `exemplos/planilha-exemplo-importacao.xlsx`.
- *Aprovações*: fila de pendentes com filtros (funcionário, nome do treinamento, categoria), aprovação/recusa individual ou em lote. Recusa exige justificativa.
- *Lançar treinamento*: lança para 1 ou N funcionários de uma vez (busca, "selecionar todos" ou colar lista de e-mails/nomes), já aprovado, com lista de presença opcional.
- *Todos os treinamentos*: consulta geral com filtros de funcionário, nome, categoria, status, origem e ano.
- *Funcionários*: matriz funcionário × categoria colorida por situação (abaixo do mínimo / mínimo atingido / máximo atingido) e detalhe de cada pessoa.
- *Categorias e regras*: meta anual (padrão 100 MDUs) e mínimo/máximo por categoria editáveis.

## Premissas do protótipo
- 1 hora = 1 MDU; horas acima do máximo da categoria não contam na pontuação.
- Ciclo anual: a contagem zera em 1º de janeiro; vale a data de conclusão do treinamento (se vazia, a data de envio).
- Meta cumprida = atingir os MDUs do ano (100) **e** o mínimo de cada categoria.
- Login simulado (escolha de perfil). Dados em `data/` (SQLite + arquivos enviados).
