output "server_ip" {
  value = aws_eip.wayfarer.public_ip
}
output "ssh_command" {
  value = "ssh -i ~/.ssh/wayfarer-tf ubuntu@${aws_eip.wayfarer.public_ip}"
}
