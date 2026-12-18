#!/bin/sh
# Builda a imagem da API (backend/Dockerfile) para linux/amd64 e, se PUSH_IMAGE=true, envia ao ECR
# com as tags <commit> e latest.
#
# Uso:       build-image.sh   (na raiz do repositório)
# Variáveis: ECR_REPO, IMAGE_TAG; para o push também ECR_REGISTRY, AWS_REGION e credenciais da AWS
#            (no CI, via OIDC).
# Precisa:   docker; aws-cli só para o push.
set -eu
set -o pipefail

: "${ECR_REPO:?variável ECR_REPO não definida}"
: "${IMAGE_TAG:?variável IMAGE_TAG não definida}"

# A task do ECS roda em X86_64 (infra/terraform/ecs.tf). Se o runner for de outra arquitetura,
# o build abaixo falha num RUN com "exec format error".
docker info --format 'Docker do runner: {{.OSType}}/{{.Architecture}}'

echo "==> Build de $ECR_REPO:$IMAGE_TAG"
docker build --platform linux/amd64 -t "$ECR_REPO:$IMAGE_TAG" -t "$ECR_REPO:latest" backend

if [ "${PUSH_IMAGE:-false}" != "true" ]; then
  echo "Imagem buildada, sem push (push e deploy só na main)."
  exit 0
fi

echo "==> Push para o ECR"
: "${ECR_REGISTRY:?variável ECR_REGISTRY não definida}"
: "${AWS_REGION:?variável AWS_REGION não definida}"
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY"
docker push "$ECR_REPO:$IMAGE_TAG"
docker push "$ECR_REPO:latest"
