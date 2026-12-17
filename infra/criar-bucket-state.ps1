# Cria o bucket S3 que guarda o state do Terraform (passo único, antes do primeiro terraform init).
# O Terraform não pode criar o próprio bucket de state, por isso este script fica fora dele.
#
# Uso (na raiz do projeto, depois de aws login):
#   powershell -File infra/criar-bucket-state.ps1
#
# Pode rodar de novo sem problema: se o bucket já existe, só reaplica as configurações.
param(
    [string]$Region = "us-east-1"
)
$ErrorActionPreference = "Stop"

$conta = (aws sts get-caller-identity --query Account --output text).Trim()
if ($LASTEXITCODE -ne 0 -or -not $conta) { throw "Sem credenciais da AWS. Rode aws login antes." }

# O nome tem de bater com o backend em infra/terraform/versions.tf.
$bucket = "treinamentos-tfstate-$conta"

# No PowerShell 5.1, stderr de programa externo com ErrorActionPreference=Stop encerra o script;
# aqui o erro (bucket inexistente) é esperado, então a checagem roda com Continue.
$ErrorActionPreference = "Continue"
aws s3api head-bucket --bucket $bucket --region $Region 2>$null | Out-Null
$existe = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = "Stop"

if ($existe) {
    Write-Host "Bucket $bucket já existe; reaplicando as configurações."
} else {
    Write-Host "Criando o bucket $bucket..."
    # Em us-east-1 a API não aceita LocationConstraint.
    if ($Region -eq "us-east-1") {
        aws s3api create-bucket --bucket $bucket --region $Region | Out-Null
    } else {
        aws s3api create-bucket --bucket $bucket --region $Region `
            --create-bucket-configuration "LocationConstraint=$Region" | Out-Null
    }
    if ($LASTEXITCODE -ne 0) { throw "Falha ao criar o bucket." }
}

function Invoke-Aws {
    aws @args
    if ($LASTEXITCODE -ne 0) { throw "Falhou: aws $($args -join ' ')" }
}

Invoke-Aws s3api put-public-access-block --bucket $bucket --region $Region `
    --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# Versionado: permite voltar a uma versão anterior do state se algo der errado.
Invoke-Aws s3api put-bucket-versioning --bucket $bucket --region $Region `
    --versioning-configuration "Status=Enabled"

Invoke-Aws s3api put-bucket-encryption --bucket $bucket --region $Region `
    --server-side-encryption-configuration '{\"Rules\":[{\"ApplyServerSideEncryptionByDefault\":{\"SSEAlgorithm\":\"AES256\"},\"BucketKeyEnabled\":true}]}'

Invoke-Aws s3api put-bucket-tagging --bucket $bucket --region $Region `
    --tagging '{\"TagSet\":[{\"Key\":\"Project\",\"Value\":\"controle-treinamentos\"},{\"Key\":\"Gerenciado\",\"Value\":\"manual\"}]}'

Write-Host "Pronto: s3://$bucket (privado, versionado, criptografado)."
Write-Host "Próximo passo: terraform -chdir=infra/terraform init -reconfigure"
