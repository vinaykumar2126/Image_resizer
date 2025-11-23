# Image Resizer - AWS ECS Deployment

A Node.js image resizing service deployed on AWS using ECS Fargate, ECR, and Application Load Balancer. Fully automated CI/CD with GitHub Actions.

---

## 📋 Table of Contents

- [Architecture Overview](#architecture-overview)
- [Key Concepts Explained](#key-concepts-explained)
  - [What is IMAGE_TAG?](#what-is-image_tag)
  - [Why Two Repository Names?](#why-two-repository-names)
  - [ECR Registry URL Explained](#ecr-registry-url-explained)
  - [CDK Stack Names](#cdk-stack-names)
  - [How GitHub Actions Knows ECR URL](#how-github-actions-knows-ecr-url)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
- [Deployment Process](#deployment-process)
- [Environment Variables](#environment-variables)
- [Troubleshooting](#troubleshooting)
- [Cost Estimation](#cost-estimation)

---

## 🏗️ Architecture Overview

```
┌─────────────┐
│   GitHub    │
│  (Push Code)│
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────────┐
│      GitHub Actions Workflow        │
│  1. Build Docker Image              │
│  2. Push to Amazon ECR              │
│  3. Deploy CDK Stack                │
└──────┬──────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────┐
│         AWS Infrastructure          │
│  ┌─────────────────────────────┐   │
│  │  Application Load Balancer  │   │
│  └────────────┬────────────────┘   │
│               │                     │
│  ┌────────────▼────────────────┐   │
│  │      ECS Fargate Service    │   │
│  │  ┌──────────────────────┐   │   │
│  │  │  Container (Node.js) │   │   │
│  │  │  Pulls from ECR      │   │   │
│  │  └──────────────────────┘   │   │
│  └─────────────────────────────┘   │
│                                     │
│  ┌─────────────────────────────┐   │
│  │  Amazon ECR (Docker Images) │   │
│  └─────────────────────────────┘   │
└─────────────────────────────────────┘
```

---

## 🧠 Key Concepts Explained

### What is `IMAGE_TAG`?

**`IMAGE_TAG`** is a unique identifier for each Docker image you build.

```yaml
env:
  IMAGE_TAG: ${{ github.sha }}
```

**What `github.sha` means:**
- It's the **Git commit SHA** (a unique hash for each commit)
- Example: `a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0`
- Short version: `a1b2c3d` (first 7 characters)

**How it's used:**
```bash
# GitHub Actions builds and tags image like this:
docker build -t <AWS_ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/image-resizer:a1b2c3d .
docker tag <AWS_ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/image-resizer:a1b2c3d \
           <AWS_ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/image-resizer:latest
```

**Why we push both tags:**
- **Specific version** (`a1b2c3d`): For version history and rollbacks
- **`latest` tag**: For ECS to always pull the newest version

**Benefits:**
- ✅ **Traceable** - Know exactly which code is in which image
- ✅ **Rollback** - Easy to deploy a previous version
- ✅ **Immutable** - Specific tags never change

**Example scenario:**
```
Commit a1b2c3d - "Fix resize bug"     → image-resizer:a1b2c3d
Commit b2c3d4e - "Add logging"        → image-resizer:b2c3d4e
Commit c3d4e5f - "Update deps"        → image-resizer:c3d4e5f
                                        image-resizer:latest (points to c3d4e5f)
```

---

### Why Two Repository Names?

When you see this in CDK code:

```typescript
const repository = ecr.Repository.fromRepositoryName(
  this,
  'ImageResizerRepo',     // ← First parameter (CDK construct ID)
  'image-resizer'         // ← Second parameter (AWS resource name)
);
```

**They serve different purposes:**

| Parameter | Purpose | Example | Where Used |
|-----------|---------|---------|------------|
| **1st: CDK Construct ID** | Internal reference within CDK code | `'ImageResizerRepo'` | CloudFormation logical IDs, CDK tracking |
| **2nd: AWS Resource Name** | Actual ECR repository name in AWS | `'image-resizer'` | AWS Console, Docker commands, API calls |

**Think of it like:**
```typescript
const myVariable = database.findByName('actual-database-name');
//    ^^^^^^^^^^                       ^^^^^^^^^^^^^^^^^^^^
//    CDK variable                     Real AWS resource
```

**Why use similar names?**
- Makes code self-documenting
- Easier to understand which AWS resource you're referencing
- Best practice for clarity

---

### ECR Registry URL Explained

**Full ECR image URL structure:**
```
<ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/<REPOSITORY_NAME>:<TAG>
123456789012.dkr.ecr.us-east-2.amazonaws.com/image-resizer:latest
└───────────┘     └─────────┘                └─────────────┘ └─────┘
Account ID         Region                     Repo Name       Tag
```

**Breaking it down:**

| Component | Example | What It Is |
|-----------|---------|------------|
| Account ID | `123456789012` | Your unique AWS account ID (12 digits) |
| `dkr.ecr` | `dkr.ecr` | AWS's container registry service |
| Region | `us-east-2` | Where your ECR repository is located |
| Repository | `image-resizer` | Your ECR repository name |
| Tag | `latest` | Specific version of the image |

**Common mistake:**
```bash
# ❌ Wrong - missing registry URL
docker push image-resizer:latest

# ✅ Correct - full ECR URL
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/image-resizer:latest
```

---

### CDK Stack Names

**Stack name appears in 3 places:**

1. **CDK Code** (`cdk/bin/cdk.ts`):
```typescript
new ImageResizerStack(app, 'ImageResizerStack', {
//                         ^^^^^^^^^^^^^^^^^^
//                         This is the stack name
  env: { 
    account: process.env.CDK_DEFAULT_ACCOUNT, 
    region: process.env.CDK_DEFAULT_REGION 
  }
});
```

2. **CloudFormation Console:**
- Stack appears as `ImageResizerStack`
- All resources are grouped under this stack

3. **CDK Commands:**
```bash
npx cdk deploy ImageResizerStack
npx cdk destroy ImageResizerStack
```

---

### How GitHub Actions Knows ECR URL

**The workflow doesn't hardcode the ECR URL. It's auto-detected!**

**Step-by-step process:**

1. **Configure AWS credentials:**
```yaml
- name: Set up AWS CLI
  uses: aws-actions/configure-aws-credentials@v4
  with:
    aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
    aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
    aws-region: ${{ secrets.AWS_REGION }}
```

2. **Login to ECR (magic happens here):**
```yaml
- name: Log in to Amazon ECR
  id: login-ecr
  uses: aws-actions/amazon-ecr-login@v2
```

**What this action does behind the scenes:**
```bash
# 1. Get your AWS account ID
aws sts get-caller-identity
# Returns: { "Account": "123456789012" }

# 2. Construct ECR registry URL
# Pattern: <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com
# Result: 123456789012.dkr.ecr.us-east-2.amazonaws.com

# 3. Get temporary login password
aws ecr get-login-password --region us-east-2

# 4. Login Docker to ECR
docker login --username AWS --password <TOKEN> \
  <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com
```

3. **Use the auto-detected URL:**
```yaml
- name: Build and push Docker image
  env:
    ECR_REGISTRY: ${{ steps.login-ecr.outputs.registry }}
    #                 Gets: <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com
  run: |
    docker build -t $ECR_REGISTRY/$ECR_REPO:$IMAGE_TAG .
    docker push $ECR_REGISTRY/$ECR_REPO:$IMAGE_TAG
```

**You only need to provide:**
- ✅ AWS credentials
- ✅ AWS region
- ✅ Repository name (`image-resizer`)

**GitHub Actions auto-detects:**
- ✅ Account ID
- ✅ Full ECR registry URL
- ✅ Login credentials

---

## 📦 Prerequisites

### AWS Account Setup

1. **AWS Account** with administrative access
2. **IAM User** with these permissions:
   - `AdministratorAccess` (for development)
   - Or specific permissions: CloudFormation, ECS, ECR, VPC, IAM, EC2

3. **AWS CLI installed and configured:**
```bash
# Install AWS CLI (if not installed)
# Windows: https://aws.amazon.com/cli/
# macOS: brew install awscli
# Linux: apt install awscli

# Configure with your credentials
aws configure
# Enter:
# - AWS Access Key ID: [Your access key]
# - AWS Secret Access Key: [Your secret key]
# - Default region: us-east-2 (or your preferred region)
# - Default output format: json
```

4. **Create ECR Repository:**
```bash
aws ecr create-repository \
  --repository-name image-resizer \
  --region us-east-2
```

### Local Development Tools

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **Docker Desktop** ([Download](https://www.docker.com/products/docker-desktop))
- **AWS CDK**:
```bash
npm install -g aws-cdk
```

### GitHub Repository

- Create repository: `image-resizer`
- Set up GitHub Secrets (see [Environment Variables](#environment-variables))

---

## 📁 Project Structure

```
image-resizer/
├── backend/                      # Node.js application
│   ├── src/
│   │   └── app.js               # Express server with image resize logic
│   ├── package.json
│   └── Dockerfile               # Docker image definition
│
├── cdk/                         # AWS CDK infrastructure code
│   ├── bin/
│   │   └── cdk.ts              # CDK app entry point
│   ├── lib/
│   │   └── image-resizer-stack.ts  # Stack definition (VPC, ECS, ALB)
│   ├── package.json
│   └── cdk.json
│
└── .github/
    └── workflows/
        └── ci.yml              # GitHub Actions CI/CD pipeline
```

---

## 🚀 Setup Instructions

### 1. Clone Repository

```bash
git clone https://github.com/YOUR-USERNAME/image-resizer.git
cd image-resizer
```

### 2. Install Dependencies

**Backend:**
```bash
cd backend
npm install
```

**CDK:**
```bash
cd cdk
npm install
```

### 3. Bootstrap CDK (One-time setup)

```bash
cd cdk

# Get your AWS account ID
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

# Bootstrap CDK
npx cdk bootstrap aws://$AWS_ACCOUNT_ID/us-east-2
```

This creates an S3 bucket and IAM roles for CDK deployments.

### 4. Set Up GitHub Secrets

**⚠️ CRITICAL: Never commit AWS credentials to git!**

Go to **GitHub repo → Settings → Secrets and variables → Actions → New repository secret**

Add these 5 secrets:


**Security Best Practices:**
- ✅ Use GitHub Secrets for all credentials
- ✅ Never commit secrets to git
- ✅ Never include secrets in README files
- ✅ Enable MFA on your AWS account
- ✅ Rotate access keys regularly
- ✅ Use IAM roles with minimum required permissions

### 5. Create ECR Repository (if not done)

```bash
aws ecr create-repository \
  --repository-name image-resizer \
  --region us-east-2
```

### 6. Deploy Infrastructure Manually (First Time)

```bash
cd cdk
npx cdk deploy
```

This creates:
- ✅ VPC with public/private subnets
- ✅ ECS Cluster
- ✅ Application Load Balancer
- ✅ ECS Fargate Service

### 7. Enable Automated Deployments

Push to GitHub:
```bash
git add .
git commit -m "Initial deployment setup"
git push origin main
```

GitHub Actions will:
1. Build Docker image
2. Push to ECR
3. Deploy/update ECS Service

---

## 🔄 Deployment Process

### Manual Deployment

```bash
# 1. Login to ECR

# 2. Build and push Docker image
cd backend
docker build -t image-resizer:latest .
docker tag image-resizer:latest \
  $AWS_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com/image-resizer:latest
docker push $AWS_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com/image-resizer:latest

# 3. Deploy CDK stack
cd ../cdk
npx cdk deploy
```

### Automated Deployment (Recommended)

**Every push to `main` branch triggers:**

```
git push → GitHub Actions → Build Image → Push to ECR → Deploy CDK → Update ECS
```

**Timeline:**
- 00:00 - `git push origin main`
- 03:00 - Docker image built
- 04:00 - Image pushed to ECR
- 05:00 - CDK deployment starts
- 15:00 - Deployment complete ✅

---

## 🔐 Environment Variables

### GitHub Secrets (Required)

**Never commit these to git! Store in GitHub Secrets only.**

**How to create IAM access keys:**

```bash
# Create IAM user
aws iam create-user --user-name github-actions-deploy

# Attach admin policy (or create custom policy with minimum permissions)
aws iam attach-user-policy \
  --user-name github-actions-deploy \
  --policy-arn arn:aws:iam::aws:policy/AdministratorAccess

# Create access key
aws iam create-access-key --user-name github-actions-deploy

# Save the output! You'll only see the secret access key once
```

### Application Environment Variables

Defined in CDK stack (`cdk/lib/image-resizer-stack.ts`):

```typescript
taskImageOptions: {
  environment: {
    NODE_ENV: 'production',
    // Add more as needed:
    // MAX_FILE_SIZE: '10485760',  // 10MB
    // ALLOWED_FORMATS: 'jpg,png,webp'
  }
}
```

---

## 🐛 Troubleshooting

### Common Issues

#### 1. **ECS Tasks Unhealthy**

**Symptoms:**
- Tasks start but fail health checks
- Tasks stuck in "UNHEALTHY" status

**Solutions:**

**Check health endpoint exists:**
```javascript
// In backend/src/app.js
app.get('/', (req, res) => {
  res.status(200).json({ status: 'healthy' });
});
```

**Bind to 0.0.0.0, not localhost:**
```javascript
// ❌ Wrong
app.listen(3000, 'localhost', ...);

// ✅ Correct
app.listen(3000, '0.0.0.0', () => {
  console.log('Server running on 0.0.0.0:3000');
});
```

**Check logs:**
```bash
aws logs tail /aws/ecs/image-resizer --follow --region us-east-2
```

---

#### 2. **"No Changes" During CDK Deploy**

**Problem:** CDK says "no changes" even though you updated code

**Cause:** Using `latest` tag - CDK doesn't detect image content changes

**Solution:** Force ECS to redeploy
```bash
aws ecs update-service \
  --cluster ImageResizerCluster \
  --service ImageResizerService \
  --force-new-deployment \
  --region us-east-2
```

---

#### 3. **Docker Push Fails**

**Error:**
```
denied: requested access to the resource is denied
```


# Verify you're using full ECR URL
docker push $AWS_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com/image-resizer:latest
```

---

#### 4. **GitHub Actions Workflow Fails**

**Check:**
- ✅ All 5 GitHub secrets are set correctly
- ✅ `AWS_REGION` matches where ECR repo exists
- ✅ IAM user has required permissions
- ✅ ECR repository exists
- ✅ Dockerfile is in correct location (`backend/Dockerfile`)

**View detailed logs:**
- GitHub repo → Actions tab → Click failed workflow → Expand steps

---

### Useful Commands

**Check ECS service status:**
```bash
aws ecs describe-services \
  --cluster ImageResizerCluster \
  --services ImageResizerService \
  --region us-east-2 \
  --query 'services[0].[serviceName,status,runningCount,desiredCount]'
```

**List running tasks:**
```bash
aws ecs list-tasks \
  --cluster ImageResizerCluster \
  --region us-east-2
```

**View task details:**
```bash
TASK_ARN=$(aws ecs list-tasks --cluster ImageResizerCluster --region us-east-2 --query 'taskArns[0]' --output text)
aws ecs describe-tasks \
  --cluster ImageResizerCluster \
  --tasks $TASK_ARN \
  --region us-east-2 \
  --query 'tasks[0].[lastStatus,healthStatus]'
```

**Get Load Balancer URL:**
```bash
aws cloudformation describe-stacks \
  --stack-name ImageResizerStack \
  --region us-east-2 \
  --query 'Stacks[0].Outputs[?contains(OutputKey,`ServiceURL`)].OutputValue' \
  --output text
```

**View CloudWatch logs:**
```bash
aws logs tail /aws/ecs/image-resizer --follow --region us-east-2
```

---

## 💰 Cost Estimation

### Monthly Costs (us-east-2 region)

| Service | Usage | Estimated Cost |
|---------|-------|----------------|
| **ECS Fargate** | 1 task (0.5 vCPU, 1GB RAM, 24/7) | ~$15/month |
| **Application Load Balancer** | 1 ALB, minimal traffic | ~$16/month |
| **VPC** | NAT Gateway (if private subnets) | ~$32/month (optional) |
| **ECR** | Image storage (< 10GB) | ~$1/month |
| **CloudWatch Logs** | Log storage (< 5GB) | ~$2.50/month |
| **Data Transfer** | Minimal (< 1GB outbound) | ~$0.09/month |
| **Total (with NAT)** | | **~$66/month** |
| **Total (without NAT)** | | **~$34/month** |

**Cost optimization tips:**
- ✅ Remove NAT Gateway - use public subnets only (~$32/month savings)
- ✅ Use Fargate Spot for development (~70% cheaper)
- ✅ Set CloudWatch log retention to 7 days
- ✅ Use smaller task sizes (256 CPU / 512 MB) if sufficient
- ✅ Stop development environments when not in use

---

## 🔒 Security Best Practices

### ✅ DO

- ✅ Store all credentials in GitHub Secrets
- ✅ Enable MFA on AWS account
- ✅ Use IAM roles with minimum required permissions
- ✅ Rotate access keys every 90 days
- ✅ Add `.gitignore` to exclude sensitive files
- ✅ Review AWS CloudTrail logs periodically
- ✅ Set up AWS billing alerts



## 📚 Additional Resources

- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [Amazon ECS Documentation](https://docs.aws.amazon.com/ecs/)
- [Amazon ECR Documentation](https://docs.aws.amazon.com/ecr/)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [AWS Security Best Practices](https://aws.amazon.com/architecture/security-identity-compliance/)

---

## 📝 License

MIT

---

## ❓ FAQ

**Q: Why use ECS Fargate instead of EC2?**  
A: Fargate is serverless - no need to manage servers, automatic scaling, pay only for what you use.

**Q: Can I use a different region?**  
A: Yes! Update `AWS_REGION` in GitHub secrets and CDK bootstrap that region.

**Q: How do I add HTTPS?**  
A: Request an SSL certificate in AWS Certificate Manager (ACM) and attach it to the Application Load Balancer listener.

**Q: Can I deploy multiple environments (dev/staging/prod)?**  
A: Yes! Create separate CDK stacks with different names and use environment-specific GitHub secrets/branches.

**Q: What if my AWS account gets compromised?**  
A: Immediately delete compromised access keys, check AWS Support Center for security cases, review CloudTrail logs, and create new credentials.

---

**Built with ❤️ using AWS CDK, ECS, and GitHub Actions**