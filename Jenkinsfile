pipeline {
  agent any
  environment {
    IMAGE = 'anbarasu12/wayfarer'
  }
  stages {
    stage('Test') {
      steps {
        sh 'node -v'
        sh 'node --no-warnings test.js'
      }
    }
    stage('Build image') {
      steps {
        sh 'docker build --pull -t $IMAGE:$BUILD_NUMBER -t $IMAGE:latest .'
      }
    }
    stage('Trivy scan') {
      steps {
        sh '''
          docker run --rm \
            -v /var/run/docker.sock:/var/run/docker.sock \
            -v trivy-cache:/root/.cache \
            aquasec/trivy:latest image \
            --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --no-progress \
            $IMAGE:$BUILD_NUMBER
        '''
      }
    }
    stage('Push image') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
          sh 'echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin'
          sh 'docker push $IMAGE:$BUILD_NUMBER'
          sh 'docker push $IMAGE:latest'
        }
      }
    }
  }
  post {
    always { sh 'docker logout || true' }
  }
}
