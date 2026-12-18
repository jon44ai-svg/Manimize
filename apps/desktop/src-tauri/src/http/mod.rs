//! `http_request`: buffered HTTP proxy for LLM provider calls.
//!
//! Why Rust at all when the webview could `fetch` directly (CSP allows
//! it, see README)? CORS: several provider APIs send no
//! `Access-Control-Allow-Origin`, so a webview fetch fails where a
//! native request succeeds. This command is that native path.
//!
//! Limits, honestly: the response is fully buffered (capped, see
//! `config::MAX_RESPONSE_BODY_BYTES`) and returned in one IPC message,
//! so there is no streaming — an SSE reply arrives whole, after the
//! provider finishes. Cancellation is also one-sided: if the TS caller
//! aborts, it stops waiting, but this request runs to its timeout.
//! Headers and bodies are never logged, and error strings are static
//! categories that never echo the URL, headers, or body (any of which
//! may carry the API key).

mod response;

#[cfg(test)]
mod tests;

use crate::config::{
    CONNECT_TIMEOUT, DEFAULT_HTTP_TIMEOUT, MAX_HTTP_TIMEOUT, MAX_REDIRECTS,
    MAX_REQUEST_BODY_BYTES, MAX_REQUEST_HEADERS, MIN_HTTP_TIMEOUT,
};
use crate::url_policy::validate_provider_url;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use response::{collect_headers, describe_error, read_body};
pub use response::HttpResponse;
use std::collections::BTreeMap;
use std::time::Duration;

/// Headers the caller must not set: reqwest owns framing/host, and a
/// caller-supplied value would either be ignored or corrupt the request.
const FORBIDDEN_REQUEST_HEADERS: [&str; 4] =
    ["host", "content-length", "connection", "transfer-encoding"];

fn parse_method(method: &str) -> Result<reqwest::Method, String> {
    match method.to_ascii_uppercase().as_str() {
        "GET" => Ok(reqwest::Method::GET),
        "POST" => Ok(reqwest::Method::POST),
        "PUT" => Ok(reqwest::Method::PUT),
        "PATCH" => Ok(reqwest::Method::PATCH),
        "DELETE" => Ok(reqwest::Method::DELETE),
        "HEAD" => Ok(reqwest::Method::HEAD),
        _ => Err("http method is not allowed".to_string()),
    }
}

fn build_headers(headers: &BTreeMap<String, String>) -> Result<HeaderMap, String> {
    if headers.len() > MAX_REQUEST_HEADERS {
        return Err("too many request headers".to_string());
    }
    let mut map = HeaderMap::new();
    for (name, value) in headers {
        if FORBIDDEN_REQUEST_HEADERS.contains(&name.to_ascii_lowercase().as_str()) {
            return Err("request header is not allowed".to_string());
        }
        let name = HeaderName::from_bytes(name.as_bytes())
            .map_err(|_| "invalid request header name".to_string())?;
        let value =
            HeaderValue::from_str(value).map_err(|_| "invalid request header value".to_string())?;
        map.insert(name, value);
    }
    Ok(map)
}

fn clamp_timeout(timeout_ms: Option<u64>) -> Duration {
    match timeout_ms {
        Some(ms) => Duration::from_millis(ms).clamp(MIN_HTTP_TIMEOUT, MAX_HTTP_TIMEOUT),
        None => DEFAULT_HTTP_TIMEOUT,
    }
}

fn build_client(timeout: Duration) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(timeout)
        .connect_timeout(CONNECT_TIMEOUT)
        // Every redirect hop re-runs the URL policy, so an https provider
        // cannot bounce the request to plain http or a metadata host.
        // (reqwest also strips Authorization on cross-host redirects.)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() > MAX_REDIRECTS {
                attempt.error("too many redirects")
            } else if validate_provider_url(attempt.url().as_str()).is_err() {
                attempt.error("redirect target is not allowed")
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|_| "http client could not be created".to_string())
}

#[tauri::command]
pub async fn http_request(
    method: String,
    url: String,
    headers: BTreeMap<String, String>,
    body: Option<String>,
    timeout_ms: Option<u64>,
) -> Result<HttpResponse, String> {
    let url = validate_provider_url(&url).map_err(str::to_string)?;
    let method = parse_method(&method)?;
    let headers = build_headers(&headers)?;
    if body.as_ref().is_some_and(|b| b.len() > MAX_REQUEST_BODY_BYTES) {
        return Err("http request body is too large".to_string());
    }
    let client = build_client(clamp_timeout(timeout_ms))?;
    let mut request = client.request(method, url).headers(headers);
    if let Some(body) = body {
        request = request.body(body);
    }
    let mut response = request.send().await.map_err(|e| describe_error(&e))?;
    let status = response.status().as_u16();
    let headers = collect_headers(response.headers());
    let body = read_body(&mut response).await?;
    Ok(HttpResponse {
        status,
        headers,
        body,
    })
}
