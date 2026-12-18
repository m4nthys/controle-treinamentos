# A AWS cria estes recursos sozinha (com a VPC e com o VPC origin do CloudFront), então o
# default_tags do provider não chega neles. Aqui o Terraform gere só a tag Project, não o recurso.

data "aws_security_group" "cloudfront_vpc_origin" {
  vpc_id = aws_vpc.main.id
  name   = "CloudFront-VPCOrigins-Service-SG"

  # Este security group só aparece depois que o VPC origin fica pronto. Sem o depends_on, num
  # apply do zero a busca roda logo depois da VPC e falha por não encontrar o grupo.
  depends_on = [aws_cloudfront_vpc_origin.alb]
}

locals {
  recursos_criados_pela_aws = {
    default_acl      = aws_vpc.main.default_network_acl_id
    default_sg       = aws_vpc.main.default_security_group_id
    main_route_table = aws_vpc.main.main_route_table_id
    cloudfront_sg    = data.aws_security_group.cloudfront_vpc_origin.id
  }
}

resource "aws_ec2_tag" "project" {
  for_each = local.recursos_criados_pela_aws

  resource_id = each.value
  key         = "Project"
  value       = "controle-treinamentos"
}
