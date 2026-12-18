# Role que o GitLab CI assume para publicar (jobs build-image, deploy-api e deploy-front do
# .gitlab-ci.yml), sem chave de acesso guardada: o job apresenta um token OIDC assinado pelo GitLab,
# e a AWS só aceita o da branch main deste projeto.
#
# Mudanças no Terraform continuam sendo aplicadas à mão.

locals {
  gitlab_host    = "gitlab.dev.monitoralabs.com"
  gitlab_projeto = "marlabs/controle-treinamentos"
  gitlab_branch  = "main"
}

# O provedor OIDC do GitLab é um só para a conta toda e já existe (criado para o HubBench).
data "aws_iam_openid_connect_provider" "gitlab" {
  url = "https://${local.gitlab_host}"
}

resource "aws_iam_role" "ci" {
  name                 = "${local.nome}-ci"
  description          = "GitLab CI (${local.gitlab_projeto}, branch ${local.gitlab_branch}): publica a API e as telas"
  max_session_duration = 3600
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRoleWithWebIdentity"
      Principal = { Federated = data.aws_iam_openid_connect_provider.gitlab.arn }
      Condition = {
        StringEquals = {
          "${local.gitlab_host}:aud" = "https://${local.gitlab_host}"
          "${local.gitlab_host}:sub" = "project_path:${local.gitlab_projeto}:ref_type:branch:ref:${local.gitlab_branch}"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "ci" {
  name = "publicar-api-e-telas"
  role = aws_iam_role.ci.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      # --- API: imagem no ECR e nova revisão da task definition no service ---
      {
        Effect   = "Allow"
        Action   = "ecr:GetAuthorizationToken"
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage",
        ]
        Resource = aws_ecr_repository.app.arn
      },
      {
        # Estas duas ações não aceitam restrição por recurso.
        Effect   = "Allow"
        Action   = ["ecs:DescribeTaskDefinition", "ecs:RegisterTaskDefinition"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["ecs:DescribeServices", "ecs:UpdateService"]
        Resource = aws_ecs_service.app.id
      },
      {
        # A nova revisão da task definition leva as mesmas duas roles da atual.
        Effect    = "Allow"
        Action    = "iam:PassRole"
        Resource  = [aws_iam_role.execution.arn, aws_iam_role.task.arn]
        Condition = { StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" } }
      },
      # --- Telas: bucket do site e invalidação do CloudFront ---
      {
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = aws_s3_bucket.site.arn
      },
      {
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.site.arn}/*"
      },
      {
        Effect   = "Allow"
        Action   = "cloudfront:CreateInvalidation"
        Resource = aws_cloudfront_distribution.main.arn
      },
    ]
  })
}
