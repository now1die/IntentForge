def ceildiv_int(a: int, b: int) -> int:
    """Ceiling of integer division using exact Python integer arithmetic."""
    return -(-int(a) // int(b))


def _chunk_sizes_from_shape(
    array_shape: tuple[int, ...], chunk_shape: tuple[int, ...]
) -> tuple[tuple[int, ...], ...]:
    """Compute dask-style chunk sizes from an array shape and uniform chunk shape."""
    result: list[tuple[int, ...]] = []
    for s, c in zip(array_shape, chunk_shape, strict=True):
        nchunks = ceildiv_int(s, c)
        sizes = (0,) if nchunks == 0 else tuple(min(c, s - i * c) for i in range(nchunks))
        result.append(sizes)
    return tuple(result)
