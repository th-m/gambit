//! Supabase Auth Send SMS hook. Never log hook bodies, Twilio errors or codes.
use std::{sync::Arc, time::Duration};

use base64::{Engine, engine::general_purpose::STANDARD};
use chrono::{DateTime, Utc};
use game_api::{Supabase, required_env};
use hmac::{Hmac, Mac};
use lambda_http::{
    Body, Error, Request, Response,
    http::{Method, StatusCode},
    service_fn,
};
use reqwest::{Client, redirect::Policy};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::Sha256;
use tokio::time::timeout;
use uuid::Uuid;

type Signature = Hmac<Sha256>;

fn signing_key(secret: &str) -> Result<Signature, Error> {
    let bytes = secret
        .strip_prefix("v1,whsec_")
        .and_then(|s| STANDARD.decode(s).ok())
        .filter(|key| key.len() >= 32)
        .ok_or("Invalid SMS hook secret")?;
    Signature::new_from_slice(&bytes).map_err(|_| "Invalid SMS hook secret".into())
}

/// Standard Webhooks signs the original bytes, including JSON whitespace.
fn authentic(request: &Request, key: &Signature, now: i64) -> bool {
    let header = |name| request.headers().get(name).and_then(|v| v.to_str().ok());
    let (Some(id), Some(stamp), Some(signatures)) = (
        header("webhook-id"),
        header("webhook-timestamp"),
        header("webhook-signature"),
    ) else {
        return false;
    };
    if request.method() != Method::POST
        || request.uri().path() != "/sms/hook"
        || request.uri().query().is_some()
        || request.body().as_ref().len() > 200 * 1024
        || id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        || !stamp.parse::<i64>().is_ok_and(|ts| now.abs_diff(ts) <= 30)
    {
        return false;
    }
    let mut mac = key.clone();
    mac.update(format!("{id}.{stamp}.").as_bytes());
    mac.update(request.body().as_ref());
    // GoTrue separates multiple signatures with comma-space during rotation.
    signatures.split_ascii_whitespace().any(|part| {
        part.trim_end_matches(',')
            .strip_prefix("v1,")
            .and_then(|s| STANDARD.decode(s).ok())
            .is_some_and(|tag| mac.clone().verify_slice(&tag).is_ok())
    })
}

#[derive(Deserialize)]
struct Event {
    metadata: Metadata,
    user: User,
    sms: Sms,
}

#[derive(Deserialize)]
struct Metadata {
    name: String,
    uuid: Uuid,
    time: DateTime<Utc>,
}

#[derive(Deserialize)]
struct User {
    phone: String,
    #[serde(default)]
    new_phone: String,
    #[serde(default)]
    is_anonymous: bool,
}

#[derive(Deserialize)]
struct Sms {
    otp: String,
    phone: Option<String>,
    #[serde(default)]
    sms_type: String,
}

fn digits(number: &str) -> &str {
    number.strip_prefix('+').unwrap_or(number)
}

impl Event {
    /// GoTrue can omit the leading plus. Never use user-editable metadata.
    fn recipient(&self, now: i64) -> Option<String> {
        let n = digits(&self.user.phone);
        (self.metadata.name == "send-sms"
            && self.metadata.uuid.get_version_num() == 4
            && now.abs_diff(self.metadata.time.timestamp()) <= 30
            && !self.user.is_anonymous
            && self.user.new_phone.is_empty()
            && self.sms.sms_type.is_empty()
            && self.sms.otp.len() == 6
            && self.sms.otp.bytes().all(|b| b.is_ascii_digit())
            && n.len() == 11
            && n.starts_with('1')
            && n.bytes().all(|b| b.is_ascii_digit())
            && n.as_bytes()[1] >= b'2'
            && n.as_bytes()[4] >= b'2'
            && self
                .sms
                .phone
                .as_deref()
                .is_none_or(|phone| digits(phone) == n))
        .then(|| format!("+{n}"))
    }
}

struct Twilio {
    client: Client,
    account: String,
    service: String,
    key: String,
    secret: String,
}

impl Twilio {
    fn from_env() -> Result<Self, Error> {
        let sid = |name, prefix| -> Result<String, Error> {
            let value = required_env(name)?;
            if value.len() != 34
                || !value.starts_with(prefix)
                || !value.bytes().skip(2).all(|b| b.is_ascii_hexdigit())
            {
                return Err(format!("Invalid {name}").into());
            }
            Ok(value)
        };
        Ok(Self {
            client: Client::builder()
                .https_only(true)
                .redirect(Policy::none())
                .retry(reqwest::retry::never())
                .timeout(Duration::from_millis(2300))
                .build()?,
            account: sid("GAMBIT_TWILIO_ACCOUNT_SID", "AC")?,
            service: sid("GAMBIT_TWILIO_SERVICE_SID", "MG")?,
            key: sid("GAMBIT_TWILIO_KEY_SID", "SK")?,
            secret: required_env("GAMBIT_TWILIO_KEY_SECRET")?,
        })
    }

    fn message(&self, recipient: &str, otp: &str) -> reqwest::RequestBuilder {
        let body = format!(
            "Gambit by Thom Valadez: Your requested sign-in code is {otp}. Never share it. Reply HELP for help or STOP to opt out."
        );
        self.client
            .post(format!(
                "https://api.twilio.com/2010-04-01/Accounts/{}/Messages.json",
                self.account
            ))
            .basic_auth(&self.key, Some(&self.secret))
            .form(&[
                ("To", recipient),
                ("MessagingServiceSid", &self.service),
                ("Body", &body),
            ])
    }
}

trait Delivery {
    async fn claim(&self, input: Value) -> Result<bool, ()>;
    async fn send(&self, recipient: &str, otp: &str) -> Result<(), ()>;
}

struct Services {
    db: Supabase,
    twilio: Twilio,
}

impl Delivery for Services {
    async fn claim(&self, input: Value) -> Result<bool, ()> {
        timeout(
            Duration::from_millis(1400),
            self.db.rpc("preview_claim_sms", input),
        )
        .await
        .map_err(|_| ())?
        .map_err(|_| ())
    }

    async fn send(&self, recipient: &str, otp: &str) -> Result<(), ()> {
        let response = self
            .twilio
            .message(recipient, otp)
            .send()
            .await
            .map_err(|_| ())?;
        if response.status() == StatusCode::CREATED {
            Ok(())
        } else {
            Err(())
        }
    }
}

#[derive(Debug, PartialEq)]
enum Failure {
    Unauthorized,
    Invalid,
    Denied,
    Unavailable,
}

async fn dispatch(
    request: &Request,
    key: &Signature,
    services: &impl Delivery,
    now: i64,
) -> Result<(), Failure> {
    if !authentic(request, key, now) {
        return Err(Failure::Unauthorized);
    }
    let event: Event =
        serde_json::from_slice(request.body().as_ref()).map_err(|_| Failure::Invalid)?;
    let phone = event.recipient(now).ok_or(Failure::Invalid)?;
    // A separate PostgREST transaction commits the claim before contacting Twilio.
    // GoTrue retries change webhook-id but preserve the signed event UUID.
    let claimed = services
        .claim(json!({
            "p_phone": phone,
            "p_event_id": event.metadata.uuid,
            "p_event_at": event.metadata.time,
        }))
        .await
        .map_err(|_| Failure::Unavailable)?;
    if !claimed {
        return Err(Failure::Denied);
    }
    services
        .send(&phone, &event.sms.otp)
        .await
        .map_err(|_| Failure::Unavailable)
}

fn reply(result: Result<(), Failure>) -> Result<Response<Body>, Error> {
    // GoTrue interprets a nonempty error envelope in a 200 as a hook refusal.
    let mut response = Response::builder();
    let body = match result {
        Ok(()) => json!({}),
        Err(Failure::Unauthorized) => {
            response = response.status(StatusCode::UNAUTHORIZED);
            json!({"error":"Invalid signature"})
        }
        Err(Failure::Invalid) => json!({"error":{"http_code":400,"message":"Invalid SMS event"}}),
        Err(Failure::Denied) => {
            json!({"error":{"http_code":403,"message":"Fresh Gambit sign-in consent required"}})
        }
        Err(Failure::Unavailable) => {
            json!({"error":{"http_code":503,"message":"Text sign-in unavailable"}})
        }
    };
    Ok(response
        .header("content-type", "application/json")
        .header("cache-control", "no-store")
        .body(Body::Text(body.to_string()))?)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    let key = signing_key(&required_env("GAMBIT_HOOK_SECRET")?)?;
    let services = Arc::new(Services {
        db: Supabase::from_env()?,
        twilio: Twilio::from_env()?,
    });
    lambda_http::run(service_fn(move |request| {
        let key = key.clone();
        let services = services.clone();
        async move {
            reply(dispatch(&request, &key, services.as_ref(), Utc::now().timestamp()).await)
        }
    })).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};

    struct Mock {
        permission: Cell<Result<bool, ()>>,
        claim: RefCell<Option<Value>>,
        sent: Cell<usize>,
        fail: bool,
    }

    impl Mock {
        fn new(permission: Result<bool, ()>) -> Self {
            Self {
                permission: Cell::new(permission),
                claim: RefCell::new(None),
                sent: Cell::new(0),
                fail: false,
            }
        }
    }

    impl Delivery for Mock {
        async fn claim(&self, input: Value) -> Result<bool, ()> {
            self.claim.replace(Some(input));
            self.permission.replace(Ok(false))
        }
        async fn send(&self, recipient: &str, otp: &str) -> Result<(), ()> {
            let claim = self.claim.borrow();
            let claim = claim.as_ref().unwrap();
            assert!(claim["p_phone"] == recipient && recipient.starts_with("+1"));
            assert!(claim.get("otp").is_none() && otp.len() == 6);
            self.sent.set(self.sent.get() + 1);
            if self.fail { Err(()) } else { Ok(()) }
        }
    }

    fn request(body: String, id: &str, stamp: &str, signature: &str) -> Request {
        lambda_http::http::Request::post("/sms/hook")
            .header("webhook-id", id)
            .header("webhook-timestamp", stamp)
            .header("webhook-signature", signature)
            .body(Body::Text(body))
            .unwrap()
    }

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Fixture {
        body: String,
        webhook_id: String,
        webhook_timestamp: String,
        webhook_signature: String,
        secret: String,
    }

    // The isolated GoTrue fixture supplies its actual signed wire payload.
    // Neither database nor provider network access is possible via this mock.
    #[tokio::test]
    #[ignore = "run with ogentic/test-sms-hook.sh"]
    async fn offline_gotrue() {
        let path = std::env::var("GAMBIT_HOOK_FIXTURE").unwrap();
        let input = if path == "/dev/stdin" {
            std::io::read_to_string(std::io::stdin()).unwrap()
        } else {
            std::fs::read_to_string(path).unwrap()
        };
        let fixture: Fixture = serde_json::from_str(input.trim()).unwrap();
        let key = signing_key(&fixture.secret).unwrap();
        let now = fixture.webhook_timestamp.parse().unwrap();
        let req = request(
            fixture.body,
            &fixture.webhook_id,
            &fixture.webhook_timestamp,
            &fixture.webhook_signature,
        );
        let mock = Mock::new(Ok(true));
        assert_eq!(dispatch(&req, &key, &mock, now).await, Ok(()));
        assert_eq!(dispatch(&req, &key, &mock, now).await, Err(Failure::Denied));
        assert_eq!(mock.sent.get(), 1);
    }

    const NOW: i64 = 1_800_000_000;
    const EVENT: &str = "c20b3041-34fb-4439-8771-00753274a1f9";

    fn payload() -> Value {
        json!({
            "metadata":{"uuid": EVENT, "time":DateTime::from_timestamp(NOW, 123456789).unwrap(), "name":"send-sms"},
            "user":{"phone":"12025550101", "is_anonymous":false, "user_metadata":{"phone":"12025550199"}},
            "sms":{"otp":"012345", "phone":"+12025550101"}
        })
    }

    fn key() -> Signature {
        signing_key(&format!("v1,whsec_{}", STANDARD.encode([13; 32]))).unwrap()
    }

    fn signed(payload: Value, id: &str) -> Request {
        let body = payload.to_string();
        let mut mac = key();
        mac.update(format!("{id}.{NOW}.{body}").as_bytes());
        let signature = STANDARD.encode(mac.finalize().into_bytes());
        request(
            body,
            id,
            &NOW.to_string(),
            &format!("v1,invalid, v1,{signature}"),
        )
    }

    #[test]
    fn verifies_the_original_bytes_id_timestamp_and_only_v1_signatures() {
        assert!(signing_key("wrong").is_err());
        assert!(signing_key("v1,whsec_AA==").is_err());
        let mut req = signed(payload(), "delivery");
        assert!(authentic(&req, &key(), NOW));
        assert!(!authentic(&req, &key(), NOW + 31));
        assert!(!authentic(&req, &key(), NOW - 31));
        *req.body_mut() = Body::Text(format!(" {}", payload()));
        assert!(!authentic(&req, &key(), NOW));
        for (header, replacement) in [
            ("webhook-id", "other"),
            ("webhook-timestamp", "1800000001"),
            ("webhook-signature", "v1,invalid"),
        ] {
            let mut req = signed(payload(), "delivery");
            req.headers_mut()
                .insert(header, replacement.parse().unwrap());
            assert!(!authentic(&req, &key(), NOW));
            req.headers_mut().remove(header);
            assert!(!authentic(&req, &key(), NOW));
        }
    }

    #[tokio::test]
    async fn malformed_unsigned_or_unrelated_messages_never_reach_claim() {
        let mock = Mock::new(Ok(true));
        let mut req = signed(payload(), "unsigned");
        req.headers_mut().remove("webhook-signature");
        assert_eq!(
            dispatch(&req, &key(), &mock, NOW).await,
            Err(Failure::Unauthorized)
        );
        for (section, field, input) in [
            ("sms", "phone", json!("12025550102")),
            ("sms", "otp", json!("11111!")),
            ("sms", "otp", json!(123456)),
            ("sms", "sms_type", json!("mfa")),
            ("user", "new_phone", json!("12025550101")),
            ("user", "is_anonymous", json!(true)),
            ("user", "phone", json!(null)),
            ("metadata", "uuid", json!("invalid")),
            ("metadata", "name", json!("send-email")),
            ("metadata", "time", json!("2020-01-01T00:00:00Z")),
        ] {
            let mut body = payload();
            body[section][field] = input;
            assert_eq!(
                dispatch(&signed(body, "test"), &key(), &mock, NOW).await,
                Err(Failure::Invalid)
            );
        }
        assert!(mock.claim.borrow().is_none());
        assert_eq!(mock.sent.get(), 0);
    }

    #[tokio::test]
    async fn claims_once_even_if_twilio_fails_and_auth_retries_with_another_id() {
        for fail in [false, true] {
            let mock = Mock {
                fail,
                ..Mock::new(Ok(true))
            };
            let result = dispatch(&signed(payload(), "first"), &key(), &mock, NOW).await;
            assert_eq!(
                result,
                if fail {
                    Err(Failure::Unavailable)
                } else {
                    Ok(())
                }
            );
            assert_eq!(
                *mock.claim.borrow(),
                Some(json!({
                    "p_event_id":EVENT,"p_event_at":payload()["metadata"]["time"],"p_phone":"+12025550101"
                }))
            );
            assert_eq!(
                dispatch(&signed(payload(), "retry"), &key(), &mock, NOW).await,
                Err(Failure::Denied)
            );
            assert_eq!(mock.sent.get(), 1);
        }
    }

    #[tokio::test]
    async fn missing_consent_and_database_errors_refuse_delivery() {
        for (permission, status) in [(Ok(false), 403), (Err(()), 503)] {
            let mock = Mock::new(permission);
            let result = dispatch(&signed(payload(), "test"), &key(), &mock, NOW).await;
            let response = reply(result).unwrap();
            assert_eq!(response.status(), StatusCode::OK);
            let body: Value = serde_json::from_slice(response.body().as_ref()).unwrap();
            assert_eq!(body["error"]["http_code"], status);
            assert!(!body["error"]["message"].as_str().unwrap().is_empty());
            assert_eq!(mock.sent.get(), 0);
        }
    }

    #[test]
    fn uses_only_the_configured_messaging_service_and_approved_copy() {
        let sender = Twilio {
            client: Client::new(),
            account: "ACfixture".into(),
            service: "MGfixture".into(),
            key: "SKfixture".into(),
            secret: "fixture".into(),
        };
        let message = sender.message("+12025550101", "012345").build().unwrap();
        assert_eq!(message.method(), Method::POST);
        assert_eq!(
            message.url().as_str(),
            "https://api.twilio.com/2010-04-01/Accounts/ACfixture/Messages.json"
        );
        assert!(message.headers()["authorization"].is_sensitive());
        let form = std::str::from_utf8(message.body().unwrap().as_bytes().unwrap()).unwrap();
        assert_eq!(
            form,
            "To=%2B12025550101&MessagingServiceSid=MGfixture&Body=Gambit+by+Thom+Valadez%3A+Your+requested+sign-in+code+is+012345.+Never+share+it.+Reply+HELP+for+help+or+STOP+to+opt+out."
        );
    }
}
