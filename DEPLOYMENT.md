# Deployment Guide

This guide covers deploying the Digital Loyalty Card Platform in various environments.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment Setup](#environment-setup)
- [Local Development](#local-development)
- [Docker Deployment](#docker-deployment)
- [Production Deployment](#production-deployment)
- [Cloud Deployment](#cloud-deployment)
- [Monitoring & Maintenance](#monitoring--maintenance)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### System Requirements

- **CPU**: 2+ cores recommended
- **RAM**: 4GB minimum, 8GB recommended
- **Storage**: 20GB minimum, SSD recommended
- **Network**: Stable internet connection

### Software Requirements

- Docker 20.10+
- Docker Compose 2.0+
- Node.js 18+ (for local development)
- PostgreSQL 13+ (if not using Docker)
- Redis 6+ (if not using Docker)

## Environment Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd laas
```

### 2. Environment Configuration

```bash
# Copy environment template
cp .env.example .env

# Edit environment variables
nano .env  # or use your preferred editor
```

### 3. Required Environment Variables

Update these critical variables in `.env`:

```env
# Security (MUST CHANGE IN PRODUCTION)
JWT_SECRET=your-unique-jwt-secret-here
JWT_REFRESH_SECRET=your-unique-refresh-secret-here
DB_PASSWORD=secure-database-password
REDIS_PASSWORD=secure-redis-password

# Database
DATABASE_URL=postgresql://postgres:your-password@database:5432/loyalty_cards

# Email (for notifications)
EMAIL_USER=your-email@domain.com
EMAIL_PASS=your-app-password
```

## Local Development

### Backend Setup

```bash
cd backend
npm install
npm run dev
```

### Frontend Setup

```bash
cd frontend
npm install
npm start
```

### Database Setup

```bash
cd backend
npx prisma migrate dev
npx prisma db seed
```

## Docker Deployment

### Development Environment

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Production Environment

```bash
# Build and start production services
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# Scale services
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d --scale backend=3 --scale frontend=2
```

### Database Migration

```bash
# Run migrations in production
docker-compose exec backend npx prisma migrate deploy

# Seed initial data
docker-compose exec backend npx prisma db seed
```

## Production Deployment

### 1. Server Preparation

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Create application user
sudo useradd -m -s /bin/bash laas
sudo usermod -aG docker laas
```

### 2. Application Deployment

```bash
# Switch to application user
sudo su - laas

# Clone repository
git clone <repository-url> /home/laas/app
cd /home/laas/app

# Set up environment
cp .env.example .env
# Edit .env with production values

# Deploy application
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### 3. SSL Certificate Setup

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx

# Obtain SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Auto-renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

### 4. Firewall Configuration

```bash
# Configure UFW
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

## Cloud Deployment

### AWS Deployment

#### Using ECS (Elastic Container Service)

1. **Create ECS Cluster**
```bash
aws ecs create-cluster --cluster-name laas-cluster
```

2. **Create Task Definitions**
```bash
# Register task definitions
aws ecs register-task-definition --cli-input-json file://aws/task-definition.json
```

3. **Create Services**
```bash
# Create backend service
aws ecs create-service --cluster laas-cluster --service-name laas-backend --task-definition laas-backend:1 --desired-count 2

# Create frontend service
aws ecs create-service --cluster laas-cluster --service-name laas-frontend --task-definition laas-frontend:1 --desired-count 2
```

#### Using EC2

1. **Launch EC2 Instance**
   - AMI: Ubuntu 20.04 LTS
   - Instance Type: t3.medium (minimum)
   - Security Group: Allow HTTP (80), HTTPS (443), SSH (22)

2. **Deploy Application**
```bash
# Connect to instance
ssh -i your-key.pem ubuntu@your-instance-ip

# Follow production deployment steps above
```

### Google Cloud Platform

#### Using Cloud Run

```bash
# Build and push images
docker build -t gcr.io/your-project/laas-backend ./backend
docker build -t gcr.io/your-project/laas-frontend ./frontend

docker push gcr.io/your-project/laas-backend
docker push gcr.io/your-project/laas-frontend

# Deploy services
gcloud run deploy laas-backend --image gcr.io/your-project/laas-backend --platform managed
gcloud run deploy laas-frontend --image gcr.io/your-project/laas-frontend --platform managed
```

### Azure Deployment

#### Using Container Instances

```bash
# Create resource group
az group create --name laas-rg --location eastus

# Deploy with Docker Compose
az container create --resource-group laas-rg --file docker-compose.yml
```

## Monitoring & Maintenance

### Health Checks

```bash
# Check service health
curl http://localhost:5000/api/health
curl http://localhost:80/health

# Docker health status
docker-compose ps
```

### Monitoring Setup

```bash
# Enable monitoring stack
docker-compose --profile monitoring up -d

# Access Grafana
open http://localhost:3001
# Login: admin / admin (change password)

# Access Prometheus
open http://localhost:9090
```

### Backup Strategy

```bash
# Database backup
docker-compose exec database pg_dump -U postgres loyalty_cards > backup_$(date +%Y%m%d_%H%M%S).sql

# Automated backup script
#!/bin/bash
BACKUP_DIR="/home/laas/backups"
DATE=$(date +%Y%m%d_%H%M%S)

# Create backup
docker-compose exec -T database pg_dump -U postgres loyalty_cards > "$BACKUP_DIR/db_backup_$DATE.sql"

# Compress backup
gzip "$BACKUP_DIR/db_backup_$DATE.sql"

# Remove old backups (keep 30 days)
find $BACKUP_DIR -name "*.gz" -mtime +30 -delete
```

### Log Management

```bash
# View logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Log rotation setup
sudo nano /etc/logrotate.d/docker-compose
```

### Updates and Maintenance

```bash
# Update application
git pull origin main
docker-compose build
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# Database migration
docker-compose exec backend npx prisma migrate deploy

# Clean up old images
docker system prune -a
```

## Troubleshooting

### Common Issues

#### Database Connection Issues

```bash
# Check database status
docker-compose exec database pg_isready -U postgres

# Reset database
docker-compose down
docker volume rm laas_postgres_data
docker-compose up -d database
```

#### Memory Issues

```bash
# Check memory usage
docker stats

# Increase memory limits in docker-compose.prod.yml
```

#### SSL Certificate Issues

```bash
# Check certificate status
sudo certbot certificates

# Renew certificate
sudo certbot renew
```

### Performance Optimization

1. **Database Optimization**
   - Enable connection pooling
   - Add database indexes
   - Regular VACUUM and ANALYZE

2. **Caching Strategy**
   - Redis for session storage
   - Application-level caching
   - CDN for static assets

3. **Load Balancing**
   - Multiple backend instances
   - Nginx load balancer
   - Health check endpoints

### Security Checklist

- [ ] Change default passwords
- [ ] Enable SSL/TLS
- [ ] Configure firewall
- [ ] Regular security updates
- [ ] Monitor access logs
- [ ] Backup encryption
- [ ] Environment variable security
- [ ] Container security scanning

## Support

For deployment issues:

1. Check logs: `docker-compose logs`
2. Verify environment variables
3. Check service health endpoints
4. Review firewall settings
5. Consult troubleshooting section

For additional support, please refer to the main README.md or create an issue in the repository.