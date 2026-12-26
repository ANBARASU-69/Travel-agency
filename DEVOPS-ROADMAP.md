# Wayfarer Holidays: DevOps Roadmap

## Phase 0: Base (done)
- [x] Code on GitHub
- [x] GitHub Actions runs npm test on every push
- [x] Site deployed on Render

## Phase 1: Docker
- [x] Dockerfile and .dockerignore added
- [x] docker build -t wayfarer .
- [x] Container runs on localhost:8070 (port 8070:8080)
- [x] API answers: /api/admin/me returns 401
- [x] Booking survives docker restart
- [x] Pushed to GitHub

## Phase 2: Image registry
- [x] Docker Hub account
- [x] Push the image by hand
- [x] GitHub Actions builds and pushes on every push

## Phase 3: Jenkins + Trivy
- [x] jenkins/Dockerfile created
- [x] Jenkins running in Docker (localhost:8081)
- [x] Docker Hub credentials stored in Jenkins
- [x] Jenkinsfile: checkout, test, build, Trivy scan, push
- [x] Pipeline fails on HIGH or CRITICAL vulnerabilities
- [x] A push triggers a build

## Phase 4: AWS basics
- [x] Account, MFA on root user
- [x] Billing alert and budget
- [x] IAM user for daily work
- [x] AWS CLI configured
- [x] S3 bucket and DynamoDB table for Terraform state

## Phase 5: Terraform
- [x] EC2, security group, key pair, Elastic IP from code
- [x] terraform destroy works cleanly

## Phase 6: Ansible, Nginx, HTTPS
- [x] Playbook installs Docker and runs the image
- [x] Nginx reverse proxy tested on the server
- [x] HTTPS with a domain (needs a domain)
- [ ] Backup of wayfarer.db to S3

## Phase 7: Monitoring and logging
- [x] Prometheus and Grafana dashboard (uptime, response time)
- [x] Alert fires when the site is down
- [ ] Loki for container logs

## Phase 8: Kubernetes
- [x] Local kind cluster, Deployment and Service
- [x] PersistentVolumeClaim keeps the data after a pod restart
- [x] Readiness and liveness probes on /api/trips
- [ ] Ingress to reach the site

## Phase 9: Helm
- [ ] Helm chart

## Phase 10: ArgoCD
- [ ] Git change updates the cluster

## Phase 11: Join it all up
- [ ] One push goes all the way to AWS
- [ ] README with architecture diagram
