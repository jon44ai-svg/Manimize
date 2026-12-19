/**
 * Shim chunk: style setters, node conversion, Mobject method table.
 */
export const SHIM_CHUNK_NODE = String.raw`

def _mob_set_color(self, color):
    self._stroke = _color(color)
    if self._fill is not None:
        self._fill = _color(color)
    for child in self._children:
        child.set_color(color)
    return self


def _mob_set_fill(self, color=None, opacity=None):
    if color is not None:
        self._fill = _color(color)
    if opacity is not None:
        self.set_opacity(opacity)
    return self


def _mob_set_stroke(self, color=None, width=None, opacity=None):
    if color is not None:
        self._stroke = _color(color)
    if width is not None:
        self._line_width = float(width)
    if opacity is not None:
        self.set_opacity(opacity)
    return self


def _mob_set_opacity(self, opacity):
    old, self._opacity = self._opacity, float(opacity)
    if self._children:
        for child in self._children:
            child.set_opacity(opacity)
    elif self._mutated():
        self._step_mutation("opacity", old, self._opacity)
    return self


def _mob_transform(self):
    base_pos, base_scale, _ = self._base
    return {"position": [round(v, 6) for v in base_pos],
            "rotation": [round(v, 6) for v in self._rotation],
            "scale": [round(v, 6) for v in base_scale]}


def _mob_fields(self):
    return {}


def _mob_node(self):
    _, _, base_opacity = self._base
    style = {"opacity": round(base_opacity, 6)}
    if self._stroke is not None:
        style["stroke"] = self._stroke
    if self._fill is not None:
        style["fill"] = self._fill
    if self._line_width is not None:
        style["lineWidth"] = round(self._line_width, 6)
    node = {"id": self._id, "kind": self._kind, "transform": self._transform(), "style": style}
    if self.name:
        node["name"] = str(self.name)[:200]
    node.update(self._fields())
    return node


Mobject._size = _mob_size
Mobject.get_center = _mob_get_center
Mobject.get_x = lambda self: self._pos[0]
Mobject.get_y = lambda self: self._pos[1]
Mobject.shift = _mob_shift
Mobject.move_to = _mob_move_to
Mobject.next_to = _mob_next_to
Mobject.to_edge = _mob_to_edge
Mobject.to_corner = _mob_to_corner
Mobject.scale = _mob_scale
Mobject.rotate = _mob_rotate
Mobject.set_color = _mob_set_color
Mobject.set_fill = _mob_set_fill
Mobject.set_stroke = _mob_set_stroke
Mobject.set_opacity = _mob_set_opacity
def _mob_node_offset(self):
    # Node position minus mobject position (nonzero for Axes/plot mapping).
    node_pos = self._transform()["position"]
    return [node_pos[i] - self._base[0][i] for i in range(3)]


Mobject._node_offset = _mob_node_offset
Mobject._transform = _mob_transform
Mobject._fields = _mob_fields
Mobject._node = _mob_node
Mobject.animate = property(lambda self: _AnimateBuilder(self))
Mobject.width = property(lambda self: self._size()[0])
Mobject.height = property(lambda self: self._size()[1])
`;
