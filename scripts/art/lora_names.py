"""Rewrites a FLUX.2 klein LoRA from diffusers names to the names the runtime knows, which otherwise skips
more than half of it without failing:

    python3 -I scripts/art/lora_names.py <diffusers.safetensors> <out.safetensors>

Queries, keys and values are one fused weight in the runtime, so theirs are stacked. BF16 is moved as raw
16 bit words, whose zero is also zero.
"""

import json
import struct
import sys

import numpy as np

# The layers of a block: diffusers name, runtime name.
DOUBLE = {
    "attn.to_out.0": "img_attn.proj",
    "attn.to_add_out": "txt_attn.proj",
    "ff.linear_in": "img_mlp.0",
    "ff.linear_out": "img_mlp.2",
    "ff_context.linear_in": "txt_mlp.0",
    "ff_context.linear_out": "txt_mlp.2",
}
FUSED = {
    "img_attn.qkv": ("attn.to_q", "attn.to_k", "attn.to_v"),
    "txt_attn.qkv": ("attn.add_q_proj", "attn.add_k_proj", "attn.add_v_proj"),
}
SINGLE = {"attn.to_qkv_mlp_proj": "linear1", "attn.to_out": "linear2"}
DOUBLE_BLOCKS, SINGLE_BLOCKS = 5, 20


def read(path):
    with open(path, "rb") as file:
        length = struct.unpack("<Q", file.read(8))[0]
        header = json.loads(file.read(length))
        blob = file.read()

    header.pop("__metadata__", None)

    return {
        name: np.frombuffer(blob[start:end], np.uint16).reshape(entry["shape"])
        for name, entry in header.items()
        for start, end in [entry["data_offsets"]]
    }


def write(path, tensors):
    header, parts, at = {}, [], 0

    for name, value in tensors.items():
        data = value.tobytes()
        header[name] = {"dtype": "BF16", "shape": list(value.shape), "data_offsets": [at, at + len(data)]}
        at += len(data)
        parts.append(data)

    text = json.dumps(header).encode()
    text += b" " * (-len(text) % 8)

    with open(path, "wb") as file:
        file.write(struct.pack("<Q", len(text)) + text + b"".join(parts))


def renamed(tensors):
    out = {}

    def take(old, part):
        return tensors.pop(f"transformer.{old}.lora_{part}.weight")

    def put(new, part, value):
        out[f"diffusion_model.{new}.lora_{part}.weight"] = value

    for block in range(DOUBLE_BLOCKS):
        old, new = f"transformer_blocks.{block}", f"double_blocks.{block}"

        for theirs, ours in DOUBLE.items():
            for part in "AB":
                put(f"{new}.{ours}", part, take(f"{old}.{theirs}", part))

        for ours, three in FUSED.items():
            down = [take(f"{old}.{theirs}", "A") for theirs in three]
            up = [take(f"{old}.{theirs}", "B") for theirs in three]
            rows, rank = up[0].shape
            stacked = np.zeros((rows * 3, rank * 3), np.uint16)

            for index, one in enumerate(up):
                stacked[index * rows : (index + 1) * rows, index * rank : (index + 1) * rank] = one

            put(f"{new}.{ours}", "A", np.concatenate(down))
            put(f"{new}.{ours}", "B", stacked)

    for block in range(SINGLE_BLOCKS):
        for theirs, ours in SINGLE.items():
            for part in "AB":
                put(f"single_blocks.{block}.{ours}", part, take(f"single_transformer_blocks.{block}.{theirs}", part))

    if tensors:
        raise SystemExit(f"weights with no known place: {sorted(tensors)[:5]}")

    return out


if __name__ == "__main__":
    write(sys.argv[2], renamed(read(sys.argv[1])))
