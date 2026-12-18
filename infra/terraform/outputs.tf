# Usados por infra/deploy.ps1.
output "build_project" {
  value = aws_codebuild_project.deploy.name
}

output "build_sources_bucket" {
  value = aws_s3_bucket.build.bucket
}

output "url" {
  value = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "distribution_id" {
  value = aws_cloudfront_distribution.main.id
}

output "alarmes_topic_arn" {
  value = aws_sns_topic.alarmes.arn
}

# Usado pelo .gitlab-ci.yml (AWS_ROLE_ARN).
output "ci_role_arn" {
  value = aws_iam_role.ci.arn
}

# Usados por infra/criar-admin.ps1 (task avulsa com a mesma task definition da API).
output "ecs_cluster" {
  value = aws_ecs_cluster.main.name
}

output "task_definition" {
  value = aws_ecs_task_definition.app.family
}

output "app_subnet" {
  value = aws_subnet.public_a.id
}

output "app_security_group" {
  value = aws_security_group.app.id
}

output "app_log_group" {
  value = aws_cloudwatch_log_group.app.name
}
