terraform {
  required_version = "~> 1.17"

  # The bucket name holds the account ID, so infra/tf.sh fills it in.
  backend "s3" {
    key          = "main.tfstate"
    region       = "eu-north-1"
    use_lockfile = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }
}

provider "aws" {
  # The account's organization blocks EC2 in the other regions we tried.
  region = "eu-north-1"
  default_tags {
    tags = { project = "handcast", managed_by = "terraform" }
  }
}
