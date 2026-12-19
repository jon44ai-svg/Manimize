/**
 * Shim chunk: errors, colors, constants, symbolic expressions.
 * Chunks concatenate in order into one Python module (shim-source.ts);
 * Python here must avoid backticks and dollar-brace sequences.
 */
export const SHIM_CHUNK_CORE = String.raw`
# Manimize manim shim: Manim-like subset compiling to Scene IR v1.
# Not real Manim: construct() runs once, recording nodes + tracks.
import copy as _copy, json as _json, math as _math, re as _re, sys as _sys
import traceback as _tb, types as _types

class UnsupportedError(Exception):
    """Structured refusal: feature + alternatives to use instead."""

    def __init__(self, feature, alternatives=(), detail=""):
        self.feature = feature
        self.alternatives = list(alternatives)
        message = "Unsupported in Manimize manim shim: " + str(feature)
        if detail:
            message += " (" + detail + ")"
        if self.alternatives:
            message += ". Alternatives: " + "; ".join(self.alternatives)
        super().__init__(message)

    def to_dict(self):
        return {"kind": "unsupported", "feature": self.feature,
                "alternatives": self.alternatives, "message": str(self)}

WHITE = "#ffffff"; BLACK = "#000000"; BLUE = "#58c4dd"; BLUE_B = "#9cdceb"
BLUE_C = "#58c4dd"; BLUE_D = "#29abca"; GREEN = "#83c167"; GREEN_B = "#a6cf8c"
YELLOW = "#ffff00"; GOLD = "#ffd166"; RED = "#fc6255"; RED_B = "#ff8080"
PURPLE = "#c792ea"; ORANGE = "#ff9f43"; PINK = "#ff7eb6"; TEAL = "#5cd0b3"
GREY = "#888888"; GRAY = GREY; GREY_B = "#bbbbbb"; MAROON = "#c55f73"
_COLOR_NAMES = {name.lower(): value for name, value in list(globals().items())
                if name.isupper() and isinstance(value, str) and value.startswith("#")}

def _color(value):
    if value is None:
        return None
    if isinstance(value, str):
        return _COLOR_NAMES.get(value.lower(), value)
    raise UnsupportedError("color %r" % (value,), ["hex string like '#58c4dd'", "BLUE/GREEN/YELLOW/RED"])

class Vec(tuple):
    """Direction vector with manim arithmetic: RIGHT*2, LEFT+UP, -DOWN."""

    def __mul__(self, factor):
        return Vec(v * factor for v in self)
    __rmul__ = __mul__
    def __truediv__(self, factor):
        return Vec(v / factor for v in self)
    def __add__(self, other):
        return Vec(a + b for a, b in zip(self, other))
    def __sub__(self, other):
        return Vec(a - b for a, b in zip(self, other))
    def __neg__(self):
        return Vec(-v for v in self)

UP = Vec((0, 1, 0)); DOWN = Vec((0, -1, 0)); LEFT = Vec((-1, 0, 0)); RIGHT = Vec((1, 0, 0))
ORIGIN = Vec((0, 0, 0)); UL = Vec((-1, 1, 0)); UR = Vec((1, 1, 0))
DL = Vec((-1, -1, 0)); DR = Vec((1, -1, 0))
PI = _math.pi; TAU = _math.tau; DEGREES = _math.pi / 180.0
FRAME_HALF_WIDTH = 7.11; FRAME_HALF_HEIGHT = 4.0

_STATE = {"trackers": [], "mob_counter": 0}

def _reset_state():
    _STATE["trackers"] = []
    _STATE["mob_counter"] = 0

def _clamp(value, low, high):
    return low if value < low else high if value > high else value

def _slug(text, fallback):
    slug = _re.sub(r"[^A-Za-z0-9._-]+", "-", str(text)).strip("-._")
    return slug or fallback

def _fmt_num(value):
    rounded = round(float(value), 6)
    return str(int(rounded)) if rounded == int(rounded) else repr(rounded)

class Sym:
    """Symbolic numeric expression, traced into an IR plot expression."""

    def __init__(self, text, const=None):
        self.text = text
        self.const = const

    def _bin(self, other, op, flip=False):
        other = _as_sym(other)
        left, right = (other, self) if flip else (self, other)
        if left.const is not None and right.const is not None:
            value = _CONST_OPS[op](left.const, right.const)
            return Sym(_fmt_num(value), value)
        return Sym("(" + left.text + " " + op + " " + right.text + ")")

    def __add__(self, other): return self._bin(other, "+")
    def __radd__(self, other): return self._bin(other, "+", flip=True)
    def __sub__(self, other): return self._bin(other, "-")
    def __rsub__(self, other): return self._bin(other, "-", flip=True)
    def __mul__(self, other): return self._bin(other, "*")
    def __rmul__(self, other): return self._bin(other, "*", flip=True)
    def __truediv__(self, other): return self._bin(other, "/")
    def __rtruediv__(self, other): return self._bin(other, "/", flip=True)
    def __pow__(self, other): return self._bin(other, "**")
    def __rpow__(self, other): return self._bin(other, "**", flip=True)
    def __mod__(self, other): return self._bin(other, "%")
    def __neg__(self):
        return Sym(_fmt_num(-self.const), -self.const) if self.const is not None else Sym("(-" + self.text + ")")
    def __pos__(self): return self
    def __float__(self):
        if self.const is not None:
            return float(self.const)
        raise UnsupportedError("float()/math.* of a symbolic value",
                               ["shim sin/cos/exp/log/sqrt or np.sin inside axes.plot lambdas",
                                "Circle(radius=tracker) binds a slider"])

_CONST_OPS = {"+": lambda a, b: a + b, "-": lambda a, b: a - b, "*": lambda a, b: a * b,
              "/": lambda a, b: a / b, "**": lambda a, b: a ** b, "%": lambda a, b: a % b}

def _as_sym(value):
    if isinstance(value, Sym):
        return value
    if isinstance(value, (int, float)):
        return Sym(_fmt_num(value), float(value))
    raise TypeError("expected a number or symbolic value, got %r" % (value,))

def _sym_func(name):
    def apply(value):
        sym = _as_sym(value)
        if sym.const is not None:
            result = getattr(_math, name)(sym.const)
            return Sym(_fmt_num(result), result)
        return Sym(name + "(" + sym.text + ")")
    return apply

sin = _sym_func("sin"); cos = _sym_func("cos"); tan = _sym_func("tan")
asin = _sym_func("asin"); acos = _sym_func("acos"); atan = _sym_func("atan")
exp = _sym_func("exp"); log = _sym_func("log"); log10 = _sym_func("log10")
sqrt = _sym_func("sqrt"); floor = _sym_func("floor"); ceil = _sym_func("ceil")

def abs(value):  # noqa: A001 - mirrors the IR expression vocabulary
    sym = _as_sym(value)
    if sym.const is not None:
        return Sym(_fmt_num(_math.fabs(sym.const)), _math.fabs(sym.const))
    return Sym("abs(" + sym.text + ")")
`;
