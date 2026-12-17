# Publica a API e as telas usando o CodeBuild (não precisa de Docker nem Node.js nesta máquina).
#
# Uso (na raiz do projeto, depois de aws login e do terraform apply):
#   powershell -File infra/deploy.ps1            # usa o último commit (HEAD)
#   powershell -File infra/deploy.ps1 -Ref main  # ou outro branch/tag/commit
#
# Só entra o que está commitado: alterações locais sem commit ficam de fora.
param(
    [string]$Ref = "HEAD",
    [string]$Region = "us-east-1"
)
$ErrorActionPreference = "Stop"

$root = (git rev-parse --show-toplevel).Trim()
$tf = Join-Path $root "infra/terraform"
$project = (terraform "-chdir=$tf" output -raw build_project).Trim()
$bucket = (terraform "-chdir=$tf" output -raw build_sources_bucket).Trim()
if (-not $project -or -not $bucket) { throw "Rode o terraform apply antes do deploy." }

$commit = (git -C $root rev-parse --short $Ref).Trim()
$zip = Join-Path ([IO.Path]::GetTempPath()) "treinamentos-$commit.zip"
Write-Host "Empacotando backend/ e frontend/ do commit $commit..."
git -C $root archive --format=zip -o $zip $Ref backend frontend
if ($LASTEXITCODE -ne 0) { throw "git archive falhou." }

aws s3 cp $zip "s3://$bucket/source.zip" --region $Region --only-show-errors
if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar o pacote para o S3." }
Remove-Item $zip

$build = aws codebuild start-build --project-name $project --region $Region `
    --environment-variables-override "name=IMAGE_TAG,value=latest,type=PLAINTEXT" `
    --query "build.id" --output text
if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar o build." }
Write-Host "Build iniciado: $build"

do {
    Start-Sleep -Seconds 20
    $b = aws codebuild batch-get-builds --ids $build --region $Region --query "builds[0].[buildStatus,currentPhase]" --output text
    Write-Host "  $b"
} while ($b -match "IN_PROGRESS")

if ($b -notmatch "^SUCCEEDED") {
    Write-Host "Build falhou. Logs: aws logs tail /codebuild/$($project -replace '-deploy$','') --region $Region --since 1h"
    exit 1
}
Write-Host "Publicado: commit $commit"
Write-Host ("Endereço: " + (terraform "-chdir=$tf" output -raw url))
