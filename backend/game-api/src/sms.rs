//! Public only for the disclosed, non-delivering preview. Keep this route
//! separate from authenticated game commands and from the Auth provider.
use crate::{ApiError, StatusCode, Supabase};
use lambda_http::{Request, http::Method};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

const VERSION: &str = "gambit-sms-2026-12-17-v1";
const SAMPLE: &str = "+12025550136";

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Consent {
    request_id: Uuid,
    accepted: bool,
    disclosure_version: String,
    phone: String,
}

fn validate(body: &[u8]) -> Result<Consent, ApiError> {
    let invalid = || ApiError::bad("Use the example number and confirm the current terms.");
    if body.len() > 512 {
        return Err(invalid());
    }
    let consent: Consent = serde_json::from_slice(body).map_err(|_| invalid())?;
    if !consent.accepted
        || consent.phone != SAMPLE
        || consent.disclosure_version != VERSION
        || consent.request_id.get_version_num() != 4
        || consent.request_id.get_variant() != uuid::Variant::RFC4122
    {
        return Err(invalid());
    }
    Ok(consent)
}

pub async fn record(store: &Supabase, request: Request) -> Result<Value, ApiError> {
    let origin = game_api::required_env("GAMBIT_PREVIEW_ORIGIN").ok();
    let source = request
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok());
    if request.method() != Method::POST
        || origin.is_none()
        || source != origin.as_deref()
        || request.uri().query().is_some()
    {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "Invalid preview request",
        ));
    }
    if request
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        != Some("application/json")
    {
        return Err(ApiError::bad("Expected JSON"));
    }
    let consent = validate(request.body().as_ref())?;
    let release = game_api::required_env("GAMBIT_REVISION")
        .map_err(|_| ApiError::new(StatusCode::SERVICE_UNAVAILABLE, "Preview unavailable"))?;
    let status: String = store
        .rpc(
            "preview_record_sms_consent",
            json!({
                "p_id": consent.request_id,
                "p_version": consent.disclosure_version,
                "p_phone": consent.phone,
                "p_accepted": consent.accepted,
                "p_release": release,
            }),
        )
        .await?;
    match status.as_str() {
        "recorded" => Ok(json!({"requestId": consent.request_id, "delivery": "paused"})),
        "limited" => Err(ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "Try again later",
        )),
        _ => Err(ApiError::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "Receipt unavailable",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preview_requires_fresh_explicit_consent_and_only_accepts_the_fixture() {
        let valid = json!({
            "requestId": "548c6113-bd5f-4ee4-a662-3f532e24d880",
            "phone": SAMPLE, "accepted": true, "disclosureVersion": VERSION
        });
        assert!(validate(valid.to_string().as_bytes()).is_ok());
        for (key, value) in [
            ("accepted", json!(false)),
            ("accepted", json!("true")),
            ("phone", json!("+12025550137")),
            ("requestId", json!(Uuid::nil())),
            ("disclosureVersion", json!("old")),
            ("send", json!(true)),
            ("otp", json!("123456")),
        ] {
            let mut bad = valid.clone();
            bad[key] = value;
            assert!(validate(bad.to_string().as_bytes()).is_err());
        }
        assert!(validate(&[b' '; 513]).is_err());
    }
}
