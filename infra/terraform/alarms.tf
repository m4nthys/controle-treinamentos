# Alarmes publicam no tópico SNS. Para receber por e-mail, assine o tópico (ver README).

resource "aws_sns_topic" "alarmes" {
  name = "${local.nome}-alarmes"
}

resource "aws_cloudwatch_metric_alarm" "app_fora_do_ar" {
  alarm_name          = "${local.nome}-app-fora-do-ar"
  alarm_description   = "Nenhum container saudável atrás do load balancer."
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HealthyHostCount"
  statistic           = "Minimum"
  period              = 60
  evaluation_periods  = 3
  comparison_operator = "LessThanThreshold"
  threshold           = 1
  treat_missing_data  = "breaching"
  dimensions = {
    LoadBalancer = aws_lb.main.arn_suffix
    TargetGroup  = aws_lb_target_group.app.arn_suffix
  }
  alarm_actions = [aws_sns_topic.alarmes.arn]
  ok_actions    = [aws_sns_topic.alarmes.arn]
}

resource "aws_cloudwatch_metric_alarm" "app_erros_5xx" {
  alarm_name          = "${local.nome}-app-erros-5xx"
  alarm_description   = "O app respondeu com erro (5xx) mais de 10 vezes em 5 minutos."
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HTTPCode_Target_5XX_Count"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "GreaterThanThreshold"
  threshold           = 10
  treat_missing_data  = "notBreaching"
  dimensions          = { LoadBalancer = aws_lb.main.arn_suffix }
  alarm_actions       = [aws_sns_topic.alarmes.arn]
}

resource "aws_cloudwatch_metric_alarm" "app_cpu_alta" {
  alarm_name          = "${local.nome}-app-cpu-alta"
  alarm_description   = "CPU do container acima de 80% por 15 minutos."
  namespace           = "AWS/ECS"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  comparison_operator = "GreaterThanThreshold"
  threshold           = 80
  dimensions = {
    ClusterName = aws_ecs_cluster.main.name
    ServiceName = aws_ecs_service.app.name
  }
  alarm_actions = [aws_sns_topic.alarmes.arn]
}

resource "aws_cloudwatch_metric_alarm" "banco_cpu_alta" {
  alarm_name          = "${local.nome}-banco-cpu-alta"
  alarm_description   = "CPU do banco acima de 80% por 15 minutos."
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  comparison_operator = "GreaterThanThreshold"
  threshold           = 80
  dimensions          = { DBInstanceIdentifier = aws_db_instance.main.identifier }
  alarm_actions       = [aws_sns_topic.alarmes.arn]
}

resource "aws_cloudwatch_metric_alarm" "banco_pouco_espaco" {
  alarm_name          = "${local.nome}-banco-pouco-espaco"
  alarm_description   = "Menos de 2 GB livres no banco."
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "LessThanThreshold"
  threshold           = 2 * 1024 * 1024 * 1024
  dimensions          = { DBInstanceIdentifier = aws_db_instance.main.identifier }
  alarm_actions       = [aws_sns_topic.alarmes.arn]
}
