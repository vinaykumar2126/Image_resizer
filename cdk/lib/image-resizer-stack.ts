import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecsPatterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as ecr from 'aws-cdk-lib/aws-ecr';
//extending cdk.stack because we r telling cdk to include them in the same deployment.
export class ImageResizerStack extends cdk.Stack {//Everything in in this class will be part of the one AWS stack
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // VPC (network)
    const vpc = new ec2.Vpc(this, 'ImageResizerVpc', { maxAzs: 2 });

    // ECS Cluster
    const cluster = new ecs.Cluster(this, 'ImageResizerCluster', {
      vpc,
      clusterName: 'ImageResizerCluster'
    });

    const repository = ecr.Repository.fromRepositoryName(
      this,
      'ImageResizerRepo',
      'image-resizer'
    );

    // ECR Repository
    // const repository = new ecr.Repository(this, 'ImageResizerRepo', {
    //   repositoryName: 'image-resizer',
    //   removalPolicy: cdk.RemovalPolicy.DESTROY, // NOT recommended for production code
    //   emptyOnDelete: true 
    // });

    // Fargate Service + Load Balancer, here a task definition is created automatically
    new ecsPatterns.ApplicationLoadBalancedFargateService(this, 'ImageResizerService', {
      cluster,
      cpu: 512,
      memoryLimitMiB: 1024,
      desiredCount: 1,
      publicLoadBalancer: true,
      taskImageOptions: {
        image: ecs.ContainerImage.fromEcrRepository(repository, 'latest'),//tells which image to pull from ECR
        containerPort: 3000,
        environment:{
          NODE_ENV: 'production',
        },
        logDriver: new ecs.AwsLogDriver({   // ✅ ADD: CloudWatch Logs
          streamPrefix: 'image-resizer'
        }),
      },
      healthCheckGracePeriod: cdk.Duration.seconds(60) 
    });
  }
}
