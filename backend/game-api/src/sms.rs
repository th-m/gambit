//! Only a fresh v2 authorization can request one text. Paused proof stays inert.
use crate::{ApiError, StatusCode, Supabase};
use lambda_http::{Request, http::Method};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

const VERSION: &str = "gambit-sms-2026-12-17-v1";
const LIVE_VERSION: &str = "gambit-sms-2026-12-18-v2";
const SAMPLE: &str = "+12025550136";

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Consent {
    request_id: Uuid,
    accepted: bool,
    disclosure_version: String,
    phone: String,
}

fn eligible(phone: &str) -> bool {
    let b = phone.as_bytes();
    b.len() == 12
        && phone.starts_with("+1")
        && b[2..].iter().all(u8::is_ascii_digit)
        && b[2] >= b'2'
        && b[5] >= b'2'
        && &b[5..10] != b"55501"
}

fn validate(body: &[u8], enabled: bool) -> Result<Consent, ApiError> {
    let invalid = || ApiError::bad("Check your US number and confirm the current terms.");
    if body.len() > 512 {
        return Err(invalid());
    }
    let consent: Consent = serde_json::from_slice(body).map_err(|_| invalid())?;
    let paused = consent.phone == SAMPLE && consent.disclosure_version == VERSION;
    let live = enabled && consent.disclosure_version == LIVE_VERSION && eligible(&consent.phone);
    if !consent.accepted
        || !(paused || live)
        || consent.request_id.get_version_num() != 4
        || consent.request_id.get_variant() != uuid::Variant::RFC4122
    {
        return Err(invalid());
    }
    Ok(consent)
}

pub async fn record(
    store: &Supabase,
    publishable_key: &str,
    request: Request,
) -> Result<Value, ApiError> {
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
    let enabled = game_api::required_env("GAMBIT_SMS_DELIVERY").is_ok_and(|s| s == "enabled");
    let consent = validate(request.body().as_ref(), enabled)?;
    let live = consent.disclosure_version == LIVE_VERSION;
    let release = game_api::required_env("GAMBIT_REVISION")
        .map_err(|_| ApiError::new(StatusCode::SERVICE_UNAVAILABLE, "Preview unavailable"))?;
    let status: String = store
        .rpc(
            if live {
                "preview_authorize_sms"
            } else {
                "preview_record_sms_consent"
            },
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
        "recorded" if !live => Ok(json!({"requestId": consent.request_id, "delivery": "paused"})),
        "authorized" if live => match store.request_sms(publishable_key, &consent.phone).await? {
            200..=299 => Ok(json!({"requestId":consent.request_id, "delivery":"requested"})),
            429 => Err(ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "Try again later",
            )),
            _ => Err(ApiError::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "Text sign-in unavailable",
            )),
        },
        "limited" | "duplicate" => Err(ApiError::new(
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
    fn genuine_requests_need_live_consent_and_the_deployment_flag() {
        let valid = json!({"requestId":"548c6113-bd5f-4ee4-a662-3f532e24d880","phone":"+12025552222","accepted":true,"disclosureVersion":LIVE_VERSION});
        let bytes = valid.to_string();
        assert!(validate(bytes.as_bytes(), true).is_ok());
        assert!(validate(bytes.as_bytes(), false).is_err());
        for (k, v) in [
            ("phone", json!(SAMPLE)),
            ("phone", json!("+442055552222")),
            ("phone", json!("+1(202)5552")),
            ("accepted", json!(false)),
            ("disclosureVersion", json!(VERSION)),
        ] {
            let mut bad = valid.clone();
            bad[k] = v;
            assert!(validate(bad.to_string().as_bytes(), true).is_err());
        }
    }
    #[test]
    fn preview_requires_fresh_explicit_consent_and_only_accepts_the_fixture() {
        let valid = json!({
            "requestId": "548c6113-bd5f-4ee4-a662-3f532e24d880",
            "phone": SAMPLE, "accepted": true, "disclosureVersion": VERSION
        });
        assert!(validate(valid.to_string().as_bytes(), false).is_ok());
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
            assert!(validate(bad.to_string().as_bytes(), false).is_err());
        }
        assert!(validate(&[b' '; 513], false).is_err());
    }
}
