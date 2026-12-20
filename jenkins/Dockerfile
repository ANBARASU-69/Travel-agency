FROM jenkins/jenkins:lts-jdk17
USER root
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
USER jenkins
