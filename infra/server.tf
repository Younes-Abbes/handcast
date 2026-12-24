data "aws_ssm_parameter" "ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

resource "aws_instance" "server" {
  ami                         = data.aws_ssm_parameter.ami.insecure_value
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.server.id]
  iam_instance_profile        = aws_iam_instance_profile.server.name
  associate_public_ip_address = true

  # Runs on the first boot only. Editing it never replaces the server, because the database lives
  # there. To rebuild on purpose: infra/tf.sh apply -replace=aws_instance.server
  user_data = replace(
    file("${path.module}/server-init.sh"),
    "@ARGOCD@",
    file("${path.module}/../deploy/argocd/argocd.yaml"),
  )

  metadata_options {
    http_tokens = "required"
    # Two hops, so External Secrets can use the server's role from inside its pod.
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 30
    encrypted   = true
  }

  tags = { Name = "handcast" }

  lifecycle {
    # Amazon publishes images often. Do not replace the server, and its data, for that.
    ignore_changes = [ami, user_data]
  }
}
