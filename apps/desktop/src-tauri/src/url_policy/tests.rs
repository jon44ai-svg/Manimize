use super::validate_provider_url;

#[test]
fn allows_https_providers() {
    for url in [
        "https://api.openai.com/v1/chat/completions",
        "https://api.anthropic.com/v1/messages",
        "https://openrouter.ai/api/v1/models",
        "https://example.com:8443/custom/v1",
        "https://192.168.1.10:8443/v1", // https LAN endpoint: user's choice
    ] {
        assert!(validate_provider_url(url).is_ok(), "{url}");
    }
}

#[test]
fn allows_http_loopback_only() {
    for url in [
        "http://localhost:11434/v1",
        "http://127.0.0.1:8799/v1",
        "http://127.5.0.9:1234/v1",
        "http://[::1]:11434/v1",
        "http://ollama.localhost:11434/v1",
    ] {
        assert!(validate_provider_url(url).is_ok(), "{url}");
    }
    for url in [
        "http://api.openai.com/v1",
        "http://192.168.1.10:11434/v1",
        "http://10.0.0.5/v1",
        "http://[::ffff:127.0.0.1]/v1", // v4-mapped: not loopback per IpAddr
    ] {
        assert!(validate_provider_url(url).is_err(), "{url}");
    }
}

#[test]
fn rejects_other_schemes_and_garbage() {
    for url in [
        "file:///etc/passwd",
        "ftp://example.com/x",
        "ws://localhost:11434/v1",
        "data:text/plain,hi",
        "javascript:alert(1)",
        "not a url",
        "",
        "//api.openai.com/v1",
    ] {
        assert!(validate_provider_url(url).is_err(), "{url}");
    }
}

#[test]
fn rejects_metadata_endpoints() {
    for url in [
        "https://169.254.169.254/latest/meta-data/",
        "http://169.254.169.254/latest/meta-data/",
        "https://[fd00:ec2::254]/latest/meta-data/",
        "https://100.100.100.200/latest/meta-data/",
        "https://metadata.google.internal/computeMetadata/v1/",
        "https://METADATA.GOOGLE.INTERNAL/",
    ] {
        assert!(validate_provider_url(url).is_err(), "{url}");
    }
}

#[test]
fn rejects_credentialed_urls() {
    for url in [
        "https://user:pass@api.openai.com/v1",
        "https://user@api.openai.com/v1",
        "http://user:pass@localhost:11434/v1",
    ] {
        assert!(validate_provider_url(url).is_err(), "{url}");
    }
}

#[test]
fn errors_do_not_echo_the_url() {
    let secret_url = "http://example.com/v1?api_key=sk-do-not-leak";
    let err = validate_provider_url(secret_url).unwrap_err();
    assert!(!err.contains("sk-do-not-leak"));
    assert!(!err.contains("example.com"));
}
