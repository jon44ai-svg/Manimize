/**
 * Shim chunk: Text/MathTex label nodes, VGroup, Cross/Underline,
 * DecimalNumber, and structured stubs for unmappable Manim classes.
 */
export const SHIM_CHUNK_TEXT = String.raw`

class Text(Mobject):
    _kind = "text"

    def __init__(self, text, font_size=48, color=WHITE, **kwargs):
        super().__init__(color=color, **kwargs)
        if self._fill is None:
            self._fill = _color(color)
        self._content = str(text)
        self._font_size = font_size

    def _font_slot(self):
        if isinstance(self._font_size, ValueTracker):
            return _num(self._font_size, "font_size")
        return round(float(self._font_size) / 96.0, 6)

    def _size(self):
        size = float(self._font_size) / 96.0 if not isinstance(self._font_size, Sym) else 0.5
        return (max(0.5, len(self._content) * size * 0.55), size)

    def _fields(self):
        return {"content": self._content[:10000], "fontSize": self._font_slot()}


class MathTex(Mobject):
    _kind = "tex"

    def __init__(self, *parts, font_size=48, color=WHITE, **kwargs):
        super().__init__(color=color, **kwargs)
        if self._fill is None:
            self._fill = _color(color)
        latex = " ".join(str(part) for part in parts).strip()
        if latex.startswith("$") and latex.endswith("$") and len(latex) > 2:
            latex = latex[1:-1].strip()
        self._latex = latex
        self._font_size = font_size

    def _size(self):
        size = float(self._font_size) / 96.0 if not isinstance(self._font_size, Sym) else 0.5
        return (max(0.5, len(self._latex) * size * 0.4), size)

    def _fields(self):
        slot = _num(self._font_size, "font_size") if isinstance(self._font_size, ValueTracker) \
            else round(float(self._font_size) / 96.0, 6)
        return {"latex": self._latex[:10000], "fontSize": slot}


Tex = MathTex


class Title(Text):
    def __init__(self, text, **kwargs):
        super().__init__(text, **kwargs)
        self._pos = [0.0, FRAME_HALF_HEIGHT - 0.5, 0.0]


class DecimalNumber(Text):
    """Partial: static text of the initial value; does not live-update."""

    def __init__(self, value=0.0, num_decimal_places=2, **kwargs):
        number = value._value if isinstance(value, ValueTracker) else float(value)
        super().__init__("%.*f" % (num_decimal_places, number), **kwargs)


Integer = DecimalNumber


class VGroup(Mobject):
    _kind = "group"

    def __init__(self, *mobjects, **kwargs):
        super().__init__(**kwargs)
        self._children = list(mobjects)
        if self._children:
            centers = [child.get_center() for child in self._children]
            self._pos = [sum(c[i] for c in centers) / len(centers) for i in range(3)]

    def add(self, *mobjects):
        self._children.extend(mobjects)
        return self

    def __iter__(self):
        return iter(self._children)

    def __len__(self):
        return len(self._children)

    def __getitem__(self, index):
        return self._children[index]

    def _size(self):
        if not self._children:
            return (0.0, 0.0)
        widths = [abs(c.get_center()[0] - self._pos[0]) + c._size()[0] / 2 for c in self._children]
        heights = [abs(c.get_center()[1] - self._pos[1]) + c._size()[1] / 2 for c in self._children]
        return (2 * max(widths), 2 * max(heights))

    def _fields(self):
        return {"childIds": [child._id for child in self._children]}


Group = VGroup


def Cross(mob, color=RED):
    center, (width, height) = mob.get_center(), mob._size()
    x, y = center[0], center[1]
    return VGroup(Line([x - width / 2, y - height / 2, 0], [x + width / 2, y + height / 2, 0], color=color),
                  Line([x - width / 2, y + height / 2, 0], [x + width / 2, y - height / 2, 0], color=color))


def Underline(mob, color=YELLOW, buff=0.1):
    center, (width, height) = mob.get_center(), mob._size()
    y = center[1] - height / 2 - buff
    return Line([center[0] - width / 2, y, 0], [center[0] + width / 2, y, 0], color=color)


def _stub(name, *alternatives):
    class Stub(Mobject):
        def __init__(self, *args, **kwargs):
            raise UnsupportedError(name, alternatives)
    Stub.__name__ = name
    return Stub


Surface = _stub("Surface", "Axes + axes.plot for 2D function graphs")
ThreeDAxes = _stub("ThreeDAxes", "Axes (2D)")
Sphere = _stub("Sphere", "Circle")
Cube = _stub("Cube", "Square")
ImageMobject = _stub("ImageMobject", "Text/MathTex labels; images are not in the IR")
SVGMobject = _stub("SVGMobject", "Polygon/Line/Circle built from points")
Table = _stub("Table", "VGroup of Text rows")
Matrix = _stub("Matrix", "MathTex with a bmatrix environment")
Brace = _stub("Brace", "Line + Text label")
Annulus = _stub("Annulus", "Circle with stroke_width")
Sector = _stub("Sector", "Arc + two Lines")
NumberLine = _stub("NumberLine", "Axes with a flat y_range")
Code = _stub("Code", "Text with the code as content")
Paragraph = _stub("Paragraph", "Text with newline characters")
MarkupText = _stub("MarkupText", "Text (plain) or MathTex")
Variable = _stub("Variable", "ValueTracker + DecimalNumber(tracker)")
BarChart = _stub("BarChart", "VGroup of Rectangles")
ImplicitFunction = _stub("ImplicitFunction", "axes.plot(lambda x: ...) for y = f(x)")
`;
