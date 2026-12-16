from __future__ import annotations

import math


def bounded_size(self, provided_size):
    def preserve_aspect_ratio() -> tuple[int, int] | None:
        def round_aspect(number: float, key: Callable[[int], float]) -> int:
            return min(math.floor(number), math.ceil(number), key=key)

        x, y = provided_size
        if x >= self.width and y >= self.height:
            return None
        if self.height == 0:
            return x, self.height
        if y == 0:
            return x, 0

        aspect = self.width / self.height
        if x / y >= aspect:
            x = round_aspect(y * aspect, key=lambda n: abs(aspect - n / y))
        else:
            y = round_aspect(
                x / aspect, key=lambda n: 0 if n == 0 else abs(aspect - x / n)
            )
        return x, y

    return preserve_aspect_ratio()
