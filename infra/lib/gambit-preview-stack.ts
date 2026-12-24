import { BootstraplessSynthesizer, CfnOutput, CfnParameter, Duration, RemovalPolicy, Stack, Tags,
  aws_apigatewayv2 as http, aws_apigatewayv2_integrations as integrations,
  aws_iam as iam, aws_lambda as lambda, aws_s3 as s3, aws_secretsmanager as secrets } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { target } from "./target";

export class GambitPreviewStack extends Stack {
  constructor(scope: Construct) {
    // Packages come from S3 parameters, so the account needs no CDK bootstrap.
    super(scope,"GambitPreview",{env:target,synthesizer:new BootstraplessSynthesizer()});
    Tags.of(this).add("Environment","preview");
    Tags.of(this).add("Project","gambit");
    const input=(name:string,allowedPattern:string)=>new CfnParameter(this,name,{
      type:"String",noEcho:name==="PreviewSecretArn",allowedPattern
    }).valueAsString;
    const origin=input("PreviewOrigin","https://[a-z0-9.-]+");
    const revision=input("Release","[0-9a-f]{40}");
    const bucket=s3.Bucket.fromBucketName(this,"ReleaseBucket",input("ArtifactBucket","[a-z0-9.-]+"));
    const url=input("SupabaseUrl","https://[a-z0-9-]+[.]supabase[.]co");
    const secret=secrets.Secret.fromSecretCompleteArn(this,"DatabaseConfig",
      input("PreviewSecretArn","arn:aws:secretsmanager:[a-z0-9-]+:[0-9]{12}:secret:gambit/preview/[a-zA-Z0-9_/-]+"));
    const env={
      SUPABASE_URL:url,
      SUPABASE_SERVICE_ROLE_KEY:secret.secretValueFromJson("serviceRoleKey").unsafeUnwrap(),
      GAMBIT_REVISION:revision,
    };
    const build=(name:string,environment:Record<string,string>,durable=false)=>{
      const fn=new lambda.Function(this,name,{
        code:lambda.Code.fromBucket(bucket,"gambit/"+revision+"/"+name+".zip"),
        handler:"bootstrap",runtime:lambda.Runtime.PROVIDED_AL2023,
        architecture:lambda.Architecture.ARM_64, memorySize:512,
        timeout:Duration.seconds(durable?60:25),environment,
        durableConfig:durable?{executionTimeout:Duration.days(1),retentionPeriod:Duration.days(2)}:undefined,
      });
      // Pin the release to the digest of the uploaded ZIP, including on stack updates.
      const version=new lambda.Version(this,name+"Version",{
        lambda:fn,description:"Gambit preview "+revision,
        codeSha256:input(durable?"WorkflowSha256":"ApiSha256","[a-zA-Z0-9+/]{43}="),
        removalPolicy:RemovalPolicy.RETAIN,
      });
      new CfnOutput(this,durable?"WorkflowVersion":"ApiVersion",{value:version.functionArn});
      return {fn,version};
    };
    const workflow=build("match-workflow",env,true);
    const api=build("game-api",{...env,
      GAMBIT_PREVIEW_ORIGIN:origin,
      GAMBIT_SMS_DELIVERY:new CfnParameter(this,"SmsDelivery",{
        type:"String",default:"paused",allowedValues:["paused","enabled"],
      }).valueAsString,
      SUPABASE_PUBLISHABLE_KEY:secret.secretValueFromJson("publishableKey").unsafeUnwrap(),
      GAMBIT_WORKFLOW_ARN:workflow.version.functionArn
    });
    workflow.version.grantInvoke(api.fn);
    api.fn.addToRolePolicy(new iam.PolicyStatement({
      actions:["lambda:SendDurableExecutionCallbackSuccess","lambda:GetDurableExecution"],
      resources:[workflow.version.functionArn+"/durable-execution/*"]
    }));
    const gateway=new http.HttpApi(this,"Commands",{corsPreflight:{
      allowHeaders:["Authorization","Content-Type"],allowOrigins:[origin,"https://preview-flnn--gambit-preview-296s7k.amplify.app"],allowMethods:[http.CorsHttpMethod.POST]
    }});
    gateway.addRoutes({path:"/command",methods:[http.HttpMethod.POST],
      integration:new integrations.HttpLambdaIntegration("CommandHandler",api.version)});
    gateway.addRoutes({path:"/sms/consent",methods:[http.HttpMethod.POST],
      integration:new integrations.HttpLambdaIntegration("SmsConsentHandler",api.version)});
    new CfnOutput(this,"ApiEndpoint",{value:gateway.apiEndpoint});
  }
}
