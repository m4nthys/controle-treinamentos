variable "region" {
  description = "Região da AWS."
  type        = string
  default     = "us-east-1"
}

variable "ambiente" {
  description = "Nome do ambiente; entra no nome dos recursos (treinamentos-<ambiente>)."
  type        = string
  default     = "dev"
}
