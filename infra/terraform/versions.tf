terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  backend "s3" {
    bucket         = "wayfarer-traveling"
    key            = "wayfarer/terraform.tfstate"
    region         = "ap-south-1"
    dynamodb_table = "wayfarer-tf-lock"
    encrypt        = true
  }
}

provider "aws" {
  region = "ap-south-1"
}
