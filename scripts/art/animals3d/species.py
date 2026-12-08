"""The measurements and colours of each animal painted in the round. Pixels: x forward, y down."""

DUTY = 0.64
WALK = 12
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
