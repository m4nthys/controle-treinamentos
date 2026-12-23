# Mars Skill Hub

Sistema para os funcionários enviarem certificados e o RH aprovar e acompanhar a meta anual de MDUs
(1 hora = 1 MDU). Substitui o formulário do Pipefy.

| Pasta | O que é |
|---|---|
| [`backend/`](backend) | API em Python (FastAPI) com PostgreSQL |
| [`frontend/`](frontend) | Telas em React e TypeScript |
| [`docs/deploy-aws.md`](docs/deploy-aws.md) | Implantação: S3 para o site, ECS Fargate para a API |
| [`prototipo/`](prototipo) | Protótipo aprovado, que continua publicado como demo no GitHub Pages e no GitLab Pages |
| [`exemplos/`](exemplos) | Planilhas de exemplo para as importações |

As regras de negócio e os perfis de acesso estão descritos em [`prototipo/README.md`](prototipo/README.md)
e valem para a nova versão.

Só na nova versão: o gestor do RH e o admin podem **editar** os dados de um treinamento aprovado ou em análise
(classificação, nome, instituição, descrição, horas e data). Cada edição fica no histórico, visível no detalhe do
treinamento também para o funcionário. Quem importou, lançou, aprovou, recusou ou editou fica sempre gravado, mas o
nome só aparece para o gestor do RH e o admin. Recusados continuam sendo corrigidos e reenviados por quem enviou.

Também só na nova versão: a **data de conclusão é obrigatória** no envio, no lançamento, na edição e na importação, e
as horas contam no ano dela. O envio de um certificado de outro ano pede confirmação. Registros antigos sem data
continuam contando no ano do envio até serem editados.

## Como rodar

**Com Docker** (sistema completo, com dados de exemplo):

```sh
docker compose up --build
```

Abra http://localhost:8080. A tela de login não mostra contas: nos dados de exemplo, use a senha
`treinamentos2026` com `admin@marlabs.com` (admin geral), `carla.mendes@marlabs.com` (gestor do RH) ou
`ana.souza@marlabs.com` (funcionário).

**Sem Docker**, para desenvolver. Requer [uv](https://docs.astral.sh/uv/) e Node.js 22.12+. O PostgreSQL já vem junto.

```sh
cd backend
uv run dev.py
```

```sh
cd frontend
npm install
npm run dev
```

Abra http://localhost:5173. Para voltar aos dados originais: `uv run dev.py --reset`.
A documentação interativa da API fica em http://localhost:8000/api/docs.

## Testes

| Onde | Comando |
|---|---|
| `backend/` | `uv run pytest` e `uv run ruff check .` |
| `frontend/` | `npm run check` (tipos, lint e testes) |

Rodam a cada envio no GitHub Actions e no GitLab CI. O GitHub também sobe o sistema inteiro com Docker.

## Design system

O sistema segue o Marlabs Design System (`DESIGN.md`), nos temas claro e escuro. O tema começa pelo do
computador e a escolha feita no botão do menu fica salva no navegador; a tela de entrada é sempre clara.

Toda a aparência está em `frontend/src/design` e `frontend/src/ui`. As telas não têm cor, fonte nem
espaçamento próprios, e os testes impedem que isso mude.

| Para mudar | Edite |
|---|---|
| Cores (claro e escuro), fontes, espaços, bordas, sombras | `src/design/tokens.css` |
| Formato de um botão, campo, tabela, cartão | o componente em `src/ui` e o estilo em `src/ui/ui.css` |
| Ícones | `src/ui/icons.tsx` |
| Troca de tema | `src/ui/theme.tsx` (botão) e `index.html` (tema ao abrir) |

Se a designer entregar uma biblioteca de componentes pronta, troque o conteúdo dos componentes de `src/ui`
mantendo os nomes: as telas continuam funcionando sem alteração.

## Estrutura do código

- `backend/app/rules`: regras de negócio puras (metas, limites, importação de funcionários).
- `backend/app/api`: rotas da API e permissões.
- `backend/migrations`: alterações do banco. Nova alteração: `uv run alembic revision -m "descricao"`.
- `frontend/src/api`: chamadas à API. `frontend/src/pages`: uma tela por arquivo.
