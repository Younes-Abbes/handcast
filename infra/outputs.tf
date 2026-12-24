output "instance_id" {
  value = aws_instance.server.id
}

output "public_ip" {
  value = aws_eip.server.public_ip
}

output "host" {
  description = "sslip.io resolves this name to the address inside it, so HTTPS works without buying a domain."
  value       = "api.${replace(aws_eip.server.public_ip, ".", "-")}.sslip.io"
}
