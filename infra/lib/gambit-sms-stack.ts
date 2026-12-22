import {
  BootstraplessSynthesizer, CfnOutput, CfnParameter, Duration, RemovalPolicy, Stack, Tags,
  aws_apigatewayv2 as http, aws_apigatewayv2_integrations as integrations,
  aws_lambda as lambda, aws_logs as logs, aws_s3 as s3, aws_secretsmanager as secrets,
} from "aws-cdk-lib";
import type { Construct } from "constructs";
import { target } from "./target";

/** Credential rotations and SMS releases must not republish the game workflow. */
export class GambitSmsStack extends Stack {
  constructor(scope: Construct) {
    super(scope, "GambitPreviewSms", { env: target, synthesizer: new BootstraplessSynthesizer() });
    Tags.of(this).add("Environment", "preview");
    Tags.of(this).add("Project", "gambit");
    const input = (name: string, allowedPattern: string) =>
      new CfnParameter(this, name, { type: "String", allowedPattern, noEcho: name.endsWith("SecretArn") }).valueAsString;
    const release = input("Release", "[0-9a-f]{40}");
    const bucket = s3.Bucket.fromBucketName(this, "Artifacts", input("ArtifactBucket", "gambit-preview-[0-9]{12}-[a-z0-9-]+"));
    const secret = (name: string, path: string) =>
      secrets.Secret.fromSecretCompleteArn(this, name + "Config",
        input(name + "SecretArn", "arn:aws:secretsmanager:[a-z0-9-]+:[0-9]{12}:secret:gambit/preview/" + path + "-[a-zA-Z0-9]{6}"));
    const db = secret("Preview", "supabase");
    const sms = secret("Sms", "sms-hook");
    // Only CloudFormation resolves these fields. No Secrets Manager access at runtime.
    const sender = new lambda.Function(this, "Sender", {
      code: lambda.Code.fromBucket(bucket, "gambit/" + release + "/sms-hook.zip"),
      runtime: lambda.Runtime.PROVIDED_AL2023,
      architecture: lambda.Architecture.ARM_64,
      handler: "bootstrap",
      memorySize: 256,
      timeout: Duration.seconds(5),
      logGroup: new logs.LogGroup(this, "RuntimeLogs", {
        retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        GAMBIT_REVISION: release,
        SUPABASE_URL: input("SupabaseUrl", "https://[a-z0-9]+[.]supabase[.]co"),
        SUPABASE_SERVICE_ROLE_KEY: db.secretValueFromJson("serviceRoleKey").unsafeUnwrap(),
        GAMBIT_HOOK_SECRET: sms.secretValueFromJson("hookSecret").unsafeUnwrap(),
        GAMBIT_TWILIO_ACCOUNT_SID: sms.secretValueFromJson("accountSid").unsafeUnwrap(),
        GAMBIT_TWILIO_SERVICE_SID: sms.secretValueFromJson("messagingServiceSid").unsafeUnwrap(),
        GAMBIT_TWILIO_KEY_SID: sms.secretValueFromJson("keySid").unsafeUnwrap(),
        GAMBIT_TWILIO_KEY_SECRET: sms.secretValueFromJson("keySecret").unsafeUnwrap(),
      },
    });
    const version = new lambda.Version(this, "SenderVersion", {
      lambda: sender, codeSha256: input("SenderSha256", "[a-zA-Z0-9+/]{43}="),
      description: "Gambit preview SMS " + release, removalPolicy: RemovalPolicy.RETAIN,
    });
    const api = new http.HttpApi(this, "Hook");
    api.addRoutes({
      path: "/sms/hook", methods: [http.HttpMethod.POST],
      integration: new integrations.HttpLambdaIntegration("SendSms", version),
    });
    new CfnOutput(this, "HookUri", { value: api.apiEndpoint + "/sms/hook" });
    new CfnOutput(this, "SenderArn", { value: version.functionArn });
  }
}
