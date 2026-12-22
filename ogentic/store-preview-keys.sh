#!/usr/bin/env bash
# Ask for the preview Supabase keys and store them in AWS Secrets Manager.
# Typed values stay hidden and never reach a file, argument, log or shell history.
set -euo pipefail
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PROFILE=${GAMBIT_AWS_PROFILE:-gambit} AWS_REGION=us-west-2 AWS_PAGER=""
account=890689543537 name=gambit/preview/supabase ref=uhirywrobyjwnwcivocm
[[ $(aws sts get-caller-identity --query Account --output text) == "$account" ]] || { echo "Sign in to AWS account $account first."; exit 1; }
echo "Open https://supabase.com/dashboard/project/$ref/settings/api-keys"
read -rsp "Publishable (or anon) key: " public; echo
read -rsp "Secret (or service_role) key: " private; echo
printf '%s\n%s\n' "$public" "$private" | python3 -Ic '
import base64, json, sys
public, private = sys.stdin.read().split("\n")[:2]
def check(key, prefix, role):
    if key.startswith(prefix) and len(key) > len(prefix) + 10: return
    try:
        body = key.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if claims["role"] == role and claims["ref"] == sys.argv[1]: return
    except Exception: pass
    sys.exit("That is not the " + role + " key for the gambit project. Nothing was stored.")
check(public, "sb_publishable_", "anon")
check(private, "sb_secret_", "service_role")
print(json.dumps({"publishableKey": public, "serviceRoleKey": private}), end="")
' "$ref" | {
  value=$(cat); [[ -n $value ]] || exit 1
  if aws secretsmanager describe-secret --secret-id "$name" >/dev/null 2>&1; then
    aws secretsmanager put-secret-value --secret-id "$name" --secret-string file:///dev/stdin --query Name --output text <<<"$value"
  else
    aws secretsmanager create-secret --name "$name" --secret-string file:///dev/stdin --tags Key=Project,Value=gambit Key=Environment,Value=preview --query Name --output text <<<"$value"
  fi
}
echo "Stored."
