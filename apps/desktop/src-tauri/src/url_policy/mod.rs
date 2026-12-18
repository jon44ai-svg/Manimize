//! URL allowlist for `http_request`.
//!
//! The webview asks Rust to call a user-configured LLM provider endpoint
//! (BYOK), so the destination is intentionally not a fixed host list.
//! What is fixed: scheme and destination class.
//!
//! - `https:` to any host except cloud metadata endpoints (below).
//! - `http:` only to loopback (`localhost`, `127.0.0.0/8`, `::1`), for
//!   local providers such as Ollama / LM Studio / the mock server.
//! - Every other scheme (`file:`, `ftp:`, `ws:`, ...) is rejected.
//! - URLs carrying credentials (`https://user:pass@host/`) are rejected:
//!   auth belongs in headers, and a credentialed URL is too easy to leak
//!   through an error message or a redirect.
//! - Cloud metadata destinations are rejected even over https:
//!   `169.254.169.254` (AWS/GCP/Azure IMDS), `fd00:ec2::254` (AWS IPv6),
//!   `100.100.100.200` (Alibaba), `metadata.google.internal`.
//!
//! Known limits, by design: this checks the URL as written, not DNS.
//! A public hostname that resolves to a private/metadata address
//! (DNS rebinding) is not detected — the caller is our own webview
//! calling an endpoint the user typed, not untrusted content, and
//! pinning resolution would break legitimate custom endpoints. LAN
//! providers over plain http (e.g. `http://192.168.1.10:11434`) are
//! therefore rejected; use https or a loopback tunnel for those.

use reqwest::Url;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

const METADATA_HOSTNAMES: [&str; 1] = ["metadata.google.internal"];

fn is_metadata_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            v4 == Ipv4Addr::new(169, 254, 169, 254) || v4 == Ipv4Addr::new(100, 100, 100, 200)
        }
        IpAddr::V6(v6) => v6 == Ipv6Addr::new(0xfd00, 0x0ec2, 0, 0, 0, 0, 0, 0x0254),
    }
}

/// Validate `raw` and return the parsed URL. Error strings are static
/// categories: they never echo the URL (its query may carry a key).
pub fn validate_provider_url(raw: &str) -> Result<Url, &'static str> {
    let url = Url::parse(raw).map_err(|_| "invalid URL")?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err("URL must not contain credentials");
    }
    let host = url.host_str().ok_or("URL has no host")?;
    // `host_str` brackets IPv6 literals (`[::1]`); strip for IP parsing.
    let host = host.trim_start_matches('[').trim_end_matches(']');
    if METADATA_HOSTNAMES.contains(&host.to_ascii_lowercase().as_str()) {
        return Err("URL host is a blocked metadata endpoint");
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if is_metadata_ip(ip) {
            return Err("URL host is a blocked metadata endpoint");
        }
    }
    match url.scheme() {
        "https" => Ok(url),
        "http" if is_loopback(&url) => Ok(url),
        "http" => Err("plain http is only allowed to loopback hosts"),
        _ => Err("URL scheme is not allowed (https, or http to loopback)"),
    }
}

fn is_loopback(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    if host.eq_ignore_ascii_case("localhost") || host.to_ascii_lowercase().ends_with(".localhost")
    {
        return true;
    }
    // `host_str` brackets IPv6 literals (`[::1]`); strip before parsing.
    let host = host.trim_start_matches('[').trim_end_matches(']');
    match host.parse::<IpAddr>() {
        Ok(ip) => ip.is_loopback(),
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests;
