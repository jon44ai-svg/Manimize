/**
 * Shim chunk: Mobject positioning/style methods and IR node
 * conversion. Methods are attached to Mobject here so each chunk
 * stays small; they are plain functions taking self.
 */
export const SHIM_CHUNK_POSITION = String.raw`

def _mob_size(self):
    return (1.0, 1.0)


def _mob_get_center(self):
    return list(self._pos)


def _mob_shift(self, *vectors):
    delta = [0.0, 0.0, 0.0]
    for vector in vectors:
        point = _vec(vector, "shift vector")
        delta = [delta[i] + point[i] for i in range(3)]
    if self._children:
        for child in self._children:
            child.shift(delta)
        self._pos = [self._pos[i] + delta[i] for i in range(3)]
        return self
    old = list(self._pos)
    self._pos = [old[i] + delta[i] for i in range(3)]
    if self._mutated():
        offset = self._node_offset()
        for axis, name in enumerate("xyz"):
            if delta[axis] != 0:
                self._step_mutation("transform.position." + name,
                                    old[axis] + offset[axis], self._pos[axis] + offset[axis])
    return self


def _mob_move_to(self, point):
    target = _vec(point, "move_to point")
    return self.shift([target[i] - self._pos[i] for i in range(3)])


def _mob_next_to(self, other, direction=RIGHT, buff=0.25, **kwargs):
    center, size, own = other.get_center(), other._size(), self._size()
    target = list(center)
    for axis in (0, 1):
        if direction[axis] != 0:
            sign = 1.0 if direction[axis] > 0 else -1.0
            target[axis] = center[axis] + sign * (size[axis] / 2 + own[axis] / 2 + buff)
    return self.move_to(target)


def _mob_to_edge(self, direction=LEFT, buff=0.5):
    target = list(self._pos)
    width, height = self._size()
    if direction[0] != 0:
        target[0] = (1 if direction[0] > 0 else -1) * (FRAME_HALF_WIDTH - buff - width / 2)
    if direction[1] != 0:
        target[1] = (1 if direction[1] > 0 else -1) * (FRAME_HALF_HEIGHT - buff - height / 2)
    return self.move_to(target)


def _mob_to_corner(self, direction=UL, buff=0.5):
    return self.to_edge(direction, buff)


def _mob_scale(self, factor, **kwargs):
    factor = float(factor)
    if self._children:
        center = self.get_center()
        for child in self._children:
            child.move_to([center[i] + (child._pos[i] - center[i]) * factor for i in range(3)])
            child.scale(factor)
        return self
    old = list(self._scale)
    self._scale = [value * factor for value in old]
    if self._mutated():
        node_scale = self._transform()["scale"]
        for axis, name in enumerate("xyz"):
            self._step_mutation("transform.scale." + name,
                                node_scale[axis] / factor, node_scale[axis])
    return self


def _mob_rotate(self, angle, axis=(0.0, 0.0, 1.0), **kwargs):
    if tuple(axis) not in ((0.0, 0.0, 1.0), (0, 0, 1)):
        raise UnsupportedError("rotate about a non-z axis",
                               ["2D rotation: mob.rotate(angle) about z"])
    self._rotation[2] += float(angle)
    return self
`;
