import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { GambitPreviewFoundation } from "./lib/gambit-preview-foundation-stack";
import { GambitPreviewStack } from "./lib/gambit-preview-stack";
import { GambitSmsStack } from "./lib/gambit-sms-stack";

const app = new App({ outdir:"infra/cdk.out", analyticsReporting:false });

if (process.argv.length === 3 && process.argv[2] === "--production") {
  const { synthProduction } = await import("./lib/production-synth");
  synthProduction(app);
  console.log("Validated GambitProductionArtifacts, GambitProduction and GambitProductionSms CDK stacks");
} else if (process.argv.length === 2) {
  const base = new GambitPreviewFoundation(app);
  const stack = new GambitPreviewStack(app);
  const smsStack = new GambitSmsStack(app);
  const foundation = Template.fromStack(base);
  foundation.resourceCountIs("AWS::S3::Bucket",2);
  foundation.allResources("AWS::S3::Bucket",{DeletionPolicy:"Retain",UpdateReplacePolicy:"Retain"});
  foundation.resourceCountIs("AWS::IAM::User",1);
  foundation.resourceCountIs("AWS::IAM::AccessKey",0);
  const template = Template.fromStack(stack);
  template.resourceCountIs("AWS::Lambda::Function",2);
  template.resourceCountIs("AWS::Lambda::Version",2);
  template.resourceCountIs("AWS::ECS::Service",0);
  template.resourceCountIs("AWS::EC2::NatGateway",0);
  template.hasResourceProperties("AWS::Lambda::Function",{
    Runtime:"provided.al2023",DurableConfig:{ExecutionTimeout:86400,RetentionPeriodInDays:2}
  });
  template.hasResourceProperties("AWS::ApiGatewayV2::Route",{RouteKey:"POST /command"});
  template.hasResourceProperties("AWS::ApiGatewayV2::Route",{RouteKey:"POST /sms/consent"});
  const sms = Template.fromStack(smsStack);
  sms.resourceCountIs("AWS::Lambda::Function",1);
  sms.resourceCountIs("AWS::Lambda::Version",1);
  sms.resourceCountIs("AWS::ApiGatewayV2::Route",1);
  sms.hasResourceProperties("AWS::ApiGatewayV2::Route",{RouteKey:"POST /sms/hook"});
  sms.resourceCountIs("AWS::EC2::NatGateway",0);
  sms.resourceCountIs("AWS::ECS::Service",0);
  app.synth();
  console.log("Validated GambitPreviewFoundation, GambitPreview and GambitPreviewSms CDK stacks");
} else {
  throw Error("Usage: bun infra/app.ts [--production]");
}
