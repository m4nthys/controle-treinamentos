# Implantação na AWS

Frontend estático no **S3 + CloudFront**, API no **ECS Fargate**, banco **PostgreSQL** (RDS) e
certificados em um segundo bucket S3, privado.

```
                     ┌── /*      → bucket S3 do site
navegador → CloudFront
                     └── /api/*  → ALB → ECS Fargate (API) ──→ RDS PostgreSQL
                                                          └──→ bucket S3 dos certificados
```

Site e API no mesmo endereço: sem CORS e sem configuração de endereço no build.

> O ambiente na AWS é criado com o Terraform em [`infra/`](../infra/README.md), que segue este guia; o
> passo a passo para subir, publicar e derrubar está lá. As imagens e o sistema completo são testados
> a cada envio com `docker compose` (`.github/workflows/ci.yml`).

## 1. Banco

- PostgreSQL 18 (versão usada nos testes), sem acesso público; liberar a porta 5432 só para o security group da API.
- Criar o banco `treinamentos`. As tabelas são criadas pela própria API ao iniciar.

## 2. Bucket dos certificados

- Privado (Block Public Access ligado), com criptografia. São documentos pessoais: só a API lê e grava.
- Versionamento é recomendado, porque excluir um lançamento apaga o arquivo.

Permissões da **task role** (a API usa essa função, sem chave de acesso):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::BUCKET-CERTIFICADOS/certificados/*" },
    { "Effect": "Allow", "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET-CERTIFICADOS" }
  ]
}
```

`ListBucket` serve para o S3 responder "não existe" em vez de "acesso negado" quando falta um arquivo.

## 3. API no ECS Fargate

Imagem: `backend/Dockerfile` (usuário sem privilégios, porta **8000**).

```sh
docker build -t CONTA.dkr.ecr.REGIAO.amazonaws.com/treinamentos-api:VERSAO backend
docker push CONTA.dkr.ecr.REGIAO.amazonaws.com/treinamentos-api:VERSAO
```

| Item | Valor |
|---|---|
| Tamanho inicial sugerido | 0,5 vCPU e 1 GB |
| Health check do target group | `GET /api/health` (não depende do banco) |
| Conferir se o banco responde | `GET /api/health/ready` |
| Logs | saída padrão (`awslogs`) |

Variáveis da task (lista completa em [`.env.example`](../.env.example)):

| Variável | Valor |
|---|---|
| `DB_HOST`, `DB_NAME` | endereço do RDS e `treinamentos` |
| `DB_USER`, `DB_PASSWORD` | do Secrets Manager, em `secrets` (ex.: `valueFrom: ARN-DO-SEGREDO:password::`) |
| `S3_BUCKET` | bucket dos certificados |
| `AWS_DEFAULT_REGION` | região do bucket |

- **Várias instâncias** podem rodar juntas: sessões e bloqueio de login ficam no banco, e nada é gravado no disco.
- **Migrações** rodam ao iniciar cada instância, com uma trava para não rodarem duas ao mesmo tempo.
- **Conexões com o banco**: até 10 por instância (`DB_POOL_SIZE` 5, mais 5 em picos).
- Se o segredo do banco tiver **rotação automática**, é preciso um novo deploy do serviço após cada troca:
  a API só lê a senha ao iniciar. Por isso o Terraform do projeto não usa a senha gerida pelo RDS
  (que troca a cada 7 dias) e cria o segredo sem rotação.

## 4. Frontend no S3 + CloudFront

```sh
cd frontend
npm ci
npm run build
aws s3 sync dist/assets s3://BUCKET-SITE/assets --cache-control "public, max-age=31536000, immutable"
aws s3 sync dist s3://BUCKET-SITE --exclude "assets/*" --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id DISTRIBUICAO --paths "/*"
```

Distribuição do CloudFront (HTTPS obrigatório, porque o cookie de sessão só trafega por HTTPS):

| Comportamento | Origem | Configuração |
|---|---|---|
| Padrão (`*`) | bucket do site, privado, com OAC | cache `CachingOptimized`; cabeçalhos `SecurityHeadersPolicy`; objeto raiz `index.html` |
| `/api/*` | ALB interno, via VPC origin | todos os métodos; cache `CachingDisabled`; origin request policy `AllViewerExceptHostHeader` |

Não é preciso regra de redirecionamento para páginas internas: os endereços usam `#` (ex.: `/#/painel`).

**Se a API ficar em outro endereço** (ex.: `treinamentos.empresa.com` e `api.empresa.com`): gere o build com
`VITE_API_URL=https://api.empresa.com` e configure a API com `CORS_ORIGINS=https://treinamentos.empresa.com`.
Os dois precisam ser subdomínios do mesmo domínio; com os endereços padrão `*.cloudfront.net` e
`*.elb.amazonaws.com` o login não funciona.

## 5. Primeiro acesso

Crie o admin geral com uma task avulsa, usando a mesma task definition e trocando o comando
(no ambiente do Terraform, o script [`infra/criar-admin.ps1`](../infra/criar-admin.ps1) faz isso):

```
python -m app.cli admin --email nome@empresa.com
```

A senha provisória sai no log da task. Entre logo em seguida: ela é trocada no primeiro acesso e deixa de valer.
Depois, o admin importa a planilha de funcionários e define os gestores do RH.

O mesmo comando, sem `--email`, gera outra senha se o admin perder a dele.

Não use `sample-data` em produção: as contas de exemplo têm senha conhecida.
