# PostgreSQL. A senha fica num segredo do Secrets Manager criado aqui, sem rotação automática.
#
# Por que não manage_master_user_password: o segredo gerido pelo RDS troca de senha a cada 7 dias, e
# a API só lê DB_PASSWORD ao iniciar. Depois da troca, as conexões novas falhariam até um novo deploy.
#
# A senha é gerada a cada execução (ephemeral) e só é enviada ao banco e ao segredo quando
# *_wo_version muda; ela não fica gravada no state.
#
# Para trocar a senha: some 1 a local.senha_db_versao, rode o apply e depois reinicie a API com
# "aws ecs update-service --force-new-deployment" (as tasks em execução continuam com a senha antiga). Faça o mesmo se um apply falhar entre a
# criação do banco e a do segredo, deixando os dois com senhas diferentes.

locals {
  senha_db_versao = 1
}

ephemeral "aws_secretsmanager_random_password" "db" {
  password_length     = 32
  exclude_punctuation = true # o RDS recusa / @ " e espaço; sem pontuação não há o que escapar
}

resource "aws_db_subnet_group" "main" {
  name       = local.nome
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]
}

resource "aws_db_instance" "main" {
  identifier     = local.nome
  engine         = "postgres"
  engine_version = "18.3"
  instance_class = "db.t4g.micro"

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name             = "treinamentos"
  username            = "app_admin"
  password_wo         = ephemeral.aws_secretsmanager_random_password.db.random_password
  password_wo_version = local.senha_db_versao

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 7
  backup_window           = "06:00-07:00"
  maintenance_window      = "sun:07:00-sun:08:00"
  copy_tags_to_snapshot   = true

  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${local.nome}-final"
}

resource "aws_secretsmanager_secret" "db" {
  name        = "${local.nome}-db"
  description = "Usuário e senha do PostgreSQL do Controle de Treinamentos (${var.ambiente})"

  # Exclusão imediata: com a janela padrão de 30 dias, recriar o ambiente falharia porque o nome
  # ainda estaria reservado. Se o banco for restaurado de um snapshot, troque a senha (ver acima).
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret.db.id
  secret_string_wo = jsonencode({
    username = aws_db_instance.main.username
    password = ephemeral.aws_secretsmanager_random_password.db.random_password
  })
  secret_string_wo_version = local.senha_db_versao
}
