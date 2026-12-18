# API no ECS Fargate (x86_64, a mesma arquitetura dos runners do GitLab que buildam a imagem).
#
# Quem publica é o GitLab CI (infra/ci-cd/scripts/deploy-ecs.sh): parte da revisão mais nova desta
# task definition, troca só a imagem (tag = commit) e registra uma revisão nova para o service. Por
# isso o service ignora mudanças de task_definition aqui: um apply não reverte o deploy, e uma mudança
# neste arquivo (variáveis, CPU etc.) só entra no ar no próximo deploy do pipeline.

resource "aws_ecr_repository" "app" {
  name = local.nome

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Mantém as 10 imagens mais recentes"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

resource "aws_cloudwatch_log_group" "app" {
  name              = "/ecs/${local.nome}"
  retention_in_days = 30
}

resource "aws_ecs_cluster" "main" {
  name = local.nome

  setting {
    name  = "containerInsights"
    value = "disabled"
  }
}

resource "aws_ecs_task_definition" "app" {
  family                   = local.nome
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  runtime_platform {
    cpu_architecture        = "X86_64"
    operating_system_family = "LINUX"
  }

  container_definitions = jsonencode([{
    name      = "app"
    image     = "${aws_ecr_repository.app.repository_url}:latest"
    essential = true
    portMappings = [{
      containerPort = 8000
      hostPort      = 8000
      protocol      = "tcp"
    }]
    environment = [
      { name = "AWS_DEFAULT_REGION", value = var.region },
      { name = "DB_HOST", value = aws_db_instance.main.address },
      { name = "DB_NAME", value = aws_db_instance.main.db_name },
      { name = "DB_PORT", value = tostring(aws_db_instance.main.port) },
      { name = "DB_USER", value = aws_db_instance.main.username },
      { name = "S3_BUCKET", value = aws_s3_bucket.evidencias.bucket },
      { name = "S3_PREFIX", value = "certificados/" },
    ]
    secrets = [{
      name      = "DB_PASSWORD"
      valueFrom = "${aws_secretsmanager_secret_version.db.secret_arn}:password::"
    }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.app.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "app"
      }
    }
    mountPoints    = []
    systemControls = []
    volumesFrom    = []
  }])
}

resource "aws_ecs_service" "app" {
  name                              = local.nome
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = "${aws_ecs_task_definition.app.family}:${aws_ecs_task_definition.app.revision}"
  desired_count                     = 1
  launch_type                       = "FARGATE"
  health_check_grace_period_seconds = 60
  availability_zone_rebalancing     = "ENABLED"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = [aws_subnet.public_a.id, aws_subnet.public_b.id]
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.app.arn
    container_name   = "app"
    container_port   = 8000
  }

  lifecycle {
    ignore_changes = [task_definition] # quem troca a revisão é o pipeline
  }

  depends_on = [aws_lb_listener.http]
}
