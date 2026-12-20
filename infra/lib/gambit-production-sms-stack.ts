import {
  CfnOutput, aws_apigatewayv2 as http, aws_apigatewayv2_integrations as integrations,
} from "aws-cdk-lib";
import type { Construct } from "constructs";
import { ProductionRelease } from "./gambit-production-stack";

/** Rotate or roll back the consent sender without changing running games. */
export class GambitProductionSmsStack extends ProductionRelease {
  constructor(scope: Construct) {
    super(scope, "GambitProductionSms");
    const sms = this.secret("SmsSecretArn", "sms-hook");
    const { version } = this.publish("sms-hook", "SenderSha256", {
      GAMBIT_HOOK_SECRET: sms.secretValueFromJson("hookSecret").unsafeUnwrap(),
      GAMBIT_TWILIO_ACCOUNT_SID: sms.secretValueFromJson("accountSid").unsafeUnwrap(),
      GAMBIT_TWILIO_SERVICE_SID: sms.secretValueFromJson("messagingServiceSid").unsafeUnwrap(),
      GAMBIT_TWILIO_KEY_SID: sms.secretValueFromJson("keySid").unsafeUnwrap(),
      GAMBIT_TWILIO_KEY_SECRET: sms.secretValueFromJson("keySecret").unsafeUnwrap(),
    });
    const gateway = new http.HttpApi(this, "Hook");
    gateway.addRoutes({
      path: "/sms/hook", methods: [http.HttpMethod.POST],
      integration: new integrations.HttpLambdaIntegration("SendSms", version),
    });
    new CfnOutput(this, "HookUri", { value: gateway.apiEndpoint + "/sms/hook" });
    new CfnOutput(this, "SenderArn", { value: version.functionArn });
  }
}
