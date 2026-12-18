//! OS keychain commands for BYOK API keys.
//!
//! Secrets cross IPC only as command arguments / return values. They are
//! never logged, and error strings are static categories: the underlying
//! `keyring::Error` is deliberately not formatted into the message
//! (some variants carry payload bytes).
//!
//! The `keyring` calls are synchronous OS IPC (Secret Service over D-Bus
//! can block on an unlock prompt), so each runs on `spawn_blocking`
//! rather than stalling Tauri's async runtime.
//!
//! Platform stores: macOS Keychain, Windows Credential Manager, Linux
//! Secret Service. There is no Android/iOS store wired here yet; on a
//! platform without one, `Entry::new` fails and the command returns the
//! generic error below (the TS port then reports the store unavailable
//! only via `available: false` on web — a Tauri build without a store
//! still claims `available: true` and fails per call; see README).

use crate::config::{MAX_KEYCHAIN_ID_CHARS, MAX_SECRET_BYTES};

fn validate_id(label: &str, value: &str) -> Result<(), String> {
    if value.trim().is_empty() {
        return Err(format!("keychain {label} must not be empty"));
    }
    if value.chars().count() > MAX_KEYCHAIN_ID_CHARS {
        return Err(format!("keychain {label} is too long"));
    }
    if value.chars().any(char::is_control) {
        return Err(format!("keychain {label} contains control characters"));
    }
    Ok(())
}

fn validate_ids(service: &str, account: &str) -> Result<(), String> {
    validate_id("service", service)?;
    validate_id("account", account)
}

fn entry(service: &str, account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(service, account)
        .map_err(|_| "keychain is unavailable on this platform".to_string())
}

async fn blocking<T, F>(operation: &'static str, work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|_| format!("keychain {operation} failed"))?
}

#[tauri::command]
pub async fn keychain_set(service: String, account: String, secret: String) -> Result<(), String> {
    validate_ids(&service, &account)?;
    if secret.is_empty() {
        return Err("keychain secret must not be empty".to_string());
    }
    if secret.len() > MAX_SECRET_BYTES {
        return Err("keychain secret is too long".to_string());
    }
    blocking("set", move || {
        entry(&service, &account)?
            .set_password(&secret)
            .map_err(|_| "keychain set failed".to_string())
    })
    .await
}

#[tauri::command]
pub async fn keychain_get(service: String, account: String) -> Result<Option<String>, String> {
    validate_ids(&service, &account)?;
    blocking("get", move || match entry(&service, &account)?.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("keychain get failed".to_string()),
    })
    .await
}

#[tauri::command]
pub async fn keychain_delete(service: String, account: String) -> Result<(), String> {
    validate_ids(&service, &account)?;
    // Idempotent: deleting an absent entry is success, so callers can
    // clear a key without first checking whether one was stored.
    blocking("delete", move || {
        match entry(&service, &account)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err("keychain delete failed".to_string()),
        }
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::{validate_id, validate_ids};

    #[test]
    fn accepts_provider_ids() {
        assert!(validate_ids("app.manimize.desktop", "openai").is_ok());
        assert!(validate_id("account", "custom:https://example.com/v1").is_ok());
    }

    #[test]
    fn rejects_empty_control_and_overlong_ids() {
        assert!(validate_id("service", "").is_err());
        assert!(validate_id("service", "   ").is_err());
        assert!(validate_id("account", "a\nb").is_err());
        assert!(validate_id("account", &"x".repeat(257)).is_err());
        assert!(validate_id("account", &"x".repeat(256)).is_ok());
    }
}
