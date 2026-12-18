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
| `deploy.ps1` | Publica a API e as telas de um commit, pelo CodeBuild |
| `criar-admin.ps1` | Cria o admin geral (primeiro acesso) ou gera nova senha provisória para ele |
| `estimativa_aws.py` | Gera as estimativas de custo no AWS Pricing Calculator |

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

# 4. Primeira publicação da API e das telas
powershell -File infra/deploy.ps1

# 5. Admin geral: mostra a senha provisória e o endereço do sistema
powershell -File infra/criar-admin.ps1 -Email nome@empresa.com
```

Entre o passo 3 e o 4, o serviço ECS ainda não tem imagem no ECR: as tasks falham e o alarme
`treinamentos-dev-app-fora-do-ar` dispara. É esperado; o `deploy.ps1` resolve.

No passo 5, entre logo com a senha provisória: ela é trocada no primeiro acesso e deixa de valer.
Depois, o admin importa a planilha de funcionários e define os gestores do RH. Se o admin perder a
senha, rode `criar-admin.ps1` sem `-Email` para gerar outra. Não carregue `sample-data` aqui: as
contas de exemplo têm senha conhecida.

## Senha do banco

Fica no segredo `treinamentos-dev-db` do Secrets Manager, criado pelo Terraform, **sem rotação
automática**. A API só lê a senha ao iniciar; com rotação, ela perderia o acesso ao banco a cada
troca. A senha não fica no state do Terraform.

Para trocar a senha, some 1 a `senha_db_versao` em `terraform/rds.tf`, rode `plan` e `apply` e
depois o `deploy.ps1`, porque as tasks que já estão rodando continuam com a senha antiga.

## Alarmes por e-mail

Os alarmes publicam no tópico SNS `treinamentos-dev-alarmes`. Para receber por e-mail:

```powershell
$topic = terraform -chdir=infra/terraform output -raw alarmes_topic_arn
aws sns subscribe --topic-arn $topic --protocol email --notification-endpoint <e-mail>
```

A AWS envia um e-mail de confirmação; a assinatura só vale depois de confirmada.

## Publicar uma nova versão

```powershell
powershell -File infra/deploy.ps1            # último commit (HEAD)
powershell -File infra/deploy.ps1 -Ref main  # ou outro branch/tag/commit
```

Só entra o que está commitado.

## Derrubar o ambiente

O banco tem proteção contra exclusão e, ao ser excluído, gera o snapshot `treinamentos-dev-final`.
Para derrubar tudo, desligue a proteção primeiro (`deletion_protection = false` em
`terraform/rds.tf`, depois `apply`), esvazie os buckets S3 (inclusive as versões antigas) e o
repositório do ECR, e só então rode `terraform destroy`. O bucket do state não é
gerido pelo Terraform: apague-o à mão, se for o caso.

O segredo da senha é apagado na hora, sem a janela de recuperação de 30 dias, para o ambiente
poder ser recriado com o mesmo nome. Se um dia o banco for restaurado do snapshot
`treinamentos-dev-final`, troque a senha como descrito acima.
