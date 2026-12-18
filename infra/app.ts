import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { GambitPreviewStack } from "./lib/gambit-preview-stack";

const app = new App({ outdir:"infra/cdk.out", analyticsReporting:false });
const stack = new GambitPreviewStack(app);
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
app.synth();
console.log("Validated GambitPreview CDK stack");
