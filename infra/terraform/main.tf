terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "environment" {
  type        = string
  description = "Target deployment environment (dev, stage, prod)"
  validation {
    condition     = contains(["dev", "stage", "prod"], var.environment)
    error_message = "environment must be one of dev, stage, prod"
  }
}

variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "solver_cpu_count" {
  type    = number
  default = 4
}

provider "aws" {
  region = var.aws_region
}

locals {
  name_prefix = "slotly-${var.environment}"
  common_tags = {
    Project     = "slotly"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

resource "aws_s3_bucket" "artifacts" {
  bucket = "${local.name_prefix}-artifacts"
  tags   = local.common_tags
}

resource "aws_s3_bucket_versioning" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_secretsmanager_secret" "runtime" {
  name = "${local.name_prefix}/runtime"
  tags = local.common_tags
}

resource "aws_ecs_cluster" "main" {
  name = "${local.name_prefix}-cluster"
  tags = local.common_tags
}

resource "aws_cloudwatch_log_group" "services" {
  for_each          = toset(["web", "api", "worker", "solver"])
  name              = "/slotly/${var.environment}/${each.key}"
  retention_in_days = var.environment == "prod" ? 30 : 7
  tags              = local.common_tags
}

# Logical service definitions mapped to ECS/Fargate or EKS workloads:
# - web: Next.js App Router (apps/web)
# - api: NestJS modular monolith (apps/api)
# - worker: BullMQ job & outbox processors (apps/worker)
# - solver: Python OR-Tools CP-SAT CPU-dedicated pool (services/solver)
# - mongo_uri / redis_url: Managed MongoDB Atlas Replica Set & Redis Cluster stored in aws_secretsmanager_secret.runtime
output "cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "artifacts_bucket" {
  value = aws_s3_bucket.artifacts.bucket
}

output "runtime_secret_arn" {
  value = aws_secretsmanager_secret.runtime.arn
}
