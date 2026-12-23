import assert from "node:assert/strict";
import type { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { GambitProductionArtifacts, GambitProductionStack } from "./gambit-production-stack";
import { GambitProductionSmsStack } from "./gambit-production-sms-stack";
import { target } from "./target";

function assertRelease(template: Template, count: number) {
  template.resourceCountIs("AWS::Lambda::Function", count);
  template.resourceCountIs("AWS::Lambda::Version", count);
  template.resourceCountIs("AWS::IAM::Role", count);
  for (const type of ["AWS::EC2::NatGateway", "AWS::ECS::Service", "AWS::Cognito::UserPool"]) {
    template.resourceCountIs(type, 0);
  }
  template.allResourcesProperties("AWS::Lambda::Function", {
    Architectures: ["arm64"], Runtime: "provided.al2023",
    Code: { S3Bucket: { Ref: "ArtifactBucket" }, S3ObjectVersion: { Ref: Match.stringLikeRegexp("ObjectVersion$") } },
    Environment: { Variables: { GAMBIT_REVISION: { Ref: "Release" }, SUPABASE_URL: { Ref: "SupabaseUrl" } } },
  });
  template.allResources("AWS::Lambda::Version", {
    DeletionPolicy: "Retain", UpdateReplacePolicy: "Retain",
    Properties: { CodeSha256: { Ref: Match.stringLikeRegexp("Sha256$") } },
  });
  template.hasParameter("ProductionSecretArn", { NoEcho: true });
  const { Parameters, Resources } = template.toJSON();
  const accepts = (key: string, value: string) => new RegExp("^" + Parameters[key].AllowedPattern + "$").test(value);
  assert(!accepts("SupabaseUrl", "https://uhirywrobyjwnwcivocm.supabase.co"));
  assert(accepts("SupabaseUrl", "https://abcdefghijklmnopqrst.supabase.co"));
  assert(!accepts("ArtifactBucket", `gambit-preview-${target.account}-${target.region}`));
  assert(!accepts("ProductionSecretArn", `arn:aws:secretsmanager:${target.region}:${target.account}:secret:gambit/preview/supabase-AbC123`));
  if (Parameters.ProductionOrigin) {
    assert(accepts("ProductionOrigin", "https://gambit.example.com"));
    for (const origin of ["https://preview-d7cp--gambit-preview.amplify.app", "http://localhost", "https://*.example.com", "https://example.com/path"]) {
      assert(!accepts("ProductionOrigin", origin));
    }
  }
  const versions = template.findResources("AWS::Lambda::Version");
  for (const { Properties: { IntegrationUri } } of Object.values(template.findResources("AWS::ApiGatewayV2::Integration"))) {
    assert(Object.hasOwn(versions, IntegrationUri.Ref), "HTTP integration must use a published version");
  }
  assert(!JSON.stringify(Resources).includes("gambit/preview/"));
}

export function synthProduction(app: App) {
  const artifacts = new GambitProductionArtifacts(app);
  const commands = new GambitProductionStack(app);
  const sender = new GambitProductionSmsStack(app);
  const buckets = Template.fromStack(artifacts);
  const game = Template.fromStack(commands);
  const sms = Template.fromStack(sender);
  buckets.hasResource("AWS::S3::Bucket", {
    DeletionPolicy: "Retain",
    Properties: {
      VersioningConfiguration: { Status: "Enabled" },
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.anyValue(),
    },
  });
  assertRelease(game, 2);
  game.hasParameter("SmsDelivery", { Default: "paused", AllowedValues: ["paused", "enabled"] });
  game.hasResourceProperties("AWS::ApiGatewayV2::Api", {
    CorsConfiguration: { AllowOrigins: [{ Ref: "ProductionOrigin" }], AllowMethods: ["POST"] },
  });
  game.hasResourceProperties("AWS::Lambda::Function", {
    DurableConfig: { ExecutionTimeout: 86400, RetentionPeriodInDays: 2 },
  });
  const workflow = game.getResourceId("AWS::Lambda::Version", { Properties: { CodeSha256: { Ref: "WorkflowSha256" } } });
  game.hasResourceProperties("AWS::Lambda::Function", {
    Environment: { Variables: {
      GAMBIT_WORKFLOW_ARN: { Ref: workflow }, GAMBIT_PREVIEW_ORIGIN: { Ref: "ProductionOrigin" },
    } },
  });
  game.hasResourceProperties("AWS::IAM::Policy", {
    PolicyDocument: { Statement: Match.arrayWith([
      Match.objectLike({ Action: "lambda:InvokeFunction", Resource: { Ref: workflow } }),
      Match.objectLike({
        Action: ["lambda:SendDurableExecutionCallbackSuccess", "lambda:GetDurableExecution"],
        Resource: { "Fn::Join": ["", [{ Ref: workflow }, "/durable-execution/*"]] },
      }),
    ]) },
  });
  game.resourceCountIs("AWS::ApiGatewayV2::Route", 2);
  game.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /command" });
  game.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /sms/consent" });
  assertRelease(sms, 1);
  sms.hasParameter("SmsSecretArn", { NoEcho: true });
  sms.resourceCountIs("AWS::ApiGatewayV2::Route", 1);
  sms.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /sms/hook" });
  app.synth();
}
