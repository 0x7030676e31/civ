# Changelog

## v0.31.0: Shores

- **Whales, again:** the surfacing is now 22 frames (rise, blow, arch, flukes up, and sliding under head first) and quicker, and the whales
  swim faster. Under the water, whales and sharks are soft shapes with a darker core and a lighter rim, whose bodies flex in a wave
  from head to tail in step with the water they cover, instead of four stiff pictures.
- **Old places by country:** every kind (ruin, barrow, buried city, sealed vault, camp, standing stones, garden) is redrawn larger and in more
  detail (courses of stone, cracks, fluted columns, a portcullis, rivets, runes), and in four looks by the land it stands in: temperate
  (tan stone, moss and flowers), dry (pale sandstone, scrub and sand), cold (grey stone under snow, small pines) and jungle (grey stone
  hung with vines and ferns, red flowers).
- **An ended run stays ended.** Once the Grand Chaos has passed, nothing moves on any more, the end is saved at once, and the home screen
  offers **Look back** at it (with how it ended and the embers it earned) while **New run** is the way on.
- **Things at the foot of the screen no longer vanish:** a ruin or building whose foot was just below the edge of the view was hidden
  even though its picture reached up into it. Anything on ground that has been drawn is now shown.
- **Nobody sits hidden by the fire:** places to sit on the ground are no longer laid inside or just in front of a tent or pot; there is a
  second, wider ring if the first is crowded.
- **Sleeping animals have legs:** folded, the forelegs tucked forward and the hind ones under the haunch.

Saves from v0.30.0 still load.

## v0.30.0: Mended

- **Fights are staged properly.** The party spreads out in a line across the front of the old place, the guardian a step forward, and
  each person walks up to a foe and strikes it, facing it. The foes go to their marks and stay there, thrusting, instead of running
  about. The blows only begin once somebody is up against a foe, and everybody still on their feet fights (the picture is no longer
  limited to wardens). When it is over everyone walks back to where they were.
- **Clearing tools:** the **left** button always marks, and the **right** button calls marks off (drag to do many); a right click that
  calls nothing off still puts the tool away. This is for both Clear and Remove.
- **Woodcutters now clear trees that crowd a building site** even when no tile beside the tree can be stood on or got to: they stand a
  little farther off, or cut a way through towards it, instead of leaving the site blocked for ever.
- **"Fish are leaping"** is no longer shown twice at dawn in the rain.
- **Art:** the whale is redrawn (arched back, jaw, flipper, grooved belly, spray, foam along the waterline and raised flukes as it dives, with
  no hard cut at the waterline); the shark's fin sits in its wake; the buried city, sealed vault, ruin and barrow are in sandy stone with
  mossy bushes; the reindeer, fox and polar bear have warmer colours.
- **The sea serpent is gone** (it was not liked): the worst coastal danger is now a swarm of giant crabs.
- Selecting somebody who is indoors marks the building they are in, and their card says which.

Saves from v0.29.0 still load.

## v0.29.0: Frontier

- **Risk pays.** What an old place gives now grows with its danger (about 1.2 times the usual at Low, 2.6 at High, 3.6 at Deadly), and a
  quarter more if the party comes through unhurt. The site card says what it pays.
- **Far places.** Beyond about 85 tiles lie the **buried city** and the **sealed vault**: much richer, much more dangerous, and two
  artifacts each. Every world has one of each within reach (at about 90 and 110 tiles), and more in the far ring.
- **Beasts by country.** Cold lands bring **polar bears**; places by the water bring **giant crabs** and, at the worst, a **sea serpent**.
  The danger names which to expect.
- **New wild animals:** reindeer (game for hunters), snow foxes and polar bears in the cold lands.
- **The sea has life:** whales come up to blow, and **sharks** cruise with a fin above the water. A shark keeps your fishers away from
  the shore where it swims ("Waiting out a shark").
- The crabs, serpents and white bears fight like the other foes, with health bars.

Saves from v0.28.0 still load.

## v0.28.0: Districts

- **Place matters.** The lantern, shrine and temple now calm chaos in proportion to how much of the settlement they reach; the signpost
  sends only the gatherers near it farther; the windmill, workshop, smithy and market stall help the fields, builders, woodcutters and
  stonecutters, and homes within their reach. Put them where the people are: a lantern in the wilds is worth a quarter of one in the village.
  Granaries, woodpiles and storehouses are storage and stay as they were.
- **Reach can grow.** Each of these has three levels (**Widen** on its card, one more age for each, for its own price again),
  grows 30% farther when fed with Flux, and the new research **Planning** (second age) lengthens every reach by a fifth.
- **Seeing reach:** the reach of a building you look at or are placing is drawn, and **Show reach** in the build panel shows all of them. The card says what is covered.

Saves from v0.27.0 still load.

## v0.27.0: Craft

- **Professions are learned.** Every villager has a level in their present trade, gained by doing the work (and by exploring,
  searching old places and fighting). The practised work faster, bring home an extra load now and then, are tougher and hit
  harder in a fight, and explorers see farther. The people list and the villager's card show level, title and progress.
- **Keep people in their trade:** changing a trade starts the new one at level 1, and taking someone off a trade moves the
  least practised first.
- **The age holds levels back:** three in the first age, then two more with each (to ten), so later ages have room to grow.
- Numbers are in `src/balance/levels.ts`. Abilities at set levels, and workshop-made tools, are still to come.

Saves from v0.26.0 still load; people start at level 1 and learn from there.

## v0.26.0: Hitpoints

- **The fight is real.** Everyone in a fight has health, shown as a bar over each foe and over each member of the party
  while the blows fall. What each person strikes for comes from their trade against that trouble, the guardian takes
  the leader's and most of the others' blows (and less of each), and the outcome is whatever the fight comes to:
  the foes all down (the party holds), or the party beaten (its guardian or half of it down, or too long) and turning back.
  Those brought down are hurt, with a small chance of not coming home; a beaten party has a bit more.
- **The card's verdict** (well covered, thin, open) is now the same fight tried out forty times, so it means what it says.
- **Exposure** (cold, hunger, the long road) is fought too, as an unseen foe: providers answer it.
- A party can only be called back before the blows begin.
- Numbers are in `src/balance/combat.ts`; the balance is untested by real play, so tell me what feels too easy or too hard.

Saves from v0.25.0 still load.

## v0.25.0: Packs

- **The fight is shown.** When a party meets what waits at an old place, you see it: the foes come (marked, so they can
  be found among the trees), take their places, and for five seconds the blows fall. Fighters (the guardian, and
  wardens, hunters and anyone whose trade answers the trouble) strike back and lean in, the rest stand back. The
  rules decide the outcome as before, and the picture ends on it: the foes driven off (some of them fall), or
  the party turning back.
- **New creatures:** wolf packs led by a **dire wolf**, a **bear** for the worst dangers, a lone boar for small ones, and
  **shades** (hooded figures of chaos) at barrows and groves. Exposure has no creature.
- **The party list** is a tidy roster: a tick, the name and what they are on each row, and a Guard button in
  a column of its own, so nothing jumps about as you choose.

Saves from v0.24.0 still load.

## v0.24.0: Parties

- **Expeditions are parties.** Pick up to four people by name for an old place, and if you like, one of them as the
  **guardian**: the one who stands in front and takes the first blow. Without one the party walks faster and is
  more exposed. Two people always stay at home.
- **Every place has a danger:** shown first, as a level (low to deadly) and a kind: beasts, exposure or chaos. It grows
  with distance and age. Fighters (wardens, hunters) answer beasts, providers (foragers, hunters) answer the open
  country, warders (Flux-weavers, priests) answer chaos, and scouts (explorers) take the edge off all of it. The card tells you
  how well covered your chosen party is.
- **Meeting it.** At the place the party waits a moment on what is there, and you can call it back. Then it comes:
  held, or the one in front is hurt (a second too if it goes badly), and a party that falls far short turns back
  with nothing. People usually come home hurt, and each one struck has a small chance of not coming home. The first
  days of a run are quiet.
- No new creature pictures yet: this round is the rules; the creatures for them come next.

Saves from v0.23.0 still load; parties out at the time simply meet what waits at the place.

## v0.23.0: Ember

- **A useful menu.** The bottom of the menu is gone. The Game page now describes the run: where it began, the seed
  (with a Copy button), the memories carried into it, saving and opening files (opening one replaces the current run),
  and the ways out: the main menu, the Codex, or starting the same land over. "Past runs" is a tab of the home screen.
- **The Codex covers** are framed, glowing cloths with a "?" instead of black rectangles, and what has not been found
  is not built at all: no building, path, beast or rift stands beneath its cover.
- **Embers** have an icon (a small coal) and a pixel face of their own (Pixelify Sans) for the figures: in the
  Chronicle, on the ending screen and in past runs.
- **The Chronicle** no longer draws dotted lines between rival stars; the card says whom a star is a rival of.
- **Pause pauses everything:** animations, butterflies, weather, clouds, light flicker, water and rifts stand still.
- **Smoother changes:** going into or out of the Codex happens behind the fade, with no half-changed screen.
- **Text:** small buttons and building names no longer wrap, short notes break evenly, "Roads and floors" is
  "Ground", roads and floors are Title Case like buildings, and the odd Firefox note is gone.

Saves from v0.22.0 still load; nothing in them changed.

## v0.22.0: Codex

- **Home screen:** the villages in the background are mostly seen by day, and their people start out scattered about
  the village instead of all at the fire (night still turns up now and then, at about one in fourteen).
- **One save.** The three slots are gone. The game saves itself and picks up where it was; a copy can be exported to a
  file and opened again. (Anything already in the old slots is left alone in the browser, unread.)
- **The Codex** is the old testing world as a section of its own: from the home screen and the menu. Every building in
  every state, the great beasts, rifts, roads and floors. What has not been met yet is blacked out and called "???",
  and a switch in `src/game/codex.ts` (`SHOW_EVERYTHING`) shows everything, for now **on**. The Codex remembers across runs.
- **Ground before things.** On slow machines the ground chunks took a long while, and buildings and people hung in
  the dark background in the meantime. Each chunk is now sketched first (about a tenth of the work, by a worker of its
  own) and nothing is drawn where there is no ground; the full chunk fades in over its sketch.
- **Tidy.** Every tuning number is in `src/balance/`. `world.ts` lost its daily routines (`daily.ts`), saved shapes
  (`data.ts`) and the world-in-play registry (`current.ts`); the renderer's ground is `render/chunkManager.ts`. The
  gallery lives in `ui/gallery/` and the settings store is `settingsStore`. The design document is brought up to date.
- Saves from v0.21.1 still load.

## v0.21.1: Tidy

- **The home screen's menu no longer goes black** when the background changes: the dark now covers only the world.
- **One way to use browser storage** (saves, slots, records, the Chronicle and settings used five copies of the same
  try/catch), one way to make a seed, and one dimmed-screen component (with Escape and click-outside) for the menu
  and the Chronicle.
- **What the Chronicle's memories are worth lives in one place** (`PERKS`), read by both the rules and the words on
  the stars, so they cannot drift apart. The same for the finale deeds' prices.
- The home screen's save line and the save slots share one description; "Return to the village" (the button that
  flies the camera home) is renamed so it is not confused with the home screen.
- Removed: era "demands" text that nothing showed (and that said what is now true in every age), an unused biome
  table and an unused style rule.
- Saves from v0.21.0 still load.

## v0.21.0: Fuel

Chaos is Vital: Flux is now what ages and the end are built from, so a village that holds chaos down to nothing
cannot grow.

- **Ages ask for Flux.** Entering Hearth costs 8 Flux, Bronze 24, offered along with the knowledge. It shows in the
  age's list of needs. (A village in the Stagnation band already learned nothing, so quiet villages stall as before.)
- **Risk pays.** A rift left to ripen before it is closed gives more Flux and knowledge, up to about 1.8 times as much
  when fully ripe, and tending a ripe rift is still dangerous.
- **A Flux shield in the finale.** Raise it in any trial: for 100 seconds the hearth takes 60% less harm. Twice a
  trial at most, 8 Flux and then 14. Flux still cannot skip or delay the end: the clock never moves for it, and every
  trial has to be lived through.
- **Kin from afar come with a tent** (and one more for A second wave), with a path to its door.
- Saves from v0.20.0 still load. A village in Embers or Hearth will be asked for the Flux when it next advances.

## v0.20.0: Home

- **A home screen.** The game now opens on a title over living villages: camps, villages and towns grown on
  different lands, in different seasons, weather and light, with people at work, under a slowly drifting camera.
  Every half minute it fades into another one. The buttons: Continue (with a line about your save), New run
  (opens the Chronicle), The Chronicle, and Saves, settings and gallery. Enter takes the main way in.
- **Back to it** from the in-game menu: "Save and go to the main menu".
- It never touches your save, and it stands still on the lowest graphics quality.
- Saves from v0.19.0 still load.

## v0.19.0: Constellation

- **The Chronicle is now a constellation.** Four arms: Heritage, Lands, the Wardens (order) and the Kindlers
  (chaos as fuel). Lit stars glow, unlit ones are outlines, lands are ringed planets, dearer stars burn larger.
- **Four new Kindler stars:** Spark-kin (15 Flux at the start), Wildfire hands (tending a ripe rift is far less
  dangerous), The kindled hearth (feeding the hearth costs 10 Flux and mends 30) and Edge-walkers (flow is worth
  60% more score, and The Edge asks 8% less of it).
- **Rivals.** Elder customs and Wildfire hands cannot be held together, nor the unquenched and the kindled hearth.
- **Giving a star up** returns its embers, so a path can be tried and changed. Wintering now hangs from Granary
  lore, and Elder customs from Wintering; stars already owned stay lit.
- **New paths and floors.** Gravel road: smooth packed gravel with a few pebbles. Stone road: irregular cobbles
  with a kerb. Timber floor and stone flags redrawn. The build icons are cut from the same textures as the ground.
- **Log seats can stand on paths.**
- Saves from v0.18.0 still load.

## v0.18.0: The Chronicle

Every run now leaves something behind, however it ends.

- **Embers.** A finished run pays out its score in embers, kept across worlds. Runs already on record count.
- **The Chronicle.** Opens before every new run, and from the menu. Embers buy two kinds of thing.
- **Lands** to begin on: the lakeshore (fish, nets, little stone), the woodland (timber and a stocked yard),
  the highlands (stone and mountains close by). Each kind is found in a different place in the same world,
  so the same seed can be played four ways. The meadow is always yours.
- **Memories** that reach into every age: Kin from afar and A second wave (two and four more founders),
  Remembered crafts, Far sight, Elder customs (research already done), Granary lore and Wintering (food spoils
  and firewood burns a third less), Rift lore (a quarter more Flux from closed rifts), Hearth-song and The
  unquenched (the hearth takes up to a third less harm in the Grand Chaos).
- A run keeps the memories it began with, also through saving and loading. Saves from v0.17.0 still load (they
  begin as plain meadow runs).

## v0.17.0: Hardship

The game was far too easy. A first run should now usually be lost.

- **Surges.** From the fifth day or so chaos breaks in waves of rifts and troubles, told of shortly before and
  swelling as the clock fills. Ordinary trouble also comes thicker as the end nears.
- **Scarcity.** People eat more, stored food slowly goes off, every winter burns firewood (the cold bites
  without it), buildings take wood in repairs each morning or fall out of use, and Flux is much rarer.
- **Less safety.** Three days of grace instead of five, slower healing, rifts that hurt those caught when they
  break, and paying rifts shut that grows dearer each time.
- **A brutal finale.** Each finale action can be used once and costs far more. Trials last longer, rifts come
  faster, unrest rises harder and more people walk out. A village in high chaos meets a harsher end.
- **Time must run to act on threats.** While paused you can still plan, build and change jobs, but not send
  people, pay or anchor rifts, or use chaos and finale actions.
- Plaques and signs are no longer washed out by the highlight of what you point at.
- Fixed a rare crash when a building caught fire again just as it was put out.

Saves from v0.16.1 still load, and are harder from that point on.

## v0.16.1: Less waiting, less clutter

- **Newcomers arrive faster:** up to two of a morning and two more at midday, while there are free beds and
  food to spare. Each person now stirs a little less chaos to make up for it.
- **Building signs are hidden** until you point at or select a building. Press L (or use the switch in
  settings) to show them all. While placing things, buildings without a road are still marked.
- **Emptied old places can be cleared away** from their card or with the clearing tool. Builders cart them off
  and save some stone or wood.
- **Woodpiles** show their place and the wood in it, like storehouses.
- **Benches:** people sitting on the side seats are no longer hidden behind them, and a seat turned sideways
  is now two sawn stumps.
- Signs and plaques now sit on the part of a building you can see, even when another stands in front.
- Half-built buildings no longer give off light, and the pines left by the Pine ridge are drawn as softly as
  other trees.

Saves from v0.16.0 still load.

## v0.16.0: The Grand Chaos

A run now ends.

- **The finale.** When the chaos clock fills, a day of omens begins, then three trials. You can also call it
  down from the chaos panel once the clock is half full, for a higher score.
- **The Turning** suits your land: endless winter, long drought or deluge. Nothing grows and the hearth eats
  wood.
- **The Fracture** splits your people. Watch the unrest; wardens, priests and shrines hold it down, and you can
  share out food or swear an oath on Flux.
- **The Unmaking** tears rifts open about the hearth. Send people, pay them shut, ward them off, or feed the
  hearth with Flux.
- **The hearth.** The campfire has health during the finale, and builders and idle hands mend it. It can no
  longer be taken down. Lose it, or drop below three people after the grace period, and the run is over.
- **Endings and score.** Ashes, Remnant or The Edge, with an itemised score, a list of past runs and a way
  straight into a new world.

Saves from v0.15.1 still load.

## v0.15.1: Easier handling

- **Sprung pines** can be marked with the clearing tool, and woodcutters take those first
- **Calling off a clearing** keeps the tool the same size
- **Hovering and clicking buildings** follows their drawn shape, with the front one winning, and a rim shows which is meant
- **Fields, the campfire, woodpiles, totems, cooking pots, Flux jars, ward stones and the Great Cairn** are reached from any side
- **Slain beasts** leave a body, then bones; what grew on them stays

Saves from v0.15.0 still load.

## v0.15.0: The great beasts

### Six marked beasts

They come unannounced from about the sixth day, one at a time, stay a few days and wander off.

- **Mossback** overgrows the buildings it brushes and leaves rich picking behind
- **Pine ridge** raises pines where it rests, over paths and fields too: good wood close to home
- **Old oak** calms the village while it lives, and nobody who comes close keeps their nerve
- **Burning stag** sets fires after dark
- **Wisp stag** leads somebody off until morning; some come back having seen an old place
- **Lantern stag** drops fruit that gives food and a little Flux, with a chance of hearing voices
- Click a beast to read about it and choose to **leave it be** or **hunt it**

### Three new rifts

- **Hollow** takes from the stores; anchored, it gives up stone
- **Echo** muddles the people near it; anchored, it gives knowledge
- **Silence** puts the buildings about it out of use, beds and all; anchored, it holds chaos down

### Testing

- The gallery shows the great beasts and what they leave, and the new rifts
- Under Menu, Testing, a great beast can be brought to the camp

Saves from v0.14.2 still load.

## v0.14.2: Which way it faces

### Building

- The building in hand shows **which way it will face**: a bright line along its front and an arrow on its
  doorstep, moving round as you turn it

### Fixed

- The shading over ground too far off to build on no longer breaks into slabs and stripes over mountains,
  seen or under cloud
- The green and red footprint, the grid and the pointer sit properly on slopes and under cloud

Saves from v0.14.1 still load.

## v0.14.1: A camp that fits its land

### The starting village

- New settlements are **laid out to suit their land**: the camp opens towards the nearest water, with a short
  way out between two lamps, the stores stand on the wooded side and the fields on the open side
- The tents stand about the fire and look in, on a trodden plaza
- The campfire is now a **great cooking hearth**, three tiles wide

### Evenings

- After dark, people **sit down by the fire** for a while before going to bed

### Building

- **Log seats** and **cooking pots** can be built, under Street. They are there to be enjoyed: they add nothing
  to chaos and do not burn

### Fixed

- A sparkle over a brimming flux jar no longer runs off its picture

Saves from v0.14.0 still load, and their campfire takes the new shape. Only new settlements get the new layout.

## v0.14.0: Flux in hand

### Flux

- **Keep it:** flux jars (Hearth era) hold 10 and flux vaults (Bronze) hold 60. Only Flux with no room stirs
  chaos, and a brimming vessel can rarely burst
- **Ward it off:** a ward stone holds rifts from opening or growing within its ring while it has 1 Flux a day
  to burn
- **Feed it:** an infused building does twice its work and gathers taint. Stained through, it **wakes**: it
  stops working, opens a rift or turns an animal, and settles in time or at once for Flux
- Jars, vaults and wards glow, infused and woken buildings look it, and the gallery shows them all

### Rifts

- The **time pocket** shuts winter into one patch of ground, and the **wild bloom** pushes giant growth up
  through the paths
- Either can be **anchored** with Flux and kept: crops race inside the pocket, and foragers gather from the
  bloom even in winter

### Balance

- Hunters bring in far less, and game takes longer to return
- Foragers and stonecutters bring in more
- Priests and flux-weavers gather about half as fast
- Winters burn much more firewood from the Hearth era

### Fixed

- Explorers no longer walk back and forth for ever near ground they cannot reach, and neither do expeditions
  or people on their way home

Saves from v0.13.5 still load.

## v0.13.5: Which way round

### Art

- Buildings that looked the same turned west or east now carry a **landmark at the end the path comes to**:
  an antler pole by the hide tent, a hoist at the storehouse, a raised sheaf at the granary, a banner before
  the temple, a pennant by the thatched hut, a rune stone at the flux altar, a prayer cloth on the shrine and
  a carved beast-head post before the Great Hall
- The gilded beams of the Great Hall no longer run off the edge of its picture

Saves from v0.13.4 still load.

## v0.13.4: Squarer when turned

### Building

- **Turned buildings have shapes of their own** instead of narrow strips: the hide tent, storehouse,
  granary, cottage, hut and flux altar cover 3 by 2 side on; the smithy, temple, windmill and workshop 3 by 3
- Turned buildings in older saves take the new shape where there is room for it

### Art

- Side views are redrawn to fill those shapes
- **No more entrances on side walls:** the awnings, tent flap, door frames, the slanted doors of the hut and
  windmill and the side porch of the Great Hall are gone. The path running up to a wall shows the way in
- The passage into the Great Cairn is seen only from the front
- Night glows that came from those side doorways are gone with them

Saves from v0.13.3 still load.

## v0.13.3: The gallery

### Testing

- **Menu → Testing → Open the gallery** shows a world apart with every building in each of its states:
  facing all four ways, awaiting materials, half built, being removed, on fire, cut off from the road or in
  disrepair, the stages of the great works, storehouse levels, every crop at every stage, and each road and floor
- It is set out in sections you can leap between, with a name under each exhibit and a switch for day or night
- No time passes there and nothing is saved: your settlement is put away first and is as you left it on return

Saves from v0.13.2 still load.

## v0.13.2: Every way round

### Building

- **Everything on the grid can now be turned**, not only buildings with a door: campfire, well, totem,
  woodpile, market stall, signpost, lantern, fields (their furrows turn too) and both great works. The
  ground they cover turns with them. A turned well needs its path on the side it now faces

### Art

- The **Great Cairn** is redrawn as a stepped mound of dry stone with a passage into it, turf on its ledges,
  standing stones about it and a beacon on top
- The **Great Hall** is redrawn as a long thatched hall with a porch over its doors, crossed beams, banners
  and hearth smoke
- **Paths run right up to the doors**, across the foundation, instead of stopping at its edge
- Side doorways have lost their hard steps, and a turned totem stands on a proper footing of stones

Saves from v0.13.1 still load.

## v0.13.1: Yards and breathing rifts

### Buildings

- **Turned buildings are redrawn** from the side: pitched roofs and gable ends, a small awning over the way
  in, a proper side for the hide tent, and doors set round the curve of the hut and windmill
- Every building with a way in now has a **yard** of its own things, whichever way it faces: crates by the
  storehouse, a fire and drying hide by the tent, an anvil at the smithy, a garden before the cottage
- Night glows follow the windows, doors and fires wherever a turned building has them

### The wild and the chaos

- Old places in the wild can be **seen and picked**: they stand in clearings, light up under the pointer and
  are ringed when chosen
- Rifts across the land now **breathe**: they swell, shrink and shift in colour, growing with the chaos
- Outbreaks pulse far more gently

### Interface

- Drop-down lists float over the page instead of pushing it down; `Esc` closes just the list
- The list of keys is laid out one to a line

Saves from v0.13.0 still load.

## v0.13.0: Into the unknown

### Exploring

- The world lies **under cloud** until somebody has seen it
- A new job, the **explorer**, walks off into the unknown on their own
- Old places lie out in the wild: fallen halls, barrows, abandoned camps, standing stones and overgrown
  gardens. **Send an expedition** of up to three to bring back goods, knowledge, seed and **artifacts**

### Ages

- A **research tree** (`U`) bought with knowledge: better yields, storage, second crops, faster building and
  more
- Moving on now also asks for discoveries, artifacts, plenty of food kinds and a **great work** raised in
  three stages: the Great Cairn, then the Great Hall
- Later ages **ask for more**: winter firewood, varied food and enough shrines
- Entering an age is now an occasion

### Building

- Buildings with a way in can be **turned to face any of four ways**: press `R` while placing
- There is only ever one campfire. Woodpiles cost more and hold a little less

### Interface

- The game's own drop-down lists, switches and scrollbars, with content kept clear of the scrollbar
- Tabs stand icon over word so the top bar holds on one line
- The campfire no longer wears a plaque

Saves from v0.12 still load, with the cloud lifted around what you have built.

## v0.12.1: Places and seeds

### Stores and food

- Storehouses have **places**: click one and pick what goes in it, or leave it empty. Two places with the same
  goods hold twice as much; places not yet open show a lock
- Buildings wear **small plaques** showing what they keep, amber when full and red when overflowing. The loose
  heaps by the campfire are gone
- A new **Stores** panel (`I`) lists every goods, its room and what it is worth as food
- **Foods differ** in how far they go. The top bar shows the total

### Crops

- Crops are **known**, **heard of** or **unheard of**. Send somebody to fetch seed from where a heard-of crop
  grows wild before sowing it
- New crops: **pumpkins** and **rice**, and barley and maize are now goods of their own

### Building

- New buildings must stand **near something already standing**; the reach grows with each age and is shown
  while placing
- Things more than one age ahead are hidden behind a question mark

### Controls

- Middle click opens the build panel, taking up whatever you point at
- Hold `Z` to glide towards the pointer. Side buttons do the same in browsers that pass them on (Firefox from
  version 162), and the Back button no longer leaves the game
- Number keys pick buildings only while building

Saves from v0.11.0 still load; crops already open to them stay known.

## v0.11.0: Stores and seasons

### Storage and farming

- **Storehouses keep chosen goods.** Click one to pick what it holds. Enlarge it in later ages to hold two,
  then three kinds, and more of each. The campfire keeps a little of everything, woodpiles and granaries add
  room
- **Goods without room spoil outside**, food fastest. Heaps by the campfire and the top bar show it
- **Fields grow what you sow:** wheat, then turnips and barley, then maize. Each likes its own climate, shown
  as a yield on that ground

### Animals

- Animals die, of age or by the hunt, and **leave a body**. Hunters carry its meat off in trips until only
  bones are left; untouched bodies vanish in time

### Controls

- Middle click takes up what you point at as the thing to build
- Holding a mouse side button glides the view towards the pointer
- The right button drags the view, and a click of it puts the tool away
- New key layout, and **every key can be changed** in the menu

### Fixes and changes

- Trees marked for clearing can be unmarked: start a stroke of the Clear tool on one
- Lanterns and other street items may stand **beside** a path. Losing it, they go dark and collapse after two
  days unless a path returns
- **Return to the village** appears only once you are well away, and goes to the campfire
- More quality settings: sharpness, particles, swaying, shadows, chaos distortion, frame limit, frame counter
- Outbreaks **pulse**, harder and faster, and ripen sooner, where chaos runs high
- The top-left panel was rebuilt, and the glow of marked animals now sits on their eyes
- The chaos heat switch left the settings; it is still on `H` and in the Chaos panel

Saves from v0.10.0 still load. Storehouses in them are assigned goods automatically.

## v0.10.0: Living chaos

### Chaos breaks out somewhere

- The window that paused the game with three choices is gone. Chaos now **breaks out at a place**: a Flux
  leak, creeping blight, whispering ground or an ember rift, with a notice on the left you can click
- Pay for a quick fix, or **send people** (wardens, priests, flux-weavers or idle hands) to contain it,
  which takes longer and gives something back
- Left alone they spread and do their worst: a second leak, lost crops, a villager gone, or fire
- Strangers now wait at the edge of the settlement until you answer, while life goes on

### The world turns strange

- With high chaos come **violet storms**, **ashfall** and **Flux mist**, which change how people, crops and
  outbreaks behave
- Outbreaks stain the ground and sprout things around them, and the marks linger
- Something can get into the animals. The game will not tell you

### Animals

- Animals live across the whole map, not only around the village
- Species behave differently: when they sleep, how they keep together, what country they like and what makes
  them run

### Interface

- The day panel can be **folded** down to a line
- The era badge now looks like something to click, and glows when you can advance

Saves from v0.9.0 still load.

## v0.9.0: Comfort

### Fixed

- Resizing the window no longer leaves a strip without night lighting
- Trees no longer hang over diagonal roads, or over roads and buildings from the side
- People and animals walk out from under anything built where they stand, and somebody walled in is helped
  back to camp

### Removing things

- Removal is now ordered work: builders take buildings down and take up roads and floors. Half of a
  building's materials come back once it is down
- Anything not yet begun is simply called off. Start a stroke of the remove tool on something marked, or
  press **Keep it** on its card, to take the mark off

### Interface

- A rounder, larger and more legible font throughout, brighter secondary text and bigger resource icons
- The top bar shows the logo alone, leaving more room
- The card of a clicked person or building sits at the top right
- A larger **menu**: three save slots, export to and import from a file, new worlds, interface size, world
  detail, sound volumes, a list of controls and the test controls
- **Return to the village** appears when no building is in sight (`Home` or `G`)
- Fewer tooltips: only where there is something to explain

Saves from v0.8.0 still load.

## v0.8.0: Ages

### Eras

- Three ages: **Embers**, **Hearth** and **Bronze**, shown with their icon at the top left
- Advance when you choose to, once you have the knowledge, the people and the buildings asked for. The
  knowledge is spent, and each age hurries the Grand Chaos
- Buildings, road and floor grades and some jobs unlock with their age
- With spare beds and two days of food, **newcomers** now arrive of a morning

### Building

- A new build panel: pages with icons for roads, floors, homes, food, works, order and street items, each
  laid out by era
- **Three road grades** (trodden path, gravel, stone): faster walking, fewer or no storm washouts
- **Three floor grades** (packed earth, timber, stone flags): more beds, less chaos and slower burning for
  what stands on them. Better floors can be laid under standing buildings
- **Nothing clears itself any more.** Woodcutters fell the trees in the way, stonecutters break boulders,
  then builders carry material and lay the road or put up the building. _Clear_ marks ground the same way
- Every building now does something, with two new ones: the **totem** and the **granary**
- **Click a building** to see its state, floor, residents and workers, to have it built first or to remove it

### Other

- The menu and the ages open in the middle of the screen and hold time still
- Days are long in summer and short in winter
- People turn towards what they work on, with new front and back working poses. Fishers face the water, and
  can fish from any side of it

Saves from v0.7.0 still load, starting in the first age.

## v0.7.0: Chaos

### Chaos

- **A meter to steer.** People, buildings, variety, roads, stripped land, hunger, crowding, storms, fires and
  hoarded Flux push it up. Campfires, lanterns, wells, the new **shrine**, temples, priests and the new
  **warden** job pull it down
- **Bands:** _Stagnation_ (no new knowledge), _Flow_ (knowledge comes fastest), _Turmoil_ and _Collapse_
  (more and harsher trouble)
- **Local heat:** chaos gathers where building is dense and land is stripped. The overlay (`H`) shows it, and
  troubles favour hot places
- **Events** after the grace period: fires that spread, blight, rotting stores, accidents, quarrels, cracking
  ground, wolves, and bigger moments that pause the game and ask you to choose
- **Real losses:** buildings burn down, people are injured, and a second injury before healing kills
- **Deeds:** hold a gathering to settle things, or a night of misrule to stir them and catch Flux
- **The Grand Chaos clock** fills as the days pass. Its final trials are not in the game yet

### Interface

- Everything is reached from tabs in the top bar: **Build** (`B`), **People** (`V`), **Chaos** (`K`) and
  **Menu** (`M`)
- Resources and the chaos meter sit in the top bar
- Custom tooltips explain resources, jobs, buildings, tools, forces on chaos and more
- The art and sound gallery and the test controls moved into the menu

Saves from v0.6.0 still load.

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser, which needs WebGL. Details are in the included `HOW-TO-RUN.txt`.

## v0.6.0: First settlement

CiV is now playable: you run a small camp and keep it fed and growing.

### The economy

- **Jobs:** set how many of your people cut wood, break stone, forage, farm, fish, hunt, build, study or
  draw Flux
- **Villagers:** a list of everyone by name. Look at one, follow them, or give them a different job
- **Gathering and carrying:** people walk to trees, boulders, bushes, the shore, wheat plots and game, and
  carry what they get back to the nearest storehouse. Trees and rocks grow back in time
- **Building costs materials:** place a site, and builders carry wood and stone to it and put it up
- **Food** is eaten every day. Seasons now pass by themselves, three days each, and nothing grows in winter
- **A grace period of 5 days:** nobody starves or leaves, and nothing is raided or wrecked. After it, hungry
  people leave, wolves can raid the stores (lanterns help) and storms can wash out roads
- **Saving:** automatic, plus a Save button and New game

### Controls

Drag or `WASD` to pan, wheel to zoom, click a person to look at them. `1` to `9` pick a building, `R` road,
`F` foundation, `C` clear, `X` remove, `V` villagers, `Space` pause, `Esc` back.

The weather, time and chaos sliders are now under **Test controls**. Chaos is still only a look.

Your save is kept by your web browser, so use the same browser to continue.

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser, which needs WebGL. Details are in the included `HOW-TO-RUN.txt`.

## v0.5.0: Weather matters

### Weather and night now change what happens

- At **night** people walk home and go to sleep (a `z` drifts over their houses), while the flux-weaver keeps
  working. Herds and game rest; wolves roam further
- In a **storm** everyone takes shelter and animals hunker down
- **Rain, snow, fog and darkness slow walking**, much less on roads and foundations
- **Dawn, dusk and rain** set fish leaping. Birds and butterflies hide at night and in bad weather
- A card on the left says what the sky is doing right now

### Performance

- Much less work per frame, especially zoomed out
- Swaying plants, tree shadows and water glints are left out when zoomed out
- New **Detail** menu: `auto` (drops the finer touches if the frame rate stays low), `high` or `low`

### Calmer water

- Fewer glints and fish, rarer leaps, fainter ripples and fewer rain rings

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser, which needs WebGL. Details are in the included `HOW-TO-RUN.txt`.

## v0.4.0: Straighter and calmer

### Changed

- **Rivers are gone.** Water is now the sea and lakes
- **Buildings redrawn** to face you squarely, with deep roofs seen from above instead of slanted side walls
- **Foundations** are soft patches of packed earth that run together with the paths

### Fixed

- Rain, snow, leaves, fireflies and fog shifting oddly while zooming
- Weather and swaying plants jumping as the wind changed
- Lamp and fire light flickering too fast
- `W` `A` `S` `D` not working after using a menu, slider or button
- Stray puddles and sandy patches inland

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser, which needs WebGL. Details are in the included `HOW-TO-RUN.txt`.

## v0.3.0: A living world

A rebuilt world generator and renderer. There is still no economy: building costs nothing yet.

### World

- **Rivers flow downhill** from springs, join one another, widen into lakes and reach the sea
- **Mountain passes** are natural low saddles, and flat uplands stay green
- No more river channels across the sea, carved grooves, clipped lakes or straight edges in the ground

### Graphics

- Drawing moved to **WebGL** (PixiJS)
- **Day and night**, with lamps, fires, windows and fireflies
- **Weather:** clouds, rain, storms with lightning, snow and fog, plus falling leaves and blossom
- Trees and grass **sway in the wind**, water glints, and shadows move with the sun
- Buildings redrawn in a **three-quarter view**

### Building

- Buildings bring their own **foundation**; you can also lay foundations yourself (`F`)
- Paths now run **up to each door**, and a yellow sign marks buildings no road reaches
- Lanterns and the new **market stall** and **signpost** must stand on a road or foundation

### Fixed

- Walking animations flickering, more the longer the game ran
- Hats, tools, ears and tails cut off at the edge of sprites
- Hares looking as if they walked on two legs

### Controls

Drag or WASD to pan, wheel to zoom. `1` to `9` pick a building, `R` road, `F` foundation, `C` clear,
`X` remove, `Esc` or right click to put the tool away. Time and weather can be fixed from the top bar.

Weather and time of day are visual only for now. A browser with WebGL is required.

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser. Details are in the included `HOW-TO-RUN.txt`.

## v0.2.0: Building on the grid

You can now shape the village yourself. There is still no economy: building costs nothing yet.

### New

- **Building tool:** place any building on the tile grid, drag out roads in eight directions, clear forest and
  remove things again. Roads fell the trees in their way
- **Roads** have soft, rounded edges and merge into paved squares
- **Walking follows the land:** nobody crosses water or steep rock, forest slows people down, and mammoths and
  boar stay out of deep woods
- **Mountain passes** cut through the ranges
- **People have routines:** woodcutters walk to trees, fishers to the shore, smiths to the smithy
- **Fish** swim as shadows and leap with splashes and ripples
- **Smoother camera:** gliding pan and zoom towards the cursor, WASD or arrow keys, soft season changes

### Fixed

- Boxes appearing around creatures near trees
- Shorelines drawn across river mouths and where lakes meet the sea
- Rocks and grass growing on frozen water; trees and rocks on mountains
- Straight edges in the ground colours

### Controls

Drag or WASD to pan, wheel to zoom. `1` to `9` pick a building, `R` road, `C` clear, `X` remove, `Esc` or right
click to put the tool away.

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser. Details are in the included `HOW-TO-RUN.txt`.

## v0.1.0: Style lab

First playable look at CiV. This is a style lab: you can explore the world and judge the art and sound, but
there is no game simulation yet.

- Infinite world from a seed, with smooth terrain, rivers, lakes, forests and mountain ranges
- Four seasons, and a chaos slider that tears rifts into the land
- Cozy pixel art buildings, animated citizens and wildlife
- Procedural sound effects, adaptive music and ambience
- HUD and interface mock-ups

### How to run (no internet needed)

Download the archive for your system below, extract it and start `civ` (`civ.exe` on Windows). The game opens
in your web browser. Details are in the included `HOW-TO-RUN.txt`.
