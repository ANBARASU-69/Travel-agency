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
- [ ] GitHub Actions builds and pushes on every push
