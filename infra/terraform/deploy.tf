# CodeBuild que publica a API e as telas a partir do .zip enviado por infra/deploy.ps1.

resource "aws_cloudwatch_log_group" "build" {
  name              = "/codebuild/${local.nome}"
  retention_in_days = 30
}

resource "aws_codebuild_project" "deploy" {
  name           = "${local.nome}-deploy"
  description    = "Build da API e das telas do Controle de Treinamentos"
  service_role   = aws_iam_role.build.arn
  build_timeout  = 30
  queued_timeout = 480

  source {
    type      = "S3"
    location  = "${aws_s3_bucket.build.bucket}/source.zip"
    buildspec = file("${path.module}/buildspec.yml")
  }

  artifacts {
    type = "NO_ARTIFACTS"
  }

  environment {
    type            = "ARM_CONTAINER"
    image           = "aws/codebuild/amazonlinux-aarch64-standard:3.0"
    compute_type    = "BUILD_GENERAL1_SMALL"
    privileged_mode = true # docker build

    environment_variable {
      name  = "ECR_REPOSITORY_URL"
      value = aws_ecr_repository.app.repository_url
    }
    environment_variable {
      name  = "SITE_BUCKET"
      value = aws_s3_bucket.site.bucket
    }
    environment_variable {
      name  = "DISTRIBUTION_ID"
      value = aws_cloudfront_distribution.main.id
    }
    environment_variable {
      name  = "ECS_CLUSTER"
      value = aws_ecs_cluster.main.name
    }
    environment_variable {
      name  = "ECS_SERVICE"
      value = aws_ecs_service.app.name
    }
  }

  logs_config {
    cloudwatch_logs {
      group_name = aws_cloudwatch_log_group.build.name
    }
  }
}
