# Database backups live outside the server, so losing it does not lose them.
resource "aws_s3_bucket" "backups" {
  bucket = "handcast-backups-${local.account_id}"
}

resource "aws_s3_bucket_public_access_block" "backups" {
  bucket                  = aws_s3_bucket.backups.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id
  rule {
    id     = "expire"
    status = "Enabled"
    filter {}
    expiration {
      days = 30
    }
  }
}

# Generated on creation and sent straight to AWS: it is never written to the state file.
ephemeral "random_password" "database" {
  length  = 40
  special = false
}

resource "aws_ssm_parameter" "database_password" {
  name             = "/handcast/database-password"
  type             = "SecureString"
  value_wo         = ephemeral.random_password.database.result
  value_wo_version = 1 # raise to generate a new one
}
