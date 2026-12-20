import {
  ArnFormat, BootstraplessSynthesizer, CfnOutput, CfnParameter, Duration, RemovalPolicy,
  Stack, Tags, aws_apigatewayv2 as http, aws_apigatewayv2_integrations as integrations,
  aws_iam as iam, aws_lambda as lambda, aws_logs as logs, aws_s3 as s3,
  aws_secretsmanager as secrets,
} from "aws-cdk-lib";
import type { Construct } from "constructs";

const env = { account: "396608773802", region: "us-west-2" };
const bucketName = `gambit-production-${env.account}-${env.region}`;
const props = () => ({ env, synthesizer: new BootstraplessSynthesizer(), terminationProtection: true });

function tag(stack: Stack) {
  Tags.of(stack).add("Environment", "production");
  Tags.of(stack).add("Project", "gambit");
}

/** Deploy first. Keep rollback packages independent of both compute stacks. */
export class GambitProductionArtifacts extends Stack {
  constructor(scope: Construct) {
    super(scope, "GambitProductionArtifacts", props());
    tag(this);
    const bucket = new s3.Bucket(this, "Packages", {
      bucketName,
      versioned: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new CfnOutput(this, "ArtifactBucket", { value: bucket.bucketName });
  }
}

/** Only CloudFormation resolves the production secrets. Runtime roles cannot read Secrets Manager. */
export abstract class ProductionRelease extends Stack {
  protected readonly release: string;
  private readonly bucket: s3.IBucket;
  private readonly database: secrets.ISecret;
  private readonly supabaseUrl: string;

  protected constructor(scope: Construct, id: string) {
    super(scope, id, props());
    tag(this);
    this.release = this.input("Release", "[a-f0-9]{40}");
    this.bucket = s3.Bucket.fromBucketName(this, "Packages", this.input("ArtifactBucket", bucketName));
    this.database = this.secret("ProductionSecretArn", "supabase");
    this.supabaseUrl = this.input("SupabaseUrl",
      "https://(?!uhirywrobyjwnwcivocm[.])[a-z0-9]{20}[.]supabase[.]co");
  }

  protected input(id: string, allowedPattern: string): string {
    return new CfnParameter(this, id, {
      type: "String", allowedPattern, noEcho: id.endsWith("SecretArn"),
    }).valueAsString;
  }

  protected secret(id: string, name: "supabase" | "sms-hook"): secrets.ISecret {
    const arn = `arn:aws:secretsmanager:${env.region}:${env.account}:secret:gambit/production/${name}-[a-zA-Z0-9]{6}`;
    return secrets.Secret.fromSecretCompleteArn(this, name + "Config", this.input(id, arn));
  }

  protected publish(
    name: "game-api" | "match-workflow" | "sms-hook",
    digest: "ApiSha256" | "WorkflowSha256" | "SenderSha256",
    environment: Record<string, string> = {},
  ) {
    const durable = name === "match-workflow";
    const sender = name === "sms-hook";
    const functionName = "gambit-production-" + name;
    const logGroup = new logs.LogGroup(this, name + "Logs", {
      retention: logs.RetentionDays.TWO_WEEKS, removalPolicy: RemovalPolicy.RETAIN,
    });
    const role = new iam.Role(this, name + "Role", {
      assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
    });
    logGroup.grantWrite(role);
    if (durable) {
      // The workflow checkpoints runs from every retained version of this function.
      role.addToPolicy(new iam.PolicyStatement({
        actions: ["lambda:CheckpointDurableExecution", "lambda:GetDurableExecutionState"],
        resources: [this.formatArn({
          service: "lambda", resource: "function", arnFormat: ArnFormat.COLON_RESOURCE_NAME,
          resourceName: functionName + ":*/durable-execution/*",
        })],
      }));
    }
    const versionId = this.input(digest.replace("Sha256", "ObjectVersion"), "(?!null$)[^\\s]{1,1024}");
    const fn = new lambda.Function(this, name, {
      functionName, logGroup, role,
      code: lambda.Code.fromBucket(this.bucket, "gambit/" + this.release + "/" + name + ".zip", versionId),
      handler: "bootstrap", runtime: lambda.Runtime.PROVIDED_AL2023,
      architecture: lambda.Architecture.ARM_64,
      memorySize: sender ? 256 : 512,
      timeout: Duration.seconds(durable ? 60 : sender ? 5 : 25),
      durableConfig: durable ? { executionTimeout: Duration.days(1), retentionPeriod: Duration.days(2) } : undefined,
      environment: {
        GAMBIT_REVISION: this.release,
        SUPABASE_URL: this.supabaseUrl,
        SUPABASE_SERVICE_ROLE_KEY: this.database.secretValueFromJson("serviceRoleKey").unsafeUnwrap(),
        ...(name === "game-api" ? {
          SUPABASE_PUBLISHABLE_KEY: this.database.secretValueFromJson("publishableKey").unsafeUnwrap(),
        } : {}),
        ...environment,
      },
    });
    const version = new lambda.Version(this, name + "Version", {
      lambda: fn,
      codeSha256: this.input(digest, "[a-zA-Z0-9+/]{43}="),
      description: "Gambit production " + this.release +
        (name === "game-api" ? " SMS " + environment.GAMBIT_SMS_DELIVERY : ""),
      removalPolicy: RemovalPolicy.RETAIN,
    });
    return { fn, version };
  }
}

export class GambitProductionStack extends ProductionRelease {
  constructor(scope: Construct) {
    super(scope, "GambitProduction");
    const origin = this.input("ProductionOrigin",
      "https://(?!preview[-.])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}");
    const workflow = this.publish("match-workflow", "WorkflowSha256");
    const api = this.publish("game-api", "ApiSha256", {
      // Rust uses this historical variable name for its exact consent origin check.
      GAMBIT_PREVIEW_ORIGIN: origin,
      GAMBIT_WORKFLOW_ARN: workflow.version.functionArn,
      GAMBIT_SMS_DELIVERY: new CfnParameter(this, "SmsDelivery", {
        type: "String", default: "paused", allowedValues: ["paused", "enabled"],
      }).valueAsString,
    });
    workflow.version.grantInvoke(api.fn);
    // Drain active games before switching this version-specific binding.
    api.fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["lambda:SendDurableExecutionCallbackSuccess", "lambda:GetDurableExecution"],
      resources: [workflow.version.functionArn + "/durable-execution/*"],
    }));
    const gateway = new http.HttpApi(this, "Commands", {
      corsPreflight: {
        allowHeaders: ["Authorization", "Content-Type"], allowOrigins: [origin], allowMethods: [http.CorsHttpMethod.POST],
      },
    });
    gateway.addRoutes({
      path: "/command", methods: [http.HttpMethod.POST],
      integration: new integrations.HttpLambdaIntegration("CommandHandler", api.version),
    });
    gateway.addRoutes({
      path: "/sms/consent", methods: [http.HttpMethod.POST],
      integration: new integrations.HttpLambdaIntegration("ConsentHandler", api.version),
    });
    new CfnOutput(this, "ApiVersion", { value: api.version.functionArn });
    new CfnOutput(this, "WorkflowVersion", { value: workflow.version.functionArn });
    new CfnOutput(this, "ApiEndpoint", { value: gateway.apiEndpoint });
  }
}
