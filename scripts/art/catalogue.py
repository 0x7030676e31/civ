"""What every structure is for, what it is made of and how it should read from each way it can face.

The painting model is given words, not pictures: shown a picture it copies it. So the materials are named
once and used for both the front and the side, which is what keeps them one building. The back is the front
mirrored, with the way in walled up. A side never shows a door: the mark at its left end, where the path
comes in, says which way it faces (east is the mirror of west).
"""

# Buildings have a way in. "side" is the whole side view in words, "wall" what changes in the mirrored front
# to make the back, "entrance" where the way in is seen from the front.
BUILDINGS = {
    "storehouse": {
        "what": "a storehouse for goods, with sacks and crates against the walls to either side of the way in",
        "made": "sturdy dark timber framing, rough grey stone walls and a mossy brown wooden shingle roof",
        "entrance": "wide plank double doors in the middle",
        "wall": "Replace the double doors with a plain wall of the same stone and timber.",
        "side": "a small loft window, and at its left end a hoist beam jutting out with a sack hanging from it",
    },
    "hide-tent": {
        "what": "a stone age home with warm firelight inside, with no windows and no thatch",
        "made": "stitched tan and brown animal hides stretched over crossed wooden poles, weighted with stones",
        "entrance": "an open flap in the middle",
        "wall": "Close the open flap with stitched hides, so that the tent is covered all round, with no opening.",
        "side": "one unbroken slope of stitched hides from end to end with no flap and no opening anywhere, and "
        "at its left end a pole carrying an antlered skull and a strip of red cloth",
    },
    "round-hut": {
        "what": "an early home, round, with one small lit window",
        "made": "pale daub walls on a ring of stones under a deep golden thatched cone roof",
        "entrance": "a plank door just left of the middle",
        "wall": "Replace the door with the same plain daub wall.",
        "side": "at its left end a tall pole flying a small blue pennant",
    },
    "cottage": {
        "what": "a family home with lit windows, a stone chimney and a little greenery against the wall",
        "made": "dark timber framing with cream plaster under a red clay tiled roof",
        "entrance": "a plank door with stone steps in the middle",
        "wall": "Replace the door and the stone steps with a plain plaster wall, timber beams and bushes.",
        "side": "one lit window, and at its left end a warm lantern hanging from an iron bracket",
    },
    "smithy": {
        "what": "a bronze age smithy, with a glowing forge at the foot of a tall stone chimney on the left",
        "made": "rough warm grey-brown fieldstone framed in dark timber, under a dark grey slate shingle roof with "
        "red-brown wooden trim",
        "entrance": "an open work bay with an anvil just right of the middle",
        "wall": "Replace the open work bay, the anvil and the forge fire with a solid wall of the same stones and "
        "timber beams.",
        "side": "a tall fieldstone chimney, and at its left end a hanging wooden sign cut in the shape of an anvil",
    },
    "shrine": {
        "what": "a small roadside shrine holding a carved standing stone with a softly glowing pink offering at "
        "its foot",
        "made": "two dark wooden posts under a little red tiled roof on a low stone base",
        "entrance": "the open front in the middle",
        "wall": "Close the back with a solid wall of dark wooden planks, hiding the standing stone and the "
        "offering.",
        "side_canvas": (448, 768),
        "side": "its whole side closed by a solid wall of dark wooden planks between the two posts, and at its left end a "
        "long blue prayer cloth hanging from a post",
    },
    "temple": {
        "what": "the temple, with a pediment bearing a golden sun, wide steps and two braziers of fire",
        "made": "pale weathered stone blocks, round stone columns, small amber windows, a stepped stone base and a deep "
        "red tiled roof with upturned tips",
        "entrance": "a tall doorway in the middle",
        "wall": "This building has no entrance at all. Replace the doorway, its frame and the stairs with a plain solid "
        "wall of stone blocks, and remove both fire braziers.",
        "side": "a row of columns and small windows, and at its left end a tall red banner on a pole",
    },
    "flux-altar": {
        "what": "an altar where raw magic is drawn, open to the sky with no roof and no walls, with one large pink "
        "crystal floating and glowing above it",
        "open": True,
        "made": "a round carved grey stone dais with weathered standing pillars",
        "entrance": "stone steps up to the crystal in the middle",
        "wall": "Remove the stone steps at the front of the round dais, so that its carved rim runs unbroken all round. "
        "Keep the large floating glowing pink crystal and both pillars.",
        "side": "one large pink crystal floating and glowing above the middle of the open dais, no roof, no walls, and at its "
        "left end a standing stone with a glowing pink rune",
        # FLUX.3 builds another altar when asked to take the steps away; klein just takes them away.
        "walled_by": "klein",
    },
    "windmill": {
        "what": "a windmill that grinds grain, with four cloth sails on wooden arms",
        "made": "a round pale stone tower with a pointed red cap",
        "entrance": "a plank door just left of the middle",
        "wall": "Replace the door with the same plain stone wall.",
        "back": "A windmill seen from behind: a round pale stone tower with a pointed red cap and a small window, no door, its "
        "four sails on the far side behind the tower, so that only the ends of the sails show past its edges",
        "side": "the four sails seen edge on at its left side, a flour sack hanging from a small beam, and a "
        "smooth unbroken stone tower wall with only one small window high up, nothing at ground level",
    },
    "workshop": {
        "what": "a long bronze age builders' workshop with small warmly lit shutters, two stone chimneys and timber "
        "stacked against the wall; no glass, nothing modern",
        "made": "brown timber plank walls with heavy beams on a stone footing, under a brown wooden shingle roof",
        "entrance": "a plank door just right of the middle",
        "wall": "Replace the plank door with the same plank wall.",
        "side_canvas": (512, 768),
        "side": "a plain wall of upright planks with one small lit shuttered window in its middle, a stone chimney, and "
        "at its left end a hanging wooden sign cut in the shape of a saw",
    },
    "granary": {
        "what": "a granary that keeps grain dry, raised on stubby stone stilts",
        "made": "weathered wooden planks under a deep golden thatched roof",
        "entrance": "a small door with a ladder step in the middle",
        "wall": "Replace the little door and the ladder with the same plain planks.",
        "side": "one unbroken wall of horizontal planks with no door, no hatch and no ladder, only a tiny air "
        "slit high up, and at its left end a sheaf of wheat raised on a pole",
    },
}

# Things nobody walks into. "front" is the whole thing in words. "wall" makes the back out of the mirrored
# front (an empty string keeps the mirror as it is), "side" describes the view turned a quarter. A thing is
# flat when it is seen from above and not as an elevation.
THINGS = {
    "campfire": {
        "front": "the heart of a settlement, a great cooking hearth: a wide ring of stones, burning logs and a black pot "
        "hung from a tripod of poles, a few split logs beside it",
    },
    "great-hall": {
        "front": "a great long hall: dark timber walls on a stone footing under a huge deep thatched roof with crossed "
        "carved beams at the gables, blue banners, a porch over wide doors in the middle and lit windows",
        "wall": "Replace the wide doors and the porch with a plain timber wall with lit windows.",
        "side": "the gable end of a great long hall: dark timber walls on a stone footing, a huge deep thatched roof with "
        "crossed carved beams, one blue banner, no door, and at its left end a tall carved post with a beast's "
        "head",
    },
    "cairn": {
        "front": "a great stepped mound of dry grey stones with green turf on its ledges, tall standing stones on either "
        "side, a dark passage into it in the middle and a beacon fire on top",
        "wall": "Fill the dark passage with the same dry stones.",
        "side": "the side of a great stepped mound of dry grey stones with green turf on its ledges, a standing stone and a "
        "beacon fire on top, with no passage into it",
    },
    "flux-vault": {
        "front": "a vault that keeps raw magic: a squat round grey stone strongroom under a banded dark metal dome, with a "
        "round window glowing pink",
        "wall": "Replace the round window with plain stone blocks.",
        "side": "the side of a squat round grey stone strongroom under a banded dark metal dome, with one narrow slit "
        "glowing pink",
    },
    "flux-jar": {"front": "a sealed round clay jar bound with cord, holding raw magic that glows pink through its mouth"},
    "ward-stone": {
        "front": "a slim weathered dark grey standing stone with one carved spiral, glowing bright pale blue and casting "
        "blue light on the stone around it, a few pebbles at its foot",
    },
    "totem": {
        "front": "a tall carved wooden totem of stacked animal faces with spread painted wings, on a footing of "
        "stones",
        "wall": "Turn the carved faces into plain carved bands, as the back of a totem has no face.",
        "side": "a tall carved wooden totem seen from its side, the faces in profile looking left, its wings seen edge on, on "
        "a footing of stones",
    },
    "well": {
        "front": "a village well: a round stone shaft holding blue water, a little red tiled roof on two wooden posts, a rope "
        "and a bucket",
        "side": "a village well seen from its side: a round stone shaft, a little red tiled roof seen end on on one wooden "
        "post, a wooden crank handle",
    },
    "woodpile": {
        "front": "a neat low stack of cut logs with their pale round ends towards us",
        "side": "a neat low stack of cut logs seen from the side, long brown bark trunks lying left to right",
    },
    "crop-plot": {
        "front": "a rectangular field of ripe golden wheat in neat rows running left to right, with a low edge of"
        " dark earth",
        "wall": "",
        "side_canvas": (448, 768),
        "side": "a tall rectangular field of ripe golden wheat in neat rows running from top to bottom, with a low edge of "
        "dark earth",
        "flat": True,
    },
    "market-stall": {
        "front": "a market stall with a red and cream striped cloth awning over a wooden counter with baskets of fruit and "
        "goods",
        "wall": "Remove the baskets and goods, and close the back with a hanging brown cloth.",
        # Words do not make it narrow; a narrow canvas does.
        "side_canvas": (448, 768),
        "side": "a narrow market stall seen from its end, taller than wide: the red and cream striped cloth "
        "awning in profile sloping down to the left like a slanted line, held on two wooden posts, the "
        "narrow end of the wooden counter below and one basket",
    },
    "signpost": {
        "front": "a wooden signpost with two blank plank boards cut to points, one pointing left and one right",
        "side": "a thin wooden post with two blank direction boards that point towards us and away, so that each "
        "shows only as a short square stub of wood on the post",
    },
    "lantern": {"front": "a street lantern: a slim wooden post carrying one lit lantern"},
    "log-seat": {
        "front": "a low bench made of one split log lying left to right on two stones",
        "wall": "",
        "side": "a long narrow bench made of one split log running from the bottom of the picture to the top, "
        "seen from above so that its pale flat top shows as a tall thin strip, three times as tall as it "
        "is wide, with a stone under each end",
        "flat": True,
    },
    "cook-pot": {"front": "a black iron cooking pot standing over a small fire"},
}

# Where the way in really is on the finished front, in pixels right of the middle: measured on the sprites. Each
# stays on the doorstep tile the rules give it (sprites.py check).
DOORS = {
    "storehouse": 1,
    "hide-tent": 0,
    "round-hut": -8,
    "cottage": 0,
    "smithy": 10,
    "shrine": 0,
    "temple": 0,
    "flux-altar": 0,
    "windmill": -1,
    "workshop": -1,
    "granary": 1,
}

# Designs the owner has seen and approved: repainted as they are, not designed afresh.
APPROVED = {"cottage_s": "cottage", "hide-tent_s": "hide-tent", "storehouse_s": "storehouse"}
