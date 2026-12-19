/**
 * Trusted Python prelude, executed by the host inside Pyodide before any
 * user code. User code gets a fresh namespace whose builtins lack
 * open/eval/exec/compile/input, whose __import__ serves only pre-loaded
 * allowlisted modules, plus `emit_scene`. No JS object is ever passed into
 * Python; emitted IR crosses back as JSON and is host-validated.
 * CPython-level restrictions are defense-in-depth — the boundary is the
 * WASM worker (docs/SANDBOXING.md). */
export function buildPrelude(allowedModules: readonly string[]): string {
  const allowedLiteral = allowedModules.map((name) => JSON.stringify(name)).join(", ");
  return `
def _manimize_main(_code, _max_output, _max_emitted):
    import builtins as _builtins
    import difflib as _difflib  # traceback suggestions import this lazily
    import linecache as _linecache  # ditto, for source lines in tracebacks
    import io as _io
    import json as _json
    import sys as _sys
    import traceback as _traceback

    _dumps = _json.dumps
    _format_exc = _traceback.format_exception

    # Pre-import the allowlist while imports still work. After the audit
    # hook below is installed, "open" and "import" are denied outright, so
    # no module (allowlisted or not) can be loaded during user execution.
    _allowed = {}
    for _name in (${allowedLiteral}):
        try:
            _allowed[_name] = __import__(_name, fromlist=["__name__"])
        except Exception:
            pass  # unavailable in this build: user import fails cleanly

    def _audit_hook(event, args):
        if event in ("open", "import", "marshal.loads", "pickle.find_class"):
            raise PermissionError("sandbox: " + event + " is denied")
        _prefixes = ("socket.", "os.", "ctypes.", "subprocess.", "urllib.",
                     "webbrowser.", "ftplib.", "smtplib.", "poplib.", "imaplib.",
                     "nntplib.", "telnetlib.", "http.client.", "ssl.")
        if event.startswith(_prefixes):
            raise PermissionError("sandbox: " + event + " is denied")

    _sys.addaudithook(_audit_hook)

    _state = {"emitted": [], "emit_count": 0, "output_overflow": False,
              "emitted_too_large": False}

    class _CappedWriter(_io.TextIOBase):
        def __init__(self, chunks):
            self._chunks = chunks
            self._size = 0

        def writable(self):
            return True

        def write(self, text):
            if not isinstance(text, str):
                text = str(text)
            room = _max_output - self._size
            if room <= 0:
                if text:
                    _state["output_overflow"] = True
                return len(text)
            piece = text[:room]
            self._chunks.append(piece)
            self._size += len(piece)
            if len(piece) < len(text):
                _state["output_overflow"] = True
            return len(text)

    def emit_scene(ir):
        """Whitelisted API: hand scene IR (a plain dict) to the host once."""
        _state["emit_count"] += 1
        if _state["emit_count"] > 1:
            raise RuntimeError("emit_scene may be called exactly once")
        if not isinstance(ir, dict):
            raise TypeError("emit_scene expects a dict of scene IR")
        try:
            text = _dumps(ir, ensure_ascii=False, separators=(",", ":"),
                          allow_nan=False)
        except (TypeError, ValueError) as exc:
            raise TypeError("emit_scene IR is not JSON-serializable: " + str(exc))
        if len(text.encode("utf-8")) > _max_emitted:
            _state["emitted"] = []
            _state["emitted_too_large"] = True
            raise ValueError("emitted scene IR exceeds the size cap")
        _state["emitted"] = [text]

    def _restricted_import(name, globals=None, locals=None, fromlist=(), level=0):
        if level != 0 or not isinstance(name, str):
            raise ImportError("sandbox: relative imports are denied")
        module = _allowed.get(name)
        if module is None:
            raise ImportError("sandbox: import of " + repr(name) + " is denied")
        if fromlist:
            return module
        return _allowed.get(name.split(".")[0], module)

    _denied_builtins = {"open", "eval", "exec", "compile", "input", "help",
                        "breakpoint", "exit", "quit", "globals", "locals",
                        "vars", "memoryview"}
    _safe_builtins = {k: v for k, v in vars(_builtins).items()
                      if k not in _denied_builtins}
    _safe_builtins["__import__"] = _restricted_import

    _namespace = {"__name__": "__manimize_scene__",
                  "__builtins__": _safe_builtins, "emit_scene": emit_scene}
    _stdout_chunks, _stderr_chunks = [], []
    _old_stdout, _old_stderr = _sys.stdout, _sys.stderr
    _result = {"status": "ok", "emitted": None, "error_type": None,
               "traceback": None}
    try:
        _sys.stdout = _CappedWriter(_stdout_chunks)
        _sys.stderr = _CappedWriter(_stderr_chunks)
        try:
            _compiled = compile(_code, "<manimize-scene>", "exec")
            exec(_compiled, _namespace)
        finally:
            _sys.stdout, _sys.stderr = _old_stdout, _old_stderr
    except BaseException as exc:  # user code: report, never propagate
        _result["status"] = "python_error"
        _result["error_type"] = type(exc).__name__
        try:
            _result["traceback"] = "".join(
                _format_exc(type(exc), exc, exc.__traceback__)
            )[-8192:]
        except Exception:
            _result["traceback"] = type(exc).__name__ + ": " + str(exc)
    if _state["emit_count"] > 1:
        _result["status"] = "multiple_scenes_emitted"
    elif _result["status"] == "ok" and _state["emit_count"] == 0:
        _result["status"] = "no_scene_emitted"
    if _state["emitted_too_large"]:
        _result["status"] = "emitted_too_large"
    if _state["output_overflow"]:
        _result["status"] = "output_too_large"
    if _state["emitted"]:
        _result["emitted"] = _state["emitted"][0]
    _result["stdout"] = "".join(_stdout_chunks)
    _result["stderr"] = "".join(_stderr_chunks)
    return _dumps(_result)

_manimize_main(__manimize_code__, __manimize_max_output__, __manimize_max_emitted__)
`;
}
