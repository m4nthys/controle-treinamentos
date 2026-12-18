data "aws_caller_identity" "current" {}

locals {
  nome  = "treinamentos-${var.ambiente}"
  conta = data.aws_caller_identity.current.account_id
}
