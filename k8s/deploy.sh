#!/bin/bash

# Kubernetes Deployment Script for Digital Loyalty Card Platform
# Usage: ./deploy.sh [environment] [action]
# Environment: dev, staging, prod
# Action: deploy, update, rollback, delete

set -e

# Configuration
NAMESPACE="laas"
APP_NAME="loyalty-app"
REGISTRY="ghcr.io/your-org"
VERSION=${VERSION:-"latest"}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check if kubectl is installed
    if ! command -v kubectl &> /dev/null; then
        log_error "kubectl is not installed"
        exit 1
    fi
    
    # Check if helm is installed (optional)
    if ! command -v helm &> /dev/null; then
        log_warning "helm is not installed (optional)"
    fi
    
    # Check cluster connection
    if ! kubectl cluster-info &> /dev/null; then
        log_error "Cannot connect to Kubernetes cluster"
        exit 1
    fi
    
    log_success "Prerequisites check passed"
}

create_namespace() {
    log_info "Creating namespace and resources..."
    kubectl apply -f namespace.yaml
    log_success "Namespace created"
}

deploy_database() {
    log_info "Deploying database services..."
    kubectl apply -f database.yaml
    
    # Wait for database to be ready
    log_info "Waiting for PostgreSQL to be ready..."
    kubectl wait --for=condition=ready pod -l app=postgres -n $NAMESPACE --timeout=300s
    
    log_info "Waiting for Redis to be ready..."
    kubectl wait --for=condition=ready pod -l app=redis -n $NAMESPACE --timeout=300s
    
    log_success "Database services deployed"
}

deploy_backend() {
    log_info "Deploying backend service..."
    
    # Update image tag if version is specified
    if [ "$VERSION" != "latest" ]; then
        sed -i "s|image: $REGISTRY/laas-backend:latest|image: $REGISTRY/laas-backend:$VERSION|g" backend.yaml
    fi
    
    kubectl apply -f backend.yaml
    
    # Wait for backend to be ready
    log_info "Waiting for backend to be ready..."
    kubectl wait --for=condition=ready pod -l app=backend -n $NAMESPACE --timeout=300s
    
    log_success "Backend service deployed"
}

deploy_frontend() {
    log_info "Deploying frontend service..."
    
    # Update image tag if version is specified
    if [ "$VERSION" != "latest" ]; then
        sed -i "s|image: $REGISTRY/laas-frontend:latest|image: $REGISTRY/laas-frontend:$VERSION|g" frontend.yaml
    fi
    
    kubectl apply -f frontend.yaml
    
    # Wait for frontend to be ready
    log_info "Waiting for frontend to be ready..."
    kubectl wait --for=condition=ready pod -l app=frontend -n $NAMESPACE --timeout=300s
    
    log_success "Frontend service deployed"
}

deploy_ingress() {
    log_info "Deploying ingress configuration..."
    
    # Check if cert-manager is installed
    if kubectl get crd certificates.cert-manager.io &> /dev/null; then
        kubectl apply -f ingress.yaml
        log_success "Ingress deployed with SSL certificates"
    else
        log_warning "cert-manager not found, deploying ingress without SSL"
        # Create a version without cert-manager annotations
        sed '/cert-manager/d' ingress.yaml | kubectl apply -f -
    fi
}

run_migrations() {
    log_info "Running database migrations..."
    
    # Get a backend pod name
    BACKEND_POD=$(kubectl get pods -n $NAMESPACE -l app=backend -o jsonpath='{.items[0].metadata.name}')
    
    if [ -n "$BACKEND_POD" ]; then
        kubectl exec -n $NAMESPACE $BACKEND_POD -- npx prisma migrate deploy
        log_success "Database migrations completed"
    else
        log_error "No backend pod found for running migrations"
        exit 1
    fi
}

check_health() {
    log_info "Checking application health..."
    
    # Check backend health
    BACKEND_SERVICE=$(kubectl get svc -n $NAMESPACE backend-service -o jsonpath='{.spec.clusterIP}')
    if kubectl run --rm -i --tty health-check --image=curlimages/curl --restart=Never -- curl -f http://$BACKEND_SERVICE:5000/api/health; then
        log_success "Backend health check passed"
    else
        log_error "Backend health check failed"
    fi
    
    # Check frontend health
    FRONTEND_SERVICE=$(kubectl get svc -n $NAMESPACE frontend-service -o jsonpath='{.spec.clusterIP}')
    if kubectl run --rm -i --tty health-check --image=curlimages/curl --restart=Never -- curl -f http://$FRONTEND_SERVICE:80/health; then
        log_success "Frontend health check passed"
    else
        log_error "Frontend health check failed"
    fi
}

show_status() {
    log_info "Application Status:"
    echo
    kubectl get all -n $NAMESPACE
    echo
    kubectl get ingress -n $NAMESPACE
    echo
    kubectl get pvc -n $NAMESPACE
}

show_logs() {
    log_info "Recent logs:"
    echo
    echo "Backend logs:"
    kubectl logs -n $NAMESPACE -l app=backend --tail=20
    echo
    echo "Frontend logs:"
    kubectl logs -n $NAMESPACE -l app=frontend --tail=20
}

rollback() {
    log_info "Rolling back deployment..."
    
    # Rollback backend
    kubectl rollout undo deployment/backend -n $NAMESPACE
    kubectl rollout status deployment/backend -n $NAMESPACE
    
    # Rollback frontend
    kubectl rollout undo deployment/frontend -n $NAMESPACE
    kubectl rollout status deployment/frontend -n $NAMESPACE
    
    log_success "Rollback completed"
}

cleanup() {
    log_info "Cleaning up resources..."
    
    read -p "Are you sure you want to delete all resources? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        kubectl delete namespace $NAMESPACE
        log_success "All resources deleted"
    else
        log_info "Cleanup cancelled"
    fi
}

update_deployment() {
    log_info "Updating deployment..."
    
    # Update backend
    kubectl set image deployment/backend backend=$REGISTRY/laas-backend:$VERSION -n $NAMESPACE
    kubectl rollout status deployment/backend -n $NAMESPACE
    
    # Update frontend
    kubectl set image deployment/frontend frontend=$REGISTRY/laas-frontend:$VERSION -n $NAMESPACE
    kubectl rollout status deployment/frontend -n $NAMESPACE
    
    log_success "Deployment updated"
}

full_deploy() {
    log_info "Starting full deployment..."
    
    create_namespace
    deploy_database
    deploy_backend
    deploy_frontend
    deploy_ingress
    run_migrations
    
    log_success "Full deployment completed"
    
    show_status
    check_health
}

# Main script
ENVIRONMENT=${1:-"dev"}
ACTION=${2:-"deploy"}

log_info "Deploying to $ENVIRONMENT environment"
log_info "Action: $ACTION"

check_prerequisites

case $ACTION in
    "deploy")
        full_deploy
        ;;
    "update")
        update_deployment
        ;;
    "rollback")
        rollback
        ;;
    "delete")
        cleanup
        ;;
    "status")
        show_status
        ;;
    "logs")
        show_logs
        ;;
    "health")
        check_health
        ;;
    "migrate")
        run_migrations
        ;;
    *)
        log_error "Unknown action: $ACTION"
        echo "Usage: $0 [environment] [action]"
        echo "Actions: deploy, update, rollback, delete, status, logs, health, migrate"
        exit 1
        ;;
esac

log_success "Script completed successfully"