variable "my_ip_cidr" {
  description = "your public IP with /32, the only address allowed to SSH"
  type        = string
}
variable "public_key" {
  description = "contents of ~/.ssh/wayfarer-tf.pub"
  type        = string
}
variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "backup_bucket" {
  description = "Globally unique name for the database backup bucket"
  type        = string
}
