import {
  BootstraplessSynthesizer, CfnOutput, CfnParameter, RemovalPolicy, Stack, Tags,
  aws_iam as iam, aws_s3 as s3,
} from "aws-cdk-lib";
import type { Construct } from "constructs";
import { target } from "./target";

/** Deploy first. Storage and the email sender outlive every preview release. */
export class GambitPreviewFoundation extends Stack {
  constructor(scope: Construct) {
    super(scope, "GambitPreviewFoundation", {
      env: target, synthesizer: new BootstraplessSynthesizer(), terminationProtection: true,
    });
    Tags.of(this).add("Environment", "preview");
    Tags.of(this).add("Project", "gambit");
    const bucket = (id: string, name: string) => new s3.Bucket(this, id, {
      bucketName: `${name}-${target.account}-${target.region}`,
      versioned: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    const packages = bucket("Packages", "gambit-preview");
    const artwork = bucket("Artwork", "gambit-artwork");

    // Supabase Auth sends sign-in email through SES. The access key is created by
    // hand and entered in Supabase, so it never appears in a template or output.
    const sender = new CfnParameter(this, "SenderAddress", {
      type: "String", allowedPattern: "[^@\\s*?]+@[a-z0-9.-]+[.][a-z]{2,}",
      description: "Verified SES address that sends sign-in email",
    }).valueAsString;
    const smtp = new iam.User(this, "Smtp", { userName: "gambit-preview-supabase-smtp" });
    smtp.addToPolicy(new iam.PolicyStatement({
      actions: ["ses:SendRawEmail"],
      resources: [this.formatArn({ service: "ses", resource: "identity", resourceName: "*" })],
      conditions: { StringEquals: { "ses:FromAddress": sender } },
    }));
    new CfnOutput(this, "ArtifactBucket", { value: packages.bucketName });
    new CfnOutput(this, "ArtworkBucket", { value: artwork.bucketName });
    new CfnOutput(this, "SmtpUser", { value: smtp.userName });
  }
}
