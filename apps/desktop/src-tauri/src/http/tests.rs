use super::{build_headers, clamp_timeout, parse_method};
use crate::config::{DEFAULT_HTTP_TIMEOUT, MAX_HTTP_TIMEOUT, MIN_HTTP_TIMEOUT};
use std::collections::BTreeMap;
use std::time::Duration;

#[test]
fn methods_are_allowlisted() {
    assert!(parse_method("post").is_ok());
    assert!(parse_method("GET").is_ok());
    assert!(parse_method("TRACE").is_err());
    assert!(parse_method("CONNECT").is_err());
    assert!(parse_method("").is_err());
}

#[test]
fn framing_headers_are_rejected() {
    let mut headers = BTreeMap::new();
    headers.insert("Authorization".to_string(), "Bearer x".to_string());
    assert!(build_headers(&headers).is_ok());
    headers.insert("Content-Length".to_string(), "3".to_string());
    assert!(build_headers(&headers).is_err());
}

#[test]
fn timeout_is_clamped() {
    assert_eq!(clamp_timeout(None), DEFAULT_HTTP_TIMEOUT);
    assert_eq!(clamp_timeout(Some(0)), MIN_HTTP_TIMEOUT);
    assert_eq!(clamp_timeout(Some(u64::MAX)), MAX_HTTP_TIMEOUT);
    assert_eq!(clamp_timeout(Some(8_000)), Duration::from_millis(8_000));
}
