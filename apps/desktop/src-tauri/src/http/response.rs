//! Buffered response handling for `http_request`: status, headers, and
//! a size-capped text body, ready to cross IPC in one message.

use crate::config::MAX_RESPONSE_BODY_BYTES;
use reqwest::header::HeaderMap;
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Serialize)]
pub struct HttpResponse {
    pub status: u16,
    /// Lower-cased header names; repeated headers joined with ", ".
    pub headers: BTreeMap<String, String>,
    pub body: String,
}

/// Static error categories only: `reqwest::Error`'s Display embeds the
/// URL, whose query may carry a key, so it is never formatted here.
pub fn describe_error(error: &reqwest::Error) -> String {
    if error.is_timeout() {
        "http request timed out".to_string()
    } else if error.is_connect() {
        "http request could not connect".to_string()
    } else if error.is_redirect() {
        "http request redirect was rejected".to_string()
    } else if error.is_body() || error.is_decode() {
        "http response body could not be read".to_string()
    } else {
        "http request failed".to_string()
    }
}

pub async fn read_body(response: &mut reqwest::Response) -> Result<String, String> {
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| describe_error(&e))? {
        if bytes.len() + chunk.len() > MAX_RESPONSE_BODY_BYTES {
            return Err("http response body is too large".to_string());
        }
        bytes.extend_from_slice(&chunk);
    }
    // Provider replies are JSON/SSE text; lossy conversion keeps a
    // stray invalid byte from failing an otherwise usable response.
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn collect_headers(headers: &HeaderMap) -> BTreeMap<String, String> {
    let mut collected: BTreeMap<String, String> = BTreeMap::new();
    for (name, value) in headers {
        // Non-UTF8 header values are dropped rather than mangled.
        if let Ok(value) = value.to_str() {
            collected
                .entry(name.as_str().to_string())
                .and_modify(|existing| {
                    existing.push_str(", ");
                    existing.push_str(value);
                })
                .or_insert_with(|| value.to_string());
        }
    }
    collected
}
