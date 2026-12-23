use std::{collections::HashMap, env, fmt, time::Duration};

use gambit_rules::Game;
use reqwest::{Client, Url, redirect::Policy};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Value, json};
use uuid::Uuid;

/// Only Supabase Auth's verified record may authorize a host.
#[derive(Deserialize)]
pub struct Actor {
    pub id: Uuid,
    pub is_anonymous: bool,
    email: Option<String>,
    phone: Option<String>,
    email_confirmed_at: Option<String>,
    phone_confirmed_at: Option<String>,
}

impl Actor {
    /// Never accept fallback labels from a client or editable profile metadata.
    /// With two verified methods Auth's original provider need not be the current
    /// login method. Use a temporary player number rather than disclose the wrong one.
    pub fn lobby_contact(&self) -> Option<String> {
        if self.is_anonymous {
            return None;
        }
        let verified = |contact: &Option<String>, confirmed: &Option<String>| {
            contact
                .as_ref()
                .filter(|s| {
                    confirmed.as_ref().is_some_and(|t| !t.is_empty())
                        && !s.is_empty()
                        && s.len() <= 512
                        && !s.chars().any(char::is_control)
                })
                .cloned()
        };
        match (
            verified(&self.email, &self.email_confirmed_at),
            verified(&self.phone, &self.phone_confirmed_at),
        ) {
            (Some(email), None) => Some(email),
            (None, Some(phone)) => Some(format!("+{}", phone.trim_start_matches('+'))),
            _ => None,
        }
    }
}

#[derive(Debug)]
pub struct ServiceError(&'static str);

impl ServiceError {
    pub fn new(message: &'static str) -> Self {
        Self(message)
    }
}

impl fmt::Display for ServiceError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0)
    }
}

impl std::error::Error for ServiceError {}

pub fn required_env(name: &str) -> Result<String, Box<dyn std::error::Error + Send + Sync>> {
    let value = env::var(name).map_err(|_| format!("Missing {name}"))?;
    if value.trim().is_empty() {
        return Err(format!("Missing {name}").into());
    }
    Ok(value)
}

#[derive(Clone)]
pub struct Supabase {
    http: Client,
    base: Url,
    service_key: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub status: String,
    pub state: Option<Game>,
    pub revision: Option<u64>,
    pub finished: Option<bool>,
    pub callback_id: Option<String>,
    pub command: Option<Value>,
    #[serde(default)]
    pub labels: HashMap<String, String>,
}

impl Snapshot {
    pub fn game(&self) -> Result<&Game, ServiceError> {
        let game = self
            .state
            .as_ref()
            .ok_or_else(|| ServiceError::new("Game state unavailable"))?;
        if self.revision != Some(game.revision) || self.finished != Some(game.finished()) {
            return Err(ServiceError::new(
                "Game state does not match its stored revision",
            ));
        }
        Ok(game)
    }
}

impl Supabase {
    pub fn from_env() -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let origin = required_env("SUPABASE_URL")?;
        let key = required_env("SUPABASE_SERVICE_ROLE_KEY")?;
        Ok(Self::new(&origin, key)?)
    }

    pub fn new(origin: &str, service_key: String) -> Result<Self, ServiceError> {
        let mut base =
            Url::parse(origin).map_err(|_| ServiceError::new("Invalid Supabase origin"))?;
        let local = matches!(base.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
        if !(base.scheme() == "https" || local && base.scheme() == "http")
            || base.host_str().is_none()
            || !base.username().is_empty()
            || base.password().is_some()
            || base.query().is_some()
            || base.fragment().is_some()
            || base.path() != "/"
        {
            return Err(ServiceError::new("Invalid Supabase origin"));
        }

        base.set_path("/");
        let http = Client::builder()
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(3))
            .timeout(Duration::from_secs(8))
            .build()
            .map_err(|_| ServiceError::new("Could not configure Supabase HTTP client"))?;
        Ok(Self {
            http,
            base,
            service_key,
        })
    }

    /// Do not retry a paid operation or propagate provider errors containing PII.
    pub async fn request_sms(
        &self,
        publishable_key: &str,
        phone: &str,
    ) -> Result<u16, ServiceError> {
        let url = self
            .base
            .join("auth/v1/otp")
            .map_err(|_| ServiceError::new("Invalid Auth URL"))?;
        self.http
            .post(url)
            .header("apikey", publishable_key)
            .json(&json!({"phone":phone,"channel":"sms","create_user":true}))
            .send()
            .await
            .map(|r| r.status().as_u16())
            .map_err(|_| ServiceError::new("Text sign-in unavailable"))
    }

    pub async fn actor(
        &self,
        publishable_key: &str,
        access_token: &str,
    ) -> Result<Option<Actor>, ServiceError> {
        let url = self
            .base
            .join("auth/v1/user")
            .map_err(|_| ServiceError::new("Invalid Supabase Auth URL"))?;
        let response = self
            .http
            .get(url)
            .header("apikey", publishable_key)
            .bearer_auth(access_token)
            .send()
            .await
            .map_err(|_| ServiceError::new("Supabase Auth unavailable"))?;
        if matches!(response.status().as_u16(), 401 | 403) {
            return Ok(None);
        }
        if !response.status().is_success() {
            return Err(ServiceError::new("Supabase Auth unavailable"));
        }
        let user = response
            .json::<Actor>()
            .await
            .map_err(|_| ServiceError::new("Invalid Supabase Auth response"))?;
        Ok(Some(user))
    }

    pub async fn rpc<T: DeserializeOwned>(
        &self,
        name: &'static str,
        input: Value,
    ) -> Result<T, ServiceError> {
        let url = self
            .base
            .join(&format!("rest/v1/rpc/{name}"))
            .map_err(|_| ServiceError::new("Invalid Supabase RPC URL"))?;
        let mut request = self.http.post(url).header("apikey", &self.service_key);
        if !self.service_key.starts_with("sb_secret_") {
            request = request.bearer_auth(&self.service_key);
        }
        let response = request
            .json(&input)
            .send()
            .await
            .map_err(|_| ServiceError::new("Preview database unavailable"))?;
        if !response.status().is_success() {
            return Err(ServiceError::new("Preview database rejected the operation"));
        }
        response
            .json()
            .await
            .map_err(|_| ServiceError::new("Invalid preview database response"))
    }

    pub async fn load(
        &self,
        code: &str,
        receipt: Option<(&str, &str)>,
    ) -> Result<Snapshot, ServiceError> {
        let (actor, command_id) = receipt.unzip();
        self.rpc(
            "preview_game_get",
            json!({
                "p_code": code, "p_actor": actor, "p_command_id": command_id,
            }),
        )
        .await
    }
}

pub fn invitation_code(value: &str) -> Option<String> {
    let code = value.trim().to_ascii_uppercase();
    (matches!(code.len(), 6 | 8)
        && code
            .bytes()
            .all(|byte| byte.is_ascii_uppercase() || (b'2'..=b'9').contains(&byte)))
    .then_some(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guest_status_comes_only_from_the_verified_auth_user() {
        let id = "74a8bd4a-b3fb-4476-b1ce-8d711bee3498";
        let guest = json!({"id":id, "is_anonymous":true, "user_metadata":{"is_anonymous":false}});
        assert!(serde_json::from_value::<Actor>(guest).unwrap().is_anonymous);
        assert!(serde_json::from_value::<Actor>(json!({"id":id})).is_err());
    }

    #[test]
    fn temporary_labels_require_one_unambiguous_verified_contact() {
        fn contact(user: &Value) -> Option<String> {
            serde_json::from_value::<Actor>(user.clone())
                .unwrap()
                .lobby_contact()
        }
        let mut user = json!({
            "id":"74a8bd4a-b3fb-4476-b1ce-8d711bee3498", "is_anonymous":false,
            "email":"maya.chen@neighborhoodgameclub.example", "phone":"12025550142",
            "user_metadata":{"email":"wrong@example.com","email_verified":true}
        });
        assert_eq!(contact(&user), None);
        user["email_confirmed_at"] = json!("2026-01-01T00:00:00Z");
        assert_eq!(contact(&user).as_deref(), user["email"].as_str());
        user["phone_confirmed_at"] = user["email_confirmed_at"].clone();
        assert_eq!(contact(&user), None);
        user["email"] = Value::Null;
        assert_eq!(contact(&user).as_deref(), Some("+12025550142"));
        user["phone"] = json!("+12025550142");
        assert_eq!(contact(&user).as_deref(), Some("+12025550142"));
        user["is_anonymous"] = json!(true);
        assert_eq!(contact(&user), None);
    }

    #[test]
    fn normalizes_invitation_codes_and_rejects_invalid_input() {
        assert_eq!(invitation_code(" gx8n77ab "), Some("GX8N77AB".into()));
        assert_eq!(invitation_code(" q2x9mt "), Some("Q2X9MT".into()));
        assert_eq!(invitation_code("GX8N77A"), None);
        assert_eq!(invitation_code("GX8N77A1"), None);
        for seed in [0, 1, 42, u32::MAX] {
            let code = gambit_rules::room_code(seed);
            assert_eq!(code.len(), 6);
            assert_eq!(invitation_code(&code), Some(code));
        }
        assert_eq!(invitation_code("../../AB"), None);
    }

    #[test]
    fn configures_an_origin_without_redirects_or_embedded_credentials() {
        assert!(Supabase::new("https://example.supabase.co", "test".into()).is_ok());
        assert!(Supabase::new("http://127.0.0.1:54321", "test".into()).is_ok());
        assert!(Supabase::new("http://example.supabase.co", "test".into()).is_err());
        assert!(Supabase::new("https://user@example.supabase.co", "test".into()).is_err());
    }
}
