#!/bin/sh
# Publica uma imagem no service do ECS Fargate e espera o rollout terminar.
#
# Uso:       deploy-ecs.sh <imagem-com-tag>
# Variáveis: ECS_CLUSTER, ECS_SERVICE, TASK_FAMILY; credenciais da AWS (no CI, via OIDC).
# Precisa:   aws-cli, jq.
#
# Passos:
#   1. copia a revisão MAIS NOVA da família da task definition trocando SÓ a imagem e registra uma
#      revisão nova. Parte da família, e não da revisão em uso no service, para que uma mudança feita
#      pelo Terraform (variáveis, CPU, arquitetura) entre no ar neste deploy;
#   2. aponta o service para a revisão nova;
#   3. espera o service estabilizar;
#   4. confere o rollout: falha se o ECS fez rollback (circuit breaker) ou não completou.
#
# Baseado no deploy-ecs.sh do HubBench (talent-hub-backend/infra/ci-cd/scripts).
set -eu
set -o pipefail

IMAGE="${1:?uso: deploy-ecs.sh <imagem-com-tag>}"
: "${ECS_CLUSTER:?variável ECS_CLUSTER não definida}"
: "${ECS_SERVICE:?variável ECS_SERVICE não definida}"
: "${TASK_FAMILY:?variável TASK_FAMILY não definida}"

TD_FILE=/tmp/task-definition.json
ROLLOUT_CHECKS=60     # 60 verificações x 10 s = até 10 min esperando o rollout
ROLLOUT_INTERVAL=10

# Lê um campo do service. Ex.: describe_service taskDefinition
describe_service() {
  aws ecs describe-services --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE" \
    --query "services[0].$1" --output text
}

echo "==> 1/4 Registrando a nova task definition"
echo "Em uso no service: $(describe_service taskDefinition)"

# O register-task-definition não aceita os campos só de leitura que o describe devolve: remove.
aws ecs describe-task-definition --task-definition "$TASK_FAMILY" --query taskDefinition \
  | jq --arg image "$IMAGE" '
      .containerDefinitions[0].image = $image
      | del(.taskDefinitionArn, .revision, .status, .requiresAttributes,
            .compatibilities, .registeredAt, .registeredBy, .deregisteredAt)' \
  > "$TD_FILE"

NEW_TD=$(aws ecs register-task-definition --cli-input-json "file://$TD_FILE" \
  --query 'taskDefinition.taskDefinitionArn' --output text)
echo "Nova: $NEW_TD ($IMAGE)"

echo "==> 2/4 Atualizando o service"
aws ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" \
  --task-definition "$NEW_TD" > /dev/null

echo "==> 3/4 Aguardando o service estabilizar"
aws ecs wait services-stable --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"

# "Estável" não basta: com circuit breaker, um rollback também termina estável, só que na revisão
# antiga. E o services-stable pode voltar antes de o ECS marcar o rollout como COMPLETED. Por isso
# espera o rollout sair de IN_PROGRESS e confere qual revisão ficou como primária.
echo "==> 4/4 Conferindo o rollout"
for i in $(seq 1 "$ROLLOUT_CHECKS"); do
  STATE=$(describe_service 'deployments[?status==`PRIMARY`] | [0].[taskDefinition, rolloutState]')
  PRIMARY_TD=$(echo "$STATE" | cut -f1)
  ROLLOUT=$(echo "$STATE" | cut -f2)
  [ "$ROLLOUT" = "IN_PROGRESS" ] || break
  echo "Rollout ainda IN_PROGRESS ($i/$ROLLOUT_CHECKS), aguardando ${ROLLOUT_INTERVAL}s..."
  sleep "$ROLLOUT_INTERVAL"
done
echo "Deployment primário: $PRIMARY_TD ($ROLLOUT)"

if [ "$PRIMARY_TD" != "$NEW_TD" ] || [ "$ROLLOUT" != "COMPLETED" ]; then
  echo "ERRO: o deploy falhou ou o ECS fez rollback. Últimos eventos do service:"
  describe_service 'events[:8].[createdAt,message]'
  LOG_GROUP=$(jq -r '.containerDefinitions[0].logConfiguration.options["awslogs-group"] // "?"' "$TD_FILE")
  echo "Logs da API no CloudWatch: $LOG_GROUP"
  exit 1
fi

echo "Deploy concluído: $IMAGE"
