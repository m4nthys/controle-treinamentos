# Cria o admin geral (primeiro acesso) com uma task avulsa do ECS, usando a mesma task definition
# da API com o comando trocado por "python -m app.cli admin".
#
# Uso (na raiz do projeto, depois do terraform apply e do primeiro deploy do GitLab CI):
#   powershell -File infra/criar-admin.ps1 -Email nome@empresa.com   # primeira vez
#   powershell -File infra/criar-admin.ps1                           # nova senha para o admin que já existe
#
# A senha provisória sai no log da task e é mostrada aqui. Entre logo em seguida: ela é trocada no
# primeiro acesso e deixa de valer.
param(
    [string]$Email,
    [string]$Region = "us-east-1"
)
$ErrorActionPreference = "Stop"

$root = (git rev-parse --show-toplevel).Trim()
$tf = Join-Path $root "infra/terraform"
function Get-TfOutput([string]$nome) { (terraform "-chdir=$tf" output -raw $nome).Trim() }
$cluster = Get-TfOutput ecs_cluster
$taskdef = Get-TfOutput task_definition
$subnet = Get-TfOutput app_subnet
$sg = Get-TfOutput app_security_group
$logGroup = Get-TfOutput app_log_group
if (-not $cluster -or -not $logGroup) { throw "Rode o terraform apply antes." }

# No PowerShell 5.1 as aspas de um JSON passado na linha de comando se perdem; por isso, arquivo.
$comando = @("python", "-m", "app.cli", "admin")
if ($Email) { $comando += @("--email", $Email) }
$overrides = @{ containerOverrides = @(@{ name = "app"; command = $comando }) } | ConvertTo-Json -Depth 5 -Compress
$arquivo = Join-Path ([IO.Path]::GetTempPath()) "treinamentos-admin.json"
[IO.File]::WriteAllText($arquivo, $overrides)

$task = aws ecs run-task --cluster $cluster --task-definition $taskdef --launch-type FARGATE `
    --network-configuration "awsvpcConfiguration={subnets=[$subnet],securityGroups=[$sg],assignPublicIp=ENABLED}" `
    --overrides "file://$arquivo" --region $Region --query "tasks[0].taskArn" --output text
Remove-Item $arquivo
if ($LASTEXITCODE -ne 0 -or -not $task -or $task -eq "None") { throw "Falha ao iniciar a task." }
Write-Host "Task iniciada. Aguardando terminar (1 a 2 min)..."

aws ecs wait tasks-stopped --cluster $cluster --tasks $task --region $Region
$saida = aws ecs describe-tasks --cluster $cluster --tasks $task --region $Region `
    --query "tasks[0].[containers[0].exitCode,stoppedReason]" --output text
Start-Sleep -Seconds 5 # o log chega ao CloudWatch alguns segundos depois

$id = $task.Split("/")[-1]
$eventos = aws logs get-log-events --log-group-name $logGroup --log-stream-name "app/app/$id" `
    --region $Region --query "events[].message" --output json | ConvertFrom-Json
Write-Host ""
$eventos | ForEach-Object { Write-Host $_ }
Write-Host ""

if ($saida -notmatch "^0\s") {
    Write-Host "A task terminou com erro: $saida"
    exit 1
}
Write-Host ("Endereço: " + (Get-TfOutput url))
