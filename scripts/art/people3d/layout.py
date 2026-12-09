"""How the villagers' sheets are laid out, as `civ-render::people` reads them."""

CELL = (48, 48)
# The row of pixels the soles stand on.
GROUND = 42
VIEWS = ("down", "up", "side")
# Along a row, in order.
ANIMATIONS = (("walk", 12), ("idle", 8), ("swing", 8), ("gather", 8), ("fish", 8), ("draw", 8), ("raise", 8))
# The ways of carrying something while walking and standing.
GRIPS = ("empty", "long", "shoulder", "basket", "bow")
# For each tool: how it is carried, and the work done with it.
HELD = {
    "axe": ("shoulder", "swing"), "pick": ("shoulder", "swing"), "hammer": ("shoulder", "swing"),
    "hoe": ("shoulder", "swing"), "basket": ("basket", "gather"), "rod": ("long", "fish"), "bow": ("bow", "draw"),
    "spear": ("long", "raise"), "staff": ("long", "raise"),
}
GRIPPED = ("body", "tunic", "robe")
LAYERS = (*GRIPPED, "hair_short", "hair_long", "straw", "hood", "cap", "band", *HELD)
