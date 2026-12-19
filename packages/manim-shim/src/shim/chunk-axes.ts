/**
 * Shim chunk: Axes/NumberPlane and plot nodes. A plot lambda is
 * traced symbolically (Sym) into an IR expression; the axes data->world
 * affine map rides on the node transform, so no IR axes link is needed.
 */
export const SHIM_CHUNK_AXES = String.raw`

def _trace_expression(function):
    if isinstance(function, str):
        return function
    try:
        result = function(Sym("x"))
    except UnsupportedError:
        raise
    except Exception as error:
        raise UnsupportedError(
            "plot function (%s: %s)" % (type(error).__name__, error),
            ["use shim functions: sin/cos/exp/log/sqrt or np.sin(...)",
             "math.* cannot trace; pass an expression string: axes.plot('sin(x)')"])
    if isinstance(result, Sym):
        return result.text
    if isinstance(result, (int, float)):
        return _fmt_num(result)
    raise UnsupportedError("plot function returning %r" % (result,),
                           ["return a number or symbolic expression in x"])


class _Plot(Mobject):
    _kind = "plot"

    def __init__(self, expression, domain, color=BLUE, samples=256, mapping=None, **kwargs):
        super().__init__(color=color, **kwargs)
        if self._stroke is None:
            self._stroke = _color(color)
        self._expression = expression
        self._domain = [float(domain[0]), float(domain[1])]
        self._samples = int(samples)
        self._mapping = mapping  # (center, mid_x, mid_y, scale_x, scale_y) or None

    def _size(self):
        return (self._domain[1] - self._domain[0], 2.0)

    def _transform(self):
        if self._mapping is None:
            return _mob_transform(self)
        center, mid_x, mid_y, scale_x, scale_y = self._mapping
        base_pos, base_scale, _ = self._base
        offset = [base_pos[i] - center[i] for i in range(3)]
        return {"position": [round(center[0] + offset[0] - mid_x * scale_x, 6),
                             round(center[1] + offset[1] - mid_y * scale_y, 6), 0.0],
                "rotation": [0.0, 0.0, 0.0],
                "scale": [round(scale_x * base_scale[0], 6), round(scale_y * base_scale[1], 6), 1.0]}

    def _fields(self):
        return {"expression": self._expression[:2000], "domain": self._domain,
                "samples": max(2, min(4096, self._samples))}


class FunctionGraph(_Plot):
    """y = f(x) in world coordinates (no axes mapping)."""

    def __init__(self, function, x_range=(-5.0, 5.0), color=BLUE, **kwargs):
        super().__init__(_trace_expression(function), x_range, color=color, **kwargs)


class Axes(Mobject):
    _kind = "axes"

    def __init__(self, x_range=(-5.0, 5.0, 1.0), y_range=(-3.0, 3.0, 1.0),
                 x_length=10.0, y_length=6.0, x_label=None, y_label=None,
                 axis_config=None, tips=None, color=GREY, **kwargs):
        super().__init__(color=color, **kwargs)
        self._x_range = [float(x_range[0]), float(x_range[1])]
        self._y_range = [float(y_range[0]), float(y_range[1])]
        self._x_length, self._y_length = float(x_length), float(y_length)
        self._x_label, self._y_label = x_label, y_label

    def _scales(self):
        return (self._x_length / (self._x_range[1] - self._x_range[0]),
                self._y_length / (self._y_range[1] - self._y_range[0]))

    def _size(self):
        return (self._x_length, self._y_length)

    def _transform(self):
        scale_x, scale_y = self._scales()
        base_pos, base_scale, _ = self._base
        mid_x = (self._x_range[0] + self._x_range[1]) / 2
        mid_y = (self._y_range[0] + self._y_range[1]) / 2
        return {"position": [round(base_pos[0] - mid_x * scale_x, 6),
                             round(base_pos[1] - mid_y * scale_y, 6), 0.0],
                "rotation": [0.0, 0.0, 0.0],
                "scale": [round(scale_x * base_scale[0], 6), round(scale_y * base_scale[1], 6), 1.0]}

    def _fields(self):
        fields = {"xRange": self._x_range, "yRange": self._y_range}
        if self._x_label is not None:
            fields["xLabel"] = str(self._x_label)[:200]
        if self._y_label is not None:
            fields["yLabel"] = str(self._y_label)[:200]
        return fields

    def coords_to_point(self, x, y, z=0.0):
        scale_x, scale_y = self._scales()
        mid_x = (self._x_range[0] + self._x_range[1]) / 2
        mid_y = (self._y_range[0] + self._y_range[1]) / 2
        return [self._pos[0] + (_as_sym(x) - mid_x) * scale_x,
                self._pos[1] + (_as_sym(y) - mid_y) * scale_y, z]

    c2p = coords_to_point

    def plot(self, function, x_range=None, color=BLUE, samples=256, **kwargs):
        domain = x_range if x_range is not None else self._x_range
        scale_x, scale_y = self._scales()
        mapping = (list(self._pos),
                   (self._x_range[0] + self._x_range[1]) / 2,
                   (self._y_range[0] + self._y_range[1]) / 2,
                   scale_x, scale_y)
        return _Plot(_trace_expression(function), domain, color=color,
                     samples=samples, mapping=mapping, **kwargs)

    get_graph = plot

    def get_axis_labels(self, x_label="x", y_label="y"):
        self._x_label, self._y_label = x_label, y_label
        return VGroup()

    def get_x_axis_label(self, label, **kwargs):
        self._x_label = label
        return VGroup()

    def get_y_axis_label(self, label, **kwargs):
        self._y_label = label
        return VGroup()


class NumberPlane(Axes):
    """Partial: axes node only; IR has no background grid node."""

    def __init__(self, x_range=(-7.0, 7.0, 1.0), y_range=(-4.0, 4.0, 1.0),
                 x_length=14.0, y_length=8.0, **kwargs):
        super().__init__(x_range=x_range, y_range=y_range,
                         x_length=x_length, y_length=y_length, **kwargs)
`;
