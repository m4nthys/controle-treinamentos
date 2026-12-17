# PostgreSQL. A senha fica no Secrets Manager, gerida pelo próprio RDS.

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

  db_name                     = "treinamentos"
  username                    = "app_admin"
  manage_master_user_password = true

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

  lifecycle {
    # A senha já é gerida pelo RDS desde a criação. O import não traz este campo, e sem o
    # ignore_changes o primeiro apply mandaria um ModifyDBInstance desnecessário para o banco.
    ignore_changes = [manage_master_user_password]
  }
}
