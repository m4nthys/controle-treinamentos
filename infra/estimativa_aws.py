"""Cria as estimativas de custo do Controle de Treinamentos na AWS Pricing Calculator
(versão do console: Billing and Cost Management > Pricing Calculator > Workload estimates).

Uso:  aws login   (uma vez)
      python infra/estimativa_aws.py

Cria duas estimativas em us-east-1: "base" e "robusto" (Multi-AZ + WAF).
Para mudar volumes, edite as premissas abaixo e rode de novo (cria estimativas novas), ou
atualize as que já existem:
      python infra/estimativa_aws.py --atualizar <id-base> <id-robusto>
"""
import json
import math
import subprocess
import sys
import time
from collections import defaultdict
from datetime import datetime

REGION = "us-east-1"
HORAS_MES = 730
RATE_TYPE = "AFTER_DISCOUNTS"  # usa o preço da conta (com descontos negociados, se houver)

# Volumetria informada pelo dev (16/12/2026):
USUARIOS = 300
ARQUIVOS_ANO = 2_224          # certificados enviados no último ano
TAMANHO_ARQUIVO_MB = 10       # pior caso: foto do documento físico
LEITURAS_POR_ARQUIVO = 2      # RH aprova + funcionário consulta
FATOR_USO = USUARIOS / 500    # itens de tráfego foram dimensionados para 500 usuários

VOLUMES = {
    "fargate_vcpu": 0.5,           # vCPU por task (ARM); sugestão do docs/deploy-aws.md
    "fargate_gb": 1,               # GB de memória por task
    "fargate_tasks": 1,
    "alb_lcu_medio": 0.1,          # LCUs médias (tráfego baixo)
    "rds_storage_gb": 20,          # mínimo prático do gp3; sobra para os dados
    "s3_site_gb": 0.1,
    # armazenamento acumulado ao fim do 1º ano, no pior caso
    "s3_evidencias_gb": round(ARQUIVOS_ANO * TAMANHO_ARQUIVO_MB / 1024, 2),
    "s3_put": math.ceil(ARQUIVOS_ANO / 12),
    "s3_get": math.ceil(ARQUIVOS_ANO * LEITURAS_POR_ARQUIVO / 12),
    "cloudfront_gb": 10,           # telas + envio/download das fotos (~5 GB/mês no pior caso)
    "cloudfront_requests": round(1_000_000 * FATOR_USO),
    "emails_mes": round(1_000 * FATOR_USO),
    "segredos": 2,
    "secrets_api_calls": 10_000,
    "logs_gb": 1,
    "alarmes": 5,
    "ecr_gb": 0.5,
    "waf_regras": 5,
}


def aws(*args, ok_errors=()):
    cmd = ["aws", *args, "--region", REGION, "--output", "json"]
    r = subprocess.run(cmd, capture_output=True, text=True, shell=sys.platform == "win32")
    if r.returncode != 0:
        if any(e in r.stderr for e in ok_errors):
            return None
        sys.exit(f"Erro em {' '.join(args[:2])}:\n{r.stderr}")
    return json.loads(r.stdout) if r.stdout.strip() else {}


def criar_estimativa(nome):
    # Contas-membro de uma organização podem não ter permissão para preço com desconto:
    # nesse caso, cai para o preço de tabela (BEFORE_DISCOUNTS).
    est = aws("bcm-pricing-calculator", "create-workload-estimate", "--name", nome,
              "--rate-type", RATE_TYPE, ok_errors=("DISALLOWED_RATE",))
    if est is None:
        print(f"(conta sem permissão para {RATE_TYPE}; usando preço de tabela)")
        est = aws("bcm-pricing-calculator", "create-workload-estimate", "--name", nome,
                  "--rate-type", "BEFORE_DISCOUNTS")
    return est


def itens(robusto):
    v = VOLUMES
    pg = "CreateDBInstance:0014"  # operação do RDS para PostgreSQL
    lista = [
        # grupo, serviço, usageType, operation, quantidade/mês
        ("Front", "AmazonCloudFront", "US-DataTransfer-Out-Bytes", "", v["cloudfront_gb"]),
        ("Front", "AmazonCloudFront", "US-Requests-Tier2-HTTPS", "", v["cloudfront_requests"]),
        ("Front", "AmazonS3", "TimedStorage-ByteHrs", "", v["s3_site_gb"]),
        ("Back", "AmazonECS", "USE1-Fargate-ARM-vCPU-Hours:perCPU", "", v["fargate_vcpu"] * v["fargate_tasks"] * HORAS_MES),
        ("Back", "AmazonECS", "USE1-Fargate-ARM-GB-Hours", "", v["fargate_gb"] * v["fargate_tasks"] * HORAS_MES),
        ("Back", "AWSELB", "LoadBalancerUsage", "LoadBalancing:Application", HORAS_MES),
        ("Back", "AWSELB", "LCUUsage", "LoadBalancing:Application", v["alb_lcu_medio"] * HORAS_MES),
        ("Back", "AmazonVPC", "USE1-PublicIPv4:InUseAddress", "", v["fargate_tasks"] * HORAS_MES),
        ("Back", "AmazonECR", "TimedStorage-ByteHrs", "", v["ecr_gb"]),
        ("Dados", "AmazonS3", "TimedStorage-ByteHrs", "", v["s3_evidencias_gb"]),
        ("Dados", "AmazonS3", "Requests-Tier1", "", v["s3_put"]),
        ("Dados", "AmazonS3", "Requests-Tier2", "", v["s3_get"]),
        ("Suporte", "AmazonSES", "Recipients", "Send", v["emails_mes"]),
        ("Suporte", "AWSSecretsManager", "USE1-AWSSecretsManager-Secrets", "", v["segredos"]),
        ("Suporte", "AWSSecretsManager", "USE1-AWSSecretsManagerAPIRequest", "", v["secrets_api_calls"]),
        ("Suporte", "AmazonCloudWatch", "USE1-DataProcessing-Bytes", "PutLogEvents", v["logs_gb"]),
        ("Suporte", "AmazonCloudWatch", "CW:AlarmMonitorUsage", "", v["alarmes"]),
        ("Suporte", "AmazonRoute53", "HostedZone", "", 1),
    ]
    if robusto:
        lista += [
            ("Dados", "AmazonRDS", "Multi-AZUsage:db.t4g.micro", pg, HORAS_MES),
            ("Dados", "AmazonRDS", "RDS:Multi-AZ-GP3-Storage", pg, v["rds_storage_gb"]),
            ("Front", "awswaf", "USE1-WebACL", "", 1),
            ("Front", "awswaf", "USE1-Rule", "", v["waf_regras"]),
            ("Front", "awswaf", "USE1-Request", "", v["cloudfront_requests"]),
        ]
    else:
        lista += [
            ("Dados", "AmazonRDS", "InstanceUsage:db.t4g.micro", pg, HORAS_MES),
            ("Dados", "AmazonRDS", "RDS:GP3-Storage", pg, v["rds_storage_gb"]),
        ]
    return lista


def criar(nome, robusto, conta):
    est = criar_estimativa(nome)
    est_id = est["id"]
    usage = [
        {"serviceCode": s, "usageType": u, "operation": o, "key": f"item{i}", "group": g,
         "usageAccountId": conta, "amount": round(q, 4)}
        for i, (g, s, u, o, q) in enumerate(itens(robusto))
    ]
    for i in range(0, len(usage), 25):
        r = aws("bcm-pricing-calculator", "batch-create-workload-estimate-usage",
                "--workload-estimate-id", est_id, "--usage", json.dumps(usage[i:i + 25]))
        for e in r.get("errors", []):
            print(f"  ! item recusado ({e.get('key')}): {e.get('errorMessage')}")

    relatorio(nome, est_id)


def atualizar(est_id, robusto):
    novos = {(s_, u, g): q for g, s_, u, o, q in itens(robusto)}
    atuais = aws("bcm-pricing-calculator", "list-workload-estimate-usage",
                 "--workload-estimate-id", est_id, "--max-results", "100")["items"]
    mudancas = []
    for l in atuais:
        k = (l["serviceCode"], l["usageType"], l.get("group"))
        if k not in novos:
            sys.exit(f"Item sem correspondência nas premissas: {k}")
        q = round(novos[k], 4)
        if abs(q - l["quantity"]["amount"]) > 1e-9:
            mudancas.append({"id": l["id"], "amount": q})
            print(f"  {k[2]:8} {k[0]:18} {k[1]:38} {l['quantity']['amount']:>12,.2f} -> {q:,.2f}")
    if mudancas:
        r = aws("bcm-pricing-calculator", "batch-update-workload-estimate-usage",
                "--workload-estimate-id", est_id, "--usage", json.dumps(mudancas))
        for e in r.get("errors", []):
            print(f"  ! item recusado ({e.get('id')}): {e.get('errorMessage')}")
    nome = aws("bcm-pricing-calculator", "get-workload-estimate", "--identifier", est_id)["name"]
    relatorio(nome, est_id)


def relatorio(nome, est_id):
    for _ in range(30):  # aguarda o cálculo
        st = aws("bcm-pricing-calculator", "get-workload-estimate", "--identifier", est_id)
        if st.get("status") != "UPDATING":
            break
        time.sleep(5)

    linhas = aws("bcm-pricing-calculator", "list-workload-estimate-usage",
                 "--workload-estimate-id", est_id, "--max-results", "100")["items"]
    por_grupo = defaultdict(float)
    print(f"\n== {nome}  (status: {st.get('status')}, id: {est_id})")
    for l in sorted(linhas, key=lambda x: (x.get("group", ""), x["serviceCode"])):
        custo = float(l.get("cost") or 0)
        por_grupo[l.get("group", "")] += custo
        print(f"  {l.get('group',''):8} {l['serviceCode']:18} {l['usageType']:38} "
              f"{l['quantity']['amount']:>12,.2f}  US$ {custo:8.2f}  {l.get('status','')}")
    for g, c in sorted(por_grupo.items()):
        print(f"  Subtotal {g:8} US$ {c:8.2f}")
    total = sum(por_grupo.values())
    print(f"  TOTAL MENSAL     US$ {total:8.2f}   (anual: US$ {total * 12:,.2f})")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "--atualizar":
        atualizar(sys.argv[2], False)
        atualizar(sys.argv[3], True)
        sys.exit()
    conta = aws("sts", "get-caller-identity")["Account"]
    data = datetime.now().strftime("%Y-%m-%d")
    # O nome só aceita letras, números e hífen.
    criar(f"ControleTreinamentos-base-{data}", False, conta)
    criar(f"ControleTreinamentos-robusto-MultiAZ-WAF-{data}", True, conta)
