# Infraestrutura na AWS (ambiente dev)

Tudo em `us-east-1`, com recursos nomeados `treinamentos-dev-*` e a tag `Project=controle-treinamentos`.

```text
Navegador -> CloudFront -> /api/*  -> VPC origin -> ALB interno -> ECS Fargate (API) -> RDS PostgreSQL
                        -> o resto -> S3 (telas)                                    -> S3 (certificados)
```

| Arquivo | Para que serve |
| --- | --- |
| `criar-bucket-state.ps1` | Cria o bucket S3 do state do Terraform (uma vez só) |
| `terraform/` | Toda a infraestrutura |
| `ci-cd/scripts/` | Build e deploy usados pelo GitLab CI (`.gitlab-ci.yml`) |
| `deploy.ps1` | **Obsoleto, não use**: publicava pelo CodeBuild, em ARM. Será removido com o CodeBuild |
| `criar-admin.ps1` | Cria o admin geral (primeiro acesso) ou gera nova senha provisória para ele |
| `estimativa_aws.py` | Gera as estimativas de custo no AWS Pricing Calculator |

Para trocar o endereço `*.cloudfront.net` por um nome da Marlabs, veja
[`docs/dominio-personalizado.md`](../docs/dominio-personalizado.md).

## Subir do zero

Na raiz do projeto, no PowerShell:

```powershell
# 1. Credenciais
aws login

# 2. Bucket do state (o Terraform não cria o próprio bucket de state)
powershell -File infra/criar-bucket-state.ps1

# 3. Terraform: -reconfigure porque a pasta .terraform local pode guardar o backend antigo
terraform -chdir=infra/terraform init -reconfigure
terraform -chdir=infra/terraform plan -out=dev.tfplan   # só deve haver "to add", nada de change/destroy
terraform -chdir=infra/terraform apply dev.tfplan       # 15 a 25 min (CloudFront e RDS são os mais lentos)

# 4. Primeira publicação da API e das telas: no GitLab, Build > Pipelines > Run pipeline, na main

# 5. Admin geral: mostra a senha provisória e o endereço do sistema
powershell -File infra/criar-admin.ps1 -Email nome@empresa.com
```

Entre o passo 3 e o 4, o serviço ECS ainda não tem imagem no ECR: as tasks falham e o alarme
`treinamentos-dev-app-fora-do-ar` dispara. É esperado; o pipeline resolve. Um pipeline iniciado à
mão roda todos os jobs, mesmo sem mudança nos arquivos.

No passo 5, entre logo com a senha provisória: ela é trocada no primeiro acesso e deixa de valer.
Depois, o admin importa a planilha de funcionários e define os gestores do RH. Se o admin perder a
senha, rode `criar-admin.ps1` sem `-Email` para gerar outra. Não carregue `sample-data` aqui: as
contas de exemplo têm senha conhecida.

## Senha do banco

Fica no segredo `treinamentos-dev-db` do Secrets Manager, criado pelo Terraform, **sem rotação
automática**. A API só lê a senha ao iniciar; com rotação, ela perderia o acesso ao banco a cada
troca. A senha não fica no state do Terraform.

Para trocar a senha, some 1 a `senha_db_versao` em `terraform/rds.tf`, rode `plan` e `apply` e
reinicie a API, porque as tasks que já estão rodando continuam com a senha antiga:

```powershell
aws ecs update-service --cluster treinamentos-dev --service treinamentos-dev --force-new-deployment
```

## Alarmes por e-mail

Os alarmes publicam no tópico SNS `treinamentos-dev-alarmes`. Para receber por e-mail:

```powershell
$topic = terraform -chdir=infra/terraform output -raw alarmes_topic_arn
aws sns subscribe --topic-arn $topic --protocol email --notification-endpoint <e-mail>
```

A AWS envia um e-mail de confirmação; a assinatura só vale depois de confirmada.

## Publicar uma nova versão (GitLab CI)

Pelo `.gitlab-ci.yml`, no mesmo modelo do HubBench:

| Onde | O que roda |
| --- | --- |
| Merge request (ou branch sem MR) | testes do backend e das telas; build da imagem da API, **sem push** |
| `main` | testes; build e push da imagem no ECR (tags `<commit>` e `latest`); deploy da API no ECS e das telas no S3/CloudFront |

- Cada job só roda quando muda o que ele usa: mudança só nas telas não rebuilda a API, e vice-versa.
- Não há promoção de imagem: com um ambiente só, cada merge na `main` gera um build novo.
- O `deploy-api` registra uma revisão nova da task definition com a imagem do commit, espera o
  rollout e **falha se o ECS fizer rollback** (a API não subiu). Os eventos do service aparecem no
  log do job; os da API, no log group `/ecs/treinamentos-dev`.
- Para publicar de novo sem mudar nada: Build > Pipelines > Run pipeline, na `main`.

O pipeline entra na AWS por OIDC, sem chave guardada, com a role `treinamentos-dev-ci`
(`terraform/cicd.tf`). Ela só aceita a branch `main` deste projeto e só pode publicar a API e as
telas. Mantenha a `main` protegida no GitLab: quem faz push nela publica no ambiente.

Mudanças em `terraform/` não são aplicadas pelo pipeline: rode `plan` e `apply` à mão. Uma mudança
na task definition (variáveis, CPU, memória) só entra no ar no próximo deploy da API, porque quem
troca a revisão em uso no service é o pipeline.

Para voltar uma versão, rode de novo o job `deploy-api` de um pipeline antigo da `main`: a imagem
daquele commit continua no ECR (ficam as 10 mais recentes).

## Derrubar o ambiente

O banco tem proteção contra exclusão e, ao ser excluído, gera o snapshot `treinamentos-dev-final`.
Para derrubar tudo, desligue a proteção primeiro (`deletion_protection = false` em
`terraform/rds.tf`, depois `apply`), esvazie os buckets S3 (inclusive as versões antigas) e o
repositório do ECR, e só então rode `terraform destroy`. O bucket do state não é
gerido pelo Terraform: apague-o à mão, se for o caso.

O segredo da senha é apagado na hora, sem a janela de recuperação de 30 dias, para o ambiente
poder ser recriado com o mesmo nome. Se um dia o banco for restaurado do snapshot
`treinamentos-dev-final`, troque a senha como descrito acima.
