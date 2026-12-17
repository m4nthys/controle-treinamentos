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
