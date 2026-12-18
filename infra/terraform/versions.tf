terraform {
  required_version = ">= 1.11" # atributos write-only (senha do banco)

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # O state fica no S3 (versionado e criptografado), com trava no próprio bucket.
  backend "s3" {
    bucket       = "treinamentos-tfstate-974328657193"
    key          = "controle-treinamentos/dev.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project    = "controle-treinamentos"
      Ambiente   = var.ambiente
      Gerenciado = "terraform"
    }
  }
}
