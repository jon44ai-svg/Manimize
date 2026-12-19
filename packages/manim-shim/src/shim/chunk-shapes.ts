/** Shim chunk: shapes mapping to circle/line/vector IR nodes. */
export const SHIM_CHUNK_SHAPES = String.raw`

class Circle(Mobject):
    _kind = "circle"

    def __init__(self, radius=1.0, color=RED, **kwargs):
        super().__init__(color=color, **kwargs)
        self._radius = radius

    def _size(self):
        diameter = 2 * abs(float(_as_sym(self._radius).const or 1.0))
        return (diameter, diameter)

    def _fields(self):
        return {"center": [0.0, 0.0, 0.0], "radius": _num(self._radius, "Circle radius")}


class Dot(Circle):
    def __init__(self, point=ORIGIN, radius=0.08, color=WHITE, **kwargs):
        super().__init__(radius=radius, color=color, **kwargs)
        if self._fill is None:
            self._fill = _color(color)
        self._pos = _vec(point, "Dot point")


class Ellipse(Circle):
    """Partial: a circle under non-uniform scale (frame uses x-scale)."""

    def __init__(self, width=2.0, height=1.0, color=RED, **kwargs):
        super().__init__(radius=width / 2, color=color, **kwargs)
        self._scale = [1.0, height / width, 1.0]


class _Polyline(Mobject):
    _kind = "line"

    def __init__(self, points, color=WHITE, **kwargs):
        super().__init__(color=color, **kwargs)
        self._points = [_vec(point) for point in points]
        if len(self._points) < 2:
            raise ValueError("a line needs at least 2 points")

    def _size(self):
        xs = [p[0] for p in self._points]; ys = [p[1] for p in self._points]
        return (max(xs) - min(xs), max(ys) - min(ys))

    def get_center(self):
        xs = [p[0] for p in self._points]; ys = [p[1] for p in self._points]
        return [self._pos[0] + (min(xs) + max(xs)) / 2,
                self._pos[1] + (min(ys) + max(ys)) / 2, self._pos[2]]

    def _fields(self):
        return {"points": self._points}


class Line(_Polyline):
    def __init__(self, start=LEFT, end=RIGHT, buff=0.0, color=WHITE, **kwargs):
        start, end = _vec(start, "Line start"), _vec(end, "Line end")
        if buff:
            delta = [end[i] - start[i] for i in range(3)]
            length = _math.sqrt(sum(v * v for v in delta)) or 1.0
            unit = [v / length for v in delta]
            start = [start[i] + unit[i] * buff for i in range(3)]
            end = [end[i] - unit[i] * buff for i in range(3)]
        super().__init__([start, end], color=color, **kwargs)


class DashedLine(Line):
    """Partial: dashes are not in the IR; renders as a solid line."""


class Polygon(_Polyline):
    def __init__(self, *points, color=BLUE, **kwargs):
        pts = [_vec(point) for point in points]
        super().__init__(pts + [pts[0]], color=color, **kwargs)


class Rectangle(_Polyline):
    def __init__(self, width=4.0, height=2.0, color=WHITE, **kwargs):
        w, h = width / 2, height / 2
        super().__init__([[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0], [-w, -h, 0]],
                         color=color, **kwargs)


class Square(Rectangle):
    def __init__(self, side_length=2.0, color=WHITE, **kwargs):
        super().__init__(width=side_length, height=side_length, color=color, **kwargs)


class Triangle(Polygon):
    def __init__(self, color=WHITE, **kwargs):
        points = [[_math.cos(a), _math.sin(a), 0.0]
                  for a in (_math.pi / 2, _math.pi / 2 + 2.094, _math.pi / 2 + 4.189)]
        super().__init__(*points, color=color, **kwargs)


class RegularPolygon(Polygon):
    def __init__(self, n=6, radius=1.0, color=WHITE, **kwargs):
        points = [[radius * _math.cos(2 * _math.pi * i / n),
                   radius * _math.sin(2 * _math.pi * i / n), 0.0] for i in range(n)]
        super().__init__(*points, color=color, **kwargs)


class Arc(_Polyline):
    """Partial: sampled polyline (32 segments), not a true arc node."""

    def __init__(self, radius=1.0, start_angle=0.0, angle=PI / 2, color=WHITE, **kwargs):
        points = [[radius * _math.cos(start_angle + angle * i / 32),
                   radius * _math.sin(start_angle + angle * i / 32), 0.0] for i in range(33)]
        super().__init__(points, color=color, **kwargs)


class Arrow(Mobject):
    _kind = "vector"

    def __init__(self, start=LEFT, end=RIGHT, buff=0.25, color=YELLOW, label=None, **kwargs):
        super().__init__(color=color, **kwargs)
        line = Line(start, end, buff=buff)
        self._from, self._to = line._points
        self._label = label

    def _size(self):
        return (abs(self._to[0] - self._from[0]), abs(self._to[1] - self._from[1]))

    def get_center(self):
        return [self._pos[i] + (self._from[i] + self._to[i]) / 2 for i in range(3)]

    def _fields(self):
        fields = {"from": self._from, "to": self._to}
        if self._label is not None:
            fields["label"] = str(self._label)[:200]
        return fields


class Vector(Arrow):
    def __init__(self, direction=RIGHT, color=YELLOW, **kwargs):
        super().__init__(ORIGIN, direction, buff=0.0, color=color, **kwargs)


class ParametricFunction(_Polyline):
    """Partial: sampled numeric polyline; parameters do not bind."""

    def __init__(self, function, t_range=(0.0, 1.0), color=BLUE, **kwargs):
        start, end = float(t_range[0]), float(t_range[1])
        points = [_vec(function(start + (end - start) * i / 64)) for i in range(65)]
        super().__init__(points, color=color, **kwargs)
`;
