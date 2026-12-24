resource "aws_scheduler_schedule" "nightly_stop" {
  name                         = "handcast-nightly-stop"
  description                  = "Stops a forgotten server"
  state                        = var.nightly_stop ? "ENABLED" : "DISABLED"
  schedule_expression          = "cron(0 1 * * ? *)"
  schedule_expression_timezone = "Africa/Tunis"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"
    role_arn = aws_iam_role.nightly_stop.arn
    input    = jsonencode({ InstanceIds = [aws_instance.server.id] })
  }
}

resource "aws_iam_role" "nightly_stop" {
  name = "handcast-nightly-stop"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "scheduler.amazonaws.com" }
      Condition = { StringEquals = { "aws:SourceAccount" = local.account_id } }
    }]
  })
}

resource "aws_iam_role_policy" "nightly_stop" {
  name = "stop-server"
  role = aws_iam_role.nightly_stop.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "ec2:StopInstances"
      Resource = aws_instance.server.arn
    }]
  })
}
