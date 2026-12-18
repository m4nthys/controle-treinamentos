# Mars Skill Hub — protótipo

Protótipo funcional para substituir o formulário/processo do Pipefy.

> Esta pasta fica como referência e demo. O sistema em desenvolvimento (Python + React) está em
> `backend/` e `frontend/`, e as novidades entram só lá.

## Como rodar

Requer apenas o **Node.js 22.13+** (sem `npm install`, sem dependências).

```powershell
cd prototipo
npm start
```

Abra http://localhost:3333 e entre com uma das contas de exemplo mostradas na tela.

| Comando | O que faz |
|---|---|
| `npm run reset` | Volta aos dados de exemplo originais (apaga tudo o que foi criado) |
| `npm run reset:vazio` | Apaga tudo e começa **sem dados de exemplo**, só com as categorias e o admin geral. Mostra a senha provisória do admin no terminal |
| `npm run reset:admin` | Gera uma nova senha provisória para o admin geral, sem mexer no resto |

Para uso real: `npm run reset:vazio`, entre como admin, importe a planilha de funcionários e defina os
gestores do RH. A base de exemplo tem senha conhecida e não deve ser usada com dados reais.

## Demo online (GitHub Pages e GitLab Pages)

A pasta `public/` é publicada automaticamente a cada push na `main`: no GitHub Pages
(`.github/workflows/pages.yml`) e no GitLab Pages (job `pages` em `.gitlab-ci.yml`, na raiz). Sem o servidor, o app entra em
**modo demonstração**: a mesma API roda simulada no navegador (`public/mock-api.js`),
com os mesmos dados de exemplo, e tudo o que é feito fica salvo apenas no navegador de
quem acessa. Há um botão "Restaurar dados de exemplo" na tela de entrada.

## Login e perfis

Não há integração com o AD: cada pessoa entra com e-mail e senha. O perfil fica no cadastro, então
não é preciso escolher nada ao entrar, e cada um vê no menu só o que pode usar.

| Perfil | Minha área (meta, treinamentos, envio) | Gestão do RH | Define gestores | Conta nos resultados |
|---|---|---|---|---|
| Funcionário (inclusive do RH) | sim | — | — | sim |
| Gestor do RH (máximo de 3) | sim | sim | — | sim |
| Admin geral (conta técnica) | — | sim | sim | não |

- **Senha provisória**: gerada ao cadastrar ou importar, aparece uma única vez para o gestor repassar (há download em .csv) e é trocada no primeiro acesso. Quem esquece a senha pede outra a um gestor.
- Só o admin geral altera perfis e gera senha para um gestor do RH. O limite de gestores é `MAX_MANAGERS`, em `public/people.js`.
- As permissões são conferidas no servidor. Senhas são guardadas com scrypt, a sessão dura 12 horas em cookie HttpOnly e 5 senhas erradas bloqueiam o e-mail por 15 minutos.
- Em produção, publique atrás de HTTPS.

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

**Gestão do RH**
- *Funcionários e acesso*: cadastro com nome, e-mail, cargo, gestor e time; edição manual, desativação/reativação, perfil de acesso e senha provisória.
- *Importar planilha de funcionários* (dentro de Funcionários e acesso): recebe a **lista completa** (.xlsx ou .csv) com as colunas Funcionário, E-mail, Cargo e Departamento (líder e gestor são ignorados). Mostra uma conferência antes de gravar:
  - encontrado pelo e-mail → atualizado com os dados da planilha (se só o e-mail mudou, é reconhecido pelo nome);
  - novo → cadastrado com senha provisória;
  - fora da planilha → **desativado** (exige confirmação); quem importa nunca desativa a si mesmo;
  - desativado que volta a aparecer → reativado;
  - linha com erro → ignorada, e a pessoa reconhecida nela não é desativada.

  "Baixar planilha atual" gera o cadastro no mesmo formato, para editar em lote e reenviar. Exemplo em `exemplos/planilha-exemplo-funcionarios.xlsx`.
- *Painel geral*: progresso da empresa no ano (quantos cumpriram a meta, média por funcionário vs. meta, total de MDUs, pendentes), funcionários por faixa de progresso, média por categoria com o mínimo marcado, MDUs aprovados por mês e os mais distantes da meta.
- *Importar treinamentos*: carga em massa (.xlsx ou .csv) do histórico já realizado. Reconhece as colunas pelo nome (mesmas do form do Pipefy), ajusta sozinho as categorias antigas, ignora linhas já cadastradas (reimportar não duplica) e mostra uma pré-visualização com erros antes de confirmar. Há um modelo para baixar e um exemplo em `exemplos/planilha-exemplo-importacao.xlsx`.
- *Aprovações*: fila de pendentes com filtros (funcionário, nome do treinamento, categoria), aprovação/recusa individual ou em lote. Recusa exige justificativa.
- *Lançar treinamento*: lança para 1 ou N funcionários de uma vez (busca, "selecionar todos" ou colar lista de e-mails/nomes), já aprovado, com lista de presença opcional.
- *Todos os treinamentos*: consulta geral com filtros de funcionário, nome, categoria, status, origem e ano.
- *Progresso da empresa*: matriz funcionário × categoria colorida por situação (abaixo do mínimo / mínimo atingido / máximo atingido) e detalhe de cada pessoa.
- *Categorias e regras*: meta anual (padrão 100 MDUs) e mínimo/máximo por categoria editáveis.

## Premissas do protótipo
- 1 hora = 1 MDU; horas acima do máximo da categoria não contam na pontuação.
- Ciclo anual: a contagem zera em 1º de janeiro; vale a data de conclusão do treinamento (se vazia, a data de envio).
- Meta cumprida = atingir os MDUs do ano (100) **e** o mínimo de cada categoria.
- Desativados não entram e ficam fora dos resultados da empresa em **todos os anos** (painel, médias, meses e fila de aprovação). O histórico é mantido e volta a contar se a pessoa for reativada.
- Um gestor do RH desativado perde o perfil de gestor; ao ser reativado, volta como funcionário.
- Dados em `data/` (SQLite + arquivos enviados). Bases criadas antes do login são migradas ao iniciar, com uma cópia em `data/treinamentos.antes-do-login.db`.
