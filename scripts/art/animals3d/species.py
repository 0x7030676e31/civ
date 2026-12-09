"""The measurements and colours of each animal painted in the round. Pixels: x forward, y down."""

DUTY = 0.64
WALK = 24
GRAZE = 16
SLEEP = 12
# A lateral sequence walk: near hind, near fore, far hind, far fore, a quarter apart.
OFFSET = {"nh": 0.0, "nf": 0.25, "fh": 0.5, "ff": 0.75}

CREAM = ("a8866c", "cda982", "eed5aa", "f8e8c6")

# size: the picture. ground: the row hooves stand on. hind, fore: the two bones of a leg. stride: ground covered by one
# cycle. legs: thickness at thigh, shoulder, shin, hoof. body: balls of x, y, half length, half height, half width.
SPECIES = {
    "deer": dict(
        size=(60, 56), ground=51, hip=(21, 37), shoulder=(36, 37), hind=(7.6, 8.4), fore=(7.0, 7.7), stride=18, lift=3.4,
        legs=(3.2, 2.4, 1.2, 0.95),
        body=[(28, 36, 11.2, 6.2, 5.2), (21, 35.5, 6.0, 6.2, 5.6), (35.5, 36.5, 5.6, 6.6, 5.4)],
        belly=(28.5, 40.0, 7.5, 2.6, 4.4), rump=(16.6, 35, 2.6, 3.8, 4.2), neck=(4.2, 2.4), head=(46, 25, 3.8, 3.4),
        muzzle=(6.2, 2.8, 2.3, 1.4), chin=CREAM, ear=(-4.6, -3.4, 1.4), tail=(3.4, -1.0, 1.8, True), antlers=1.0, bib=True,
        coat=("6e3f38", "9d6044", "bd7d52", "d69966"),
        spots=[(-7.5, -3.2), (-4.0, -4.2), (0.5, -3.4), (-9.5, -0.6), (-1.5, -1.4)],
    ),
    "reindeer": dict(
        size=(62, 58), ground=53, hip=(21, 39), shoulder=(36, 39), hind=(7.4, 8.2), fore=(6.8, 7.6), stride=17, lift=3.2,
        legs=(3.4, 2.8, 1.4, 1.25),
        body=[(28, 37.5, 11.4, 6.8, 5.8), (21, 37, 6.2, 6.6, 6.0), (35.5, 37.5, 6.2, 7.4, 6.0)],
        belly=(28.5, 42.0, 7.5, 2.4, 4.8), rump=(16.4, 36.5, 2.8, 4.0, 4.6), neck=(4.8, 3.2), head=(46, 29, 4.0, 3.6),
        muzzle=(6.4, 3.0, 2.6, 2.0), chin=CREAM, ear=(-4.6, -3.0, 1.4), tail=(3.0, -0.6, 1.8, True), antlers=1.35, bib=True,
        coat=("4e3a3a", "75594e", "957466", "ad8c7a"), pale=("b0a094", "d6c8b8", "f0e6d6", "fbf4e8"),
        shank=("33262c", "4a363a", "604848", "604848"), spots=[],
    ),
    "wolf": dict(
        size=(56, 42), ground=37, hip=(19, 25), shoulder=(34, 25), hind=(6.2, 7.2), fore=(5.8, 6.6), stride=17, lift=2.8,
        legs=(3.0, 2.4, 1.4, 1.2),
        body=[(26, 25, 10.4, 4.8, 4.2), (19.5, 25, 5.0, 5.0, 4.4), (33, 24.5, 6.2, 6.2, 5.0)],
        belly=(27, 28, 7.5, 2.0, 3.4), neck=(4.6, 3.2), head=(43, 20, 4.2, 3.8), muzzle=(7.0, 2.4, 2.4, 1.2),
        chin=("8f8d98", "b4b1b6", "d6d2d0", "e8e4de"), ear=(-1.6, -6.0, 1.7), tail=(10.0, 3.4, 2.8, False), bib=True,
        coat=("45424f", "6b6877", "8f8d98", "b4b1b6"), pale=("8f8d98", "b4b1b6", "d6d2d0", "e8e4de"),
        saddle=("403d4a", "5e5b6a", "7c7a87", "98959f"), spots=[],
    ),
    "boar": dict(
        size=(52, 36), ground=31, hip=(17, 22), shoulder=(31, 21), hind=(4.4, 4.6), fore=(4.4, 4.4), stride=11, lift=2.2,
        legs=(3.0, 2.8, 1.5, 1.3),
        body=[(24, 20, 10.5, 7.0, 6.4), (17.5, 21, 5.2, 5.6, 5.4), (30, 19, 7.0, 8.0, 6.6)],
        neck=(5.8, 4.6), head=(38, 21.5, 5.2, 4.8), muzzle=(7.6, 2.8, 3.4, 2.4), chin=("63443a", "855d48", "a67a5c", "b98c6c"),
        ear=(-2.6, -5.8, 1.8), tail=(4.0, 4.0, 1.0, False), tusks=1.0, mane=True,
        coat=("3f2b2c", "63443a", "855d48", "a67a5c"), spots=[],
    ),
    "sheep": dict(
        size=(48, 38), ground=33, hip=(16, 26), shoulder=(28, 26), hind=(3.8, 4.0), fore=(3.8, 3.8), stride=9, lift=1.8,
        legs=(1.8, 1.6, 1.1, 1.0),
        body=[(22, 22, 10.0, 7.6, 7.0)], neck=(3.8, 3.2), head=(34.5, 19, 3.8, 3.8), muzzle=(5.2, 3.0, 2.4, 1.7),
        ear=(-5.4, 0.6, 1.5), tail=(2.0, 0.5, 2.2, False), wool=True,
        coat=("a89a9c", "cfc2ba", "ece3d4", "fbf6ea"), face=("2c1b24", "493540", "6a525a", "7e6468"),
        shank=("2c1b24", "493540", "6a525a", "7e6468"), spots=[],
    ),
}

SPECIES.update(
    {
        "hare": dict(
            size=(40, 34), ground=29, hip=(14, 23), shoulder=(25, 24), hind=(4.4, 5.2), fore=(2.8, 3.2), stride=14, lift=2.2,
            # A bound: the hind pair together, then the fore pair, with the body in the air between.
            offsets={"nh": 0.0, "fh": 0.05, "nf": 0.5, "ff": 0.55}, duty=0.3, hop=5.0,
            legs=(2.8, 1.5, 0.9, 0.8), body=[(18, 22, 5.6, 5.0, 4.2), (23, 22.5, 5.0, 3.8, 3.4)], belly=(20.5, 25, 4.0, 1.8, 3.0),
            neck=(2.6, 2.0), head=(28, 18, 3.0, 2.9), muzzle=(3.2, 1.4, 1.8, 1.1), chin=CREAM, ear=(-3.6, -8.4, 1.3),
            tail=(1.6, -1.0, 1.9, True), coat=("6f5348", "9c7a66", "bd9c80", "d6b896"), spots=[],
        ),
        "snowfox": dict(
            size=(48, 34), ground=29, hip=(17, 21), shoulder=(28, 21), hind=(4.2, 4.8), fore=(4.0, 4.6), stride=12, lift=2.4,
            legs=(2.4, 1.8, 1.0, 0.95), body=[(22, 20.5, 7.4, 3.8, 3.4), (17.5, 20.5, 3.8, 4.0, 3.6), (27.5, 20, 4.4, 4.4, 3.8)],
            neck=(3.0, 2.2), head=(35, 17, 3.4, 3.0), muzzle=(4.8, 2.0, 1.8, 0.9), chin=("c4c4d0", "e0e0e8", "f6f6fa", "ffffff"),
            ear=(-0.8, -5.2, 1.5), tail=(10.0, 1.0, 3.2, False), bib=True,
            coat=("a4a6ba", "c9cbd9", "e6e7ef", "fafaff"), pale=("c4c4d0", "e0e0e8", "f6f6fa", "ffffff"), spots=[],
        ),
        "polarbear": dict(
            size=(66, 48), ground=43, hip=(21, 31), shoulder=(39, 31), hind=(5.8, 6.4), fore=(5.8, 6.6), stride=15, lift=2.6,
            legs=(5.0, 4.4, 2.8, 2.7), body=[(29, 27, 13.0, 8.6, 7.6), (21, 29, 7.8, 8.4, 7.6), (38, 28, 8.0, 8.2, 7.2)],
            neck=(5.6, 3.6), head=(51, 27, 4.8, 4.4), muzzle=(6.8, 2.2, 2.8, 1.8), chin=("b8b0a8", "d8d0c4", "efe8da", "fdf8ec"),
            ear=(-2.4, -5.2, 1.7), tail=(2.0, 1.0, 1.8, False),
            coat=("a89c98", "d0c6ba", "ece4d4", "fcf6e8"), spots=[],
        ),
        "mammoth": dict(
            size=(92, 66), ground=61, hip=(26, 45), shoulder=(48, 43), hind=(7.4, 8.2), fore=(8.4, 8.8), stride=16, lift=2.6,
            legs=(5.0, 4.8, 3.0, 3.0), body=[(35, 38, 15.0, 11.0, 10.0), (26.5, 41, 9.0, 9.5, 9.0), (46, 34, 11.0, 13.0, 10.0)],
            neck=(9.0, 8.0), head=(58, 31, 8.0, 9.0), muzzle=None, ear=(-6.0, 0.0, 3.4), tail=(4.0, 8.0, 1.4, False),
            tusks=2.4, trunk=True, shaggy=True, coat=("45282a", "6e4236", "8f5a43", "ad7453"), spots=[],
        ),
        "chicken": dict(
            size=(26, 24), ground=20, fowl=True, stride=6, hip=(12, 15), shoulder=(14, 15), body=[(12, 13, 5.0, 4.0, 3.8)],
            coat=("b8a8a4", "dcd0c8", "f4ede2", "fffaf0"), spots=[],
        ),
    }
)

# The great beasts: a mammoth or a deer, with what chaos has grown on it.
for name, base, growth, size, extra in (
    ("mossback", "mammoth", "moss", (92, 76), {}),
    ("pineridge", "mammoth", "pines", (92, 84), {}),
    ("oldoak", "mammoth", "oak", (92, 92), {"coat": ("3c2a2c", "5e4238", "7a5844", "947056")}),
    ("burntip", "deer", "flames", (68, 70), {"coat": ("4a2a30", "6e3c38", "8c5042", "a6664e"), "antlers": 1.45}),
    ("wisp", "deer", "wisps", (68, 70), {"coat": ("4a4656", "6e6a7c", "9490a0", "b8b4c0"), "antlers": 1.45, "spots": []}),
    ("lanternfruit", "deer", "pods", (68, 70), {"antlers": 1.45}),
):
    made = dict(SPECIES[base])
    lower = size[1] - SPECIES[base]["size"][1]
    across = (size[0] - SPECIES[base]["size"][0]) // 2
    made.update(extra)
    made.update(size=size, ground=made["ground"] + lower, growth=growth, great=True)

    # Everything moves down and in with the ground of the larger picture.
    for key in ("hip", "shoulder"):
        made[key] = (made[key][0] + across, made[key][1] + lower)

    made["body"] = [(x + across, y + lower, rx, rz, ry) for x, y, rx, rz, ry in made["body"]]

    for key in ("belly", "rump"):
        if made.get(key):
            x, y, rx, rz, ry = made[key]
            made[key] = (x + across, y + lower, rx, rz, ry)

    x, y, rx, rz = made["head"]
    made["head"] = (x + across, y + lower, rx, rz)
    SPECIES[name] = made

# What swims and flies. `poses` lists the sheet: each kind of frame and how many. `ground` is the row the middle of the
# creature is anchored on: the waterline, or for a bird its body.
SPECIES.update(
    {
        "fish": dict(size=(20, 18), ground=10, water=True, poses=[("leap", 12)], coat=("2f5470", "4f7e9c", "7cb0c4", "c4e8ee")),
        # Seen from above as they swim: twelve beats of the tail for each of eight headings.
        "swim_fish": dict(size=(22, 22), ground=11, water=True, above=1.0, coat=("2f5470", "4f7e9c", "7cb0c4", "c4e8ee")),
        "swim_shark": dict(size=(56, 56), ground=28, water=True, above=2.6, coat=("3a4556", "566478", "74849a", "9cacbc")),
        "swim_whale": dict(size=(104, 104), ground=52, water=True, above=5.0, coat=("22344e", "344a68", "4c6484", "6c84a0")),
        "shark": dict(size=(52, 30), ground=18, water=True, poses=[("swim", 16), ("fin", 16)],
                      coat=("3a4556", "566478", "74849a", "9cacbc")),
        "whale": dict(size=(92, 52), ground=34, water=True, poses=[("swim", 16), ("blow", 20)],
                      coat=("22344e", "344a68", "4c6484", "6c84a0")),
        "bird": dict(size=(20, 20), ground=11, water=True, poses=[("fly", 12)], coat=("33242e", "524048", "6e5a60", "8c767a")),
    }
)

# What chaos breaks out as. Their sheets go with the anomalies, not the animals.
for kind in ("leak", "blight", "whispers", "embers", "timepocket", "bloom", "hollow", "echo", "silence"):
    SPECIES[f"heart_{kind}"] = dict(size=(60, 68), ground=60, water=True, heart=kind, poses=[("beat", 24)], folder="rifts")
    SPECIES[f"sprout_{kind}"] = dict(
        size=(20, 26), ground=23, water=True, sprout=kind, folder="rifts", poses=[(str(look), 1) for look in range(6)]
    )
