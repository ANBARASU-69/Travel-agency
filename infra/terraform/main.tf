data "aws_vpc" "default" {
  default = true
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

resource "aws_key_pair" "wayfarer" {
  key_name   = "wayfarer-tf-key"
  public_key = var.public_key
}

resource "aws_security_group" "wayfarer" {
  name        = "wayfarer-tf-sg"
  description = "Wayfarer web server"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "SSH from my IP only"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }
  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = { Name = "wayfarer-tf-sg" }
}

resource "aws_instance" "wayfarer" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.wayfarer.key_name
  vpc_security_group_ids = [aws_security_group.wayfarer.id]

  root_block_device {
    volume_size = 10
    volume_type = "gp3"
  }
  tags = { Name = "wayfarer-tf" }
}

resource "aws_eip" "wayfarer" {
  instance = aws_instance.wayfarer.id
  domain   = "vpc"
  tags     = { Name = "wayfarer-tf" }
}
