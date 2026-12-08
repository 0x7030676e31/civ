"""Asks a local image model to redraw the painted old places in the style of a reference picture.

The model, its runtime and everything it makes live outside the repository, in the folder named by
CIV_ARTGEN: runtime/ (stable-diffusion.cpp), models/ and work/ (with reference.png and sketches/).

To set that folder up again (about 16 GB):
    runtime/  the Vulkan build from github.com/leejet/stable-diffusion.cpp/releases
    models/   flux-2-klein-4b-Q8_0.gguf              huggingface.co/leejet/FLUX.2-klein-4B-GGUF
              Qwen3-4B-Q4_K_M.gguf                   huggingface.co/unsloth/Qwen3-4B-GGUF
              full_encoder_small_decoder.safetensors huggingface.co/black-forest-labs/FLUX.2-small-decoder
              flux3-image-klein-Q8_0.gguf            huggingface.co/leejet/flux-3-image-klein-GGUF
              Qwen3VL-4B-Instruct-Q4_K_M.gguf and mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf
                                                     huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF
              lora/xpixel-bfl.safetensors            flux2_pixel_lora_v8_5_1.safetensors from
                                                     huggingface.co/rhinoc/xpixel-flux2, through lora_names.py
              FLUX.3 is under the FLUX Kommunity License, which has to be accepted on its page at
              huggingface.co/black-forest-labs/flux-3-image-klein. The add-on is CC BY-SA 4.0, the rest
              Apache 2.0 or MIT.
    work/     reference.png, the style to follow, and sketches/ from sketches.ts

The order of work: sketches.ts, generate.py, choose, build.py --install, looks.ts. The same seeds give
the same pictures with the same runtime, so the choices can be made again.

    CIV_ARTGEN=<folder> python3 -I scripts/art/generate.py [--seeds 1,2,3] [kind ...]
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

ART = Path(os.environ["CIV_ARTGEN"])

SUBJECTS = {
    "ruin": "broken stone columns with capitals, and fallen blocks at their feet",
    "barrow": "a long grassy burial mound with a stone doorway, dark inside",
    "camp": "a long abandoned camp: a torn, weathered hide tent, a wooden crate, leaning poles and a burnt out fire pit holding only grey ash and black charred sticks",
    "stones": "a ring of tall grey standing stones with faint pale blue runes",
    "grove": "an overgrown garden: wild leafy plant beds with fruit and flowers behind a low broken wooden fence",
    "city": "the ruined stone towers and wall of a buried city, with a dark arched gate",
    "vault": "a sealed door of dark metal, two leaves with glowing pink slits and a pink crystal above",
}

STYLE = (
    "Soft hand shaded pixel art game sprite: warm sandy beige-taupe stone with rounded volume and chipped "
    "edges, rounded dark olive green bushes, underneath it a soft flat patch of muted sage green moss with "
    "small scattered flecks (no sand, no dirt), thin dark outline, muted natural colours, large clear shapes "
    "that stay readable when shrunk very small."
)

# How a chosen picture is changed to suit other country.
COUNTRIES = {
    "arid": "dry desert country: pale muted sandstone, dry olive-brown scrub instead of green bushes, and a patch of pale sand with pebbles instead of moss",
    "cold": "deep winter: thick white snow lying on every top surface, cool grey stone, bushes buried under snow, and a patch of white snow instead of moss",
    "wet": "humid jungle: clearly lit medium grey stone with green moss, a few thin green vines, broad leaved ferns and small red flowers instead of bushes, and a patch of green moss. Clear still air",
}

# Where a country changes too much about a place, what has to be said to hold it.
KEEP = {
    "camp-wet": " The tent stays tan hide cloth and the crate brown wood, with vines over them.",
    "barrow-arid": " The large rounded mound stays, now of packed sand and dry earth with tufts of dry grass.",
    "barrow-wet": " The large rounded mound stays, covered in jungle moss and leaves, with the stone doorway in it.",
    "grove-arid": " The wild plants stay as separate dry shrubs and cactus with small red fruit behind the fence.",
    "grove-wet": " The leafy plants with red fruit stay bright and separate behind the fence.",
}


# The model files and how many steps each wants. FLUX.3 designs far better from words, and copies whatever
# picture it is given. FLUX.2 klein is the one that can turn a building about, and takes the pixel add-on.
MODELS = {
    "klein": ("flux-2-klein-4b-Q8_0.gguf", "Qwen3-4B-Q4_K_M.gguf", None, 4),
    "flux3": ("flux3-image-klein-Q8_0.gguf", "Qwen3VL-4B-Instruct-Q4_K_M.gguf", "mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf", 16),
}
# Loading a model once ran the machine out of memory and took the editor down with it.
# What must be free before starting. klein is the smaller model.
LIMIT, NEEDED_GIB = "11G", {"klein": 4, "flux3": 5}


def guarded(command, needed):
    """The command boxed in: refused when memory is short, held to a limit of its own, first to be killed."""
    meminfo = Path("/proc/meminfo")

    if meminfo.exists():
        available = next(int(line.split()[1]) for line in meminfo.read_text().splitlines() if line.startswith("MemAvailable"))

        if available < needed * 1024 * 1024:
            raise SystemExit(f"only {available / 1024 / 1024:.1f} GiB of memory free, {needed} needed: close something first")

    prefix = []

    if shutil.which("systemd-run"):
        prefix += ["systemd-run", "--user", "--scope", "--quiet", "-p", f"MemoryMax={LIMIT}", "--"]

    if shutil.which("choom"):
        prefix += ["choom", "-n", "1000", "--"]

    return prefix + command


def run(references, prompt, seed, out, size=(768, 768), model="klein", lora=None):
    weights, reader, eyes, steps = MODELS[model]
    models = ART / "models"
    command = [
        str(ART / "runtime/sd-cli"),
        "--diffusion-model", str(models / weights),
        "--llm", str(models / reader),
        "--vae", str(models / "full_encoder_small_decoder.safetensors"),
        "--offload-to-cpu",
        "--mmap",
        "--cfg-scale", "1.0",
        "--steps", str(steps),
        "-W", str(size[0]),
        "-H", str(size[1]),
        "-s", str(seed),
        "-p", f"{prompt}<lora:{lora}:1.15>" if lora else prompt,
        "-o", str(out),
    ]

    if eyes:
        command += ["--llm_vision", str(models / eyes), "--sampling-method", "euler"]

    if lora:
        command += ["--lora-model-dir", str(models / "lora")]

    for reference in references:
        command += ["-r", str(reference)]

    began = time.time()
    done = subprocess.run(guarded(command, NEEDED_GIB[model]), capture_output=True, text=True)

    if done.returncode or not out.exists():
        print(done.stdout[-3000:], done.stderr[-3000:], sep="\n", file=sys.stderr)
        raise SystemExit(f"generation failed for {out.name}")

    print(f"{out.name}: {time.time() - began:.0f} s", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("kinds", nargs="*", help="kinds to draw, or with --looks, kind-look pairs to redo")
    parser.add_argument("--seeds", default="1")
    parser.add_argument("--out", default="raw")
    parser.add_argument("--looks", help="a JSON file of chosen temperate pictures, to be redone for other country")
    parser.add_argument("--key", help="a folder of pictures, to have their background made magenta for cutting out")
    parser.add_argument("--bare", help="a JSON file of chosen pictures, to have the ground under them taken away")
    options = parser.parse_args()
    folder = ART / "work" / options.out

    folder.mkdir(parents=True, exist_ok=True)

    if options.key:
        for picture in sorted((ART / options.key).glob("*.png")):
            if not options.kinds or picture.stem in options.kinds:
                prompt = (
                    "Change only the background of image 1 to a solid, perfectly flat, pure magenta colour, "
                    "with no shadow, glow or halo on it. Change nothing about the object."
                )

                run([picture], prompt, int(options.seeds.split(",")[0]), folder / picture.name)

        return

    if options.bare:
        for name, picture in json.loads(Path(options.bare).read_text()).items():
            out = folder / f"{name.replace(':', '-')}.png"

            if not options.kinds or out.stem in options.kinds:
                prompt = (
                    "Remove the ground patch, the loose pebbles, flecks and any shadow under the object in image 1, "
                    "so that only the object and the bushes against it remain on the plain flat light grey "
                    "background. Change nothing else."
                )

                run([ART / picture], prompt, int(options.seeds.split(",")[0]), out)

        return

    if options.looks:
        chosen = json.loads(Path(options.looks).read_text())

        for name, picture in chosen.items():
            kind = name.split(":")[0]

            for look, country in COUNTRIES.items():
                if options.kinds and f"{kind}-{look}" not in options.kinds:
                    continue

                prompt = (
                    f"Change image 1 to {country}. Keep exactly the same structure, layout, size, outline and "
                    "pixel art style, and any runes, crystals and glowing marks. Keep the plain flat light grey "
                    f"background.{KEEP.get(f'{kind}-{look}', '')}"
                )

                run([ART / picture], prompt, int(options.seeds.split(",")[0]), folder / f"{kind}-{look}.png")

        return

    for kind in options.kinds or list(SUBJECTS):
        prompt = (
            f"Redraw the thing in image 1, {SUBJECTS[kind]}, in the art style of image 2. "
            "Keep the layout, proportions, size and straight front view of image 1. "
            f"{STYLE} One object, centred, on a plain flat light grey background. No text."
        )

        for seed in options.seeds.split(","):
            run([ART / "work/sketches" / f"{kind}.png", ART / "work/reference.png"], prompt, int(seed), folder / f"{kind}-{seed}.png")


if __name__ == "__main__":
    main()
