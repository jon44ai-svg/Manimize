/**
 * Trusted Python prelude, executed by the host inside Pyodide before user
 * code. Optional host-trusted `setupCode` (e.g. the manim shim) execs
 * first with full builtins/real imports, pre-lockdown; it may register
 * fake modules in `_manimize_importable` and must exec nested user code
 * with `_manimize_user_builtins`. User code then runs restricted (no
 * open/eval/exec/compile/globals; __import__ serves allowlisted +
 * setup-registered modules) plus `emit_scene`. No JS object enters
 * Python; IR crosses back as JSON, host-validated. CPython restrictions
 * are defense-in-depth — the boundary is the WASM worker (SANDBOXING.md).
 */
export function buildPrelude(allowedModules: readonly string[]): string {
  const allowedLiteral = allowedModules.map((name) => JSON.stringify(name)).join(", ");
  return `
def _manimize_main(_code, _setup, _max_output, _max_emitted):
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
    _importable = {}  # setup-registered fakes (e.g. manim, numpy)
    def _audit_hook(event, args):
        if event in ("open", "import", "marshal.loads", "pickle.find_class"):
            raise PermissionError("sandbox: " + event + " is denied")
        _prefixes = ("socket.", "os.", "ctypes.", "subprocess.", "urllib.",
                     "webbrowser.", "ftplib.", "smtplib.", "poplib.", "imaplib.",
                     "nntplib.", "telnetlib.", "http.client.", "ssl.")
        if event.startswith(_prefixes):
            raise PermissionError("sandbox: " + event + " is denied")
    _state = {"emitted": [], "emit_count": 0, "output_overflow": False,
              "emitted_too_large": False}
    class _CappedWriter(_io.TextIOBase):
        def __init__(self, chunks):
            self._chunks = chunks
            self._size = 0

        def writable(self): return True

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
        module = _importable.get(name, _allowed.get(name))
        if module is None:
            raise ImportError("sandbox: import of " + repr(name) + " is denied")
        if fromlist:
            return module
        root = name.split(".")[0]
        return _importable.get(root, _allowed.get(root, module))
    _denied_builtins = {"open", "eval", "exec", "compile", "input", "help",
                        "breakpoint", "exit", "quit", "globals", "locals",
                        "vars", "memoryview"}
    _safe_builtins = {k: v for k, v in vars(_builtins).items()
                      if k not in _denied_builtins}
    _safe_builtins["__import__"] = _restricted_import
    _namespace = {"__name__": "__manimize_scene__",
                  "__builtins__": _safe_builtins, "emit_scene": emit_scene,
                  "_manimize_user_builtins": dict(_safe_builtins),
                  "_manimize_importable": _importable}
    _stdout_chunks, _stderr_chunks = [], []
    _old_stdout, _old_stderr = _sys.stdout, _sys.stderr
    _result = {"status": "ok", "emitted": None, "error_type": None, "traceback": None}
    _phase = "setup" if _setup else "user"
    try:
        _sys.stdout = _CappedWriter(_stdout_chunks)
        _sys.stderr = _CappedWriter(_stderr_chunks)
        try:
            if _setup:
                # Trusted tier: full builtins + real imports, pre-lockdown.
                _namespace["__builtins__"] = vars(_builtins)
                try:
                    exec(compile(_setup, "<manimize-setup>", "exec"), _namespace)
                finally:
                    _namespace["__builtins__"] = _safe_builtins
            _phase = "user"
            _sys.addaudithook(_audit_hook)
            exec(compile(_code, "<manimize-scene>", "exec"), _namespace)
        finally:
            _sys.stdout, _sys.stderr = _old_stdout, _old_stderr
    except BaseException as exc:  # setup/user code: report, never propagate
        _result["status"] = "setup_error" if _phase == "setup" else "python_error"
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

_manimize_main(__manimize_code__, __manimize_setup__,
               __manimize_max_output__, __manimize_max_emitted__)
`;
}
