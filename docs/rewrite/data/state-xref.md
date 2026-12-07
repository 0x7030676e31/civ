# Who touches what

Generated from the TypeScript type checker. A **write** is an assignment, `++`, or a call such as
`push` or `set` on the field or something inside it. A change made by calling a method on the owner
(for example `villager.assign()`) shows under the owner's own module, not the caller's. The last
column counts renderer and interface modules that read it.

| State | Written by | Also read by (rules) | Views |
|---|---|---|---|
| `Beasts.due` | settlement/beasts, settlement/world | - |  |
| `Beasts.growths` | settlement/beasts, settlement/showcase, settlement/world | settlement/work | 2 |
| `Beasts.left` | settlement/beasts | - |  |
| `Beasts.roved` | settlement/beasts | - |  |
| `Beasts.scarring` | settlement/beasts | - |  |
| `Beasts.seen` | settlement/beasts, settlement/world | - |  |
| `Beasts.wait` | settlement/beasts | - |  |
| `Building.crop` | chaos/events, chaos/outbreaks, settlement/beasts, settlement/settlement, settlement/showcase, settlement/work, settlement/world | - | 1 |
| `Building.dark` | settlement/flux, settlement/showcase | game/buildingInfo | 3 |
| `Building.decay` | settlement/daily, settlement/showcase | game/buildingInfo, settlement/settlement | 2 |
| `Building.facing` | settlement/settlement | - | 3 |
| `Building.fire` | chaos/chaos, settlement/showcase | chaos/events, chaos/heat, settlement/work | 1 |
| `Building.id` | - | chaos/chaos, game/buildingInfo, settlement/flux, settlement/people, settlement/settlement, settlement/work, settlement/world | 3 |
| `Building.infused` | settlement/flux, settlement/showcase | game/buildingInfo, settlement/districts, settlement/settlement | 2 |
| `Building.level` | settlement/world | game/buildingInfo, settlement/districts |  |
| `Building.look` | settlement/showcase | - | 1 |
| `Building.razing` | settlement/showcase, settlement/world | game/buildingInfo, settlement/flux, settlement/settlement, settlement/work | 2 |
| `Building.site` | settlement/settlement, settlement/showcase, settlement/work, settlement/world | chaos/events, game/buildingInfo, game/score, settlement/beasts, settlement/daily | 4 |
| `Building.stage` | settlement/showcase, settlement/world | game/buildingInfo |  |
| `Building.stilled` | chaos/outbreaks, settlement/beasts, settlement/daily, settlement/showcase | game/buildingInfo, settlement/settlement | 1 |
| `Building.store` | settlement/postcard, settlement/showcase, settlement/village, settlement/world | chaos/outbreaks, game/buildingInfo, settlement/work | 1 |
| `Building.taint` | settlement/flux | game/buildingInfo |  |
| `Building.type` | - | chaos/events, chaos/finale, chaos/heat, chaos/outbreaks, chaos/pressure, game/buildingInfo, game/codex, game/score, game/snapshot, settlement/beasts, settlement/daily, settlement/districts, settlement/flux, settlement/people, settlement/settlement, settlement/village, settlement/work, settlement/world | 4 |
| `Building.woken` | settlement/flux, settlement/showcase | game/buildingInfo, settlement/settlement | 2 |
| `Chaos.burning` | chaos/chaos, settlement/showcase | chaos/pressure, settlement/work | 2 |
| `Chaos.clock` | chaos/chaos, chaos/finale | game/snapshot |  |
| `Chaos.cooldowns` | chaos/chaos | - |  |
| `Chaos.heat` | - | chaos/chaos, chaos/events, chaos/outbreaks, settlement/work | 2 |
| `Chaos.level` | chaos/chaos | chaos/events, chaos/finale, chaos/outbreaks, game/snapshot, settlement/beasts, settlement/daily, settlement/flux, settlement/work, settlement/world | 2 |
| `Chaos.nextOutbreak` | chaos/chaos | - |  |
| `Chaos.nextTrouble` | chaos/chaos | - |  |
| `Chaos.nextVisit` | chaos/chaos | - |  |
| `Chaos.outbreaks` | - | chaos/chaos, chaos/finale, chaos/heat, chaos/pressure, game/codex, settlement/beasts, settlement/daily, settlement/flux, settlement/people, settlement/showcase, settlement/work, settlement/world | 5 |
| `Chaos.pressure` | chaos/chaos | game/snapshot |  |
| `Chaos.push` | chaos/chaos | game/snapshot |  |
| `Chaos.residue` | chaos/chaos | - |  |
| `Chaos.sinceHeat` | chaos/chaos | - |  |
| `Chaos.surgeAt` | chaos/chaos | - |  |
| `Chaos.surgeTold` | chaos/chaos | - |  |
| `Creature.age` | settlement/wildlife | - |  |
| `Creature.bound` | settlement/beasts | settlement/wildlife |  |
| `Creature.breed` | settlement/beasts, settlement/wildlife | game/codex, game/snapshot, settlement/work | 1 |
| `Creature.carcass` | settlement/wildlife, settlement/work | - | 1 |
| `Creature.deadUntil` | settlement/wildlife | chaos/events, settlement/daily | 1 |
| `Creature.fleeing` | settlement/wildlife | - |  |
| `Creature.home` | - | settlement/wildlife |  |
| `Creature.id` | - | game/snapshot, settlement/beasts, settlement/people, settlement/work, settlement/world | 2 |
| `Creature.leader` | settlement/wildlife | - |  |
| `Creature.lifespan` | settlement/wildlife | - |  |
| `Creature.marked` | settlement/wildlife | settlement/beasts, settlement/flux, settlement/work | 1 |
| `Creature.phase` | - | settlement/wildlife |  |
| `Creature.rest` | settlement/wildlife | - |  |
| `Creature.resting` | settlement/wildlife | - |  |
| `Creature.rng` | - | settlement/wildlife |  |
| `Creature.since` | settlement/beasts, settlement/wildlife | - |  |
| `Creature.spared` | settlement/beasts, settlement/wildlife, settlement/world | game/snapshot, settlement/work |  |
| `Creature.species` | - | chaos/events, game/snapshot, settlement/beasts, settlement/daily, settlement/flux, settlement/wildlife, settlement/work | 2 |
| `Creature.spent` | settlement/beasts, settlement/wildlife | - |  |
| `Creature.stalked` | settlement/wildlife, settlement/work, settlement/world | settlement/beasts |  |
| `Creature.walker` | settlement/wildlife | settlement/beasts, settlement/people, settlement/work | 4 |
| `Errand.back` | settlement/people, settlement/world | - |  |
| `Errand.crop` | - | settlement/people, settlement/world |  |
| `Errand.faced` | settlement/world | settlement/people |  |
| `Errand.flawless` | settlement/world | - |  |
| `Errand.guard` | - | settlement/people, settlement/world |  |
| `Errand.haul` | settlement/world | settlement/people |  |
| `Errand.site` | - | settlement/people, settlement/world |  |
| `Finale.data` | chaos/finale | settlement/work | 1 |
| `Finale.shelter` | settlement/world | chaos/finale |  |
| `FinaleData.called` | chaos/finale | game/score |  |
| `FinaleData.flowed` | chaos/finale | game/score |  |
| `FinaleData.hearth` | chaos/finale | game/score, game/snapshot, settlement/work | 1 |
| `FinaleData.lived` | chaos/finale | game/score |  |
| `FinaleData.menace` | chaos/finale | game/snapshot |  |
| `FinaleData.muster` | chaos/finale | game/score |  |
| `FinaleData.outcome` | chaos/finale | game/snapshot | 2 |
| `FinaleData.shield` | chaos/finale | game/snapshot |  |
| `FinaleData.spent` | chaos/finale | - |  |
| `FinaleData.stage` | chaos/finale | game/snapshot |  |
| `FinaleData.tally` | chaos/finale | - |  |
| `FinaleData.unrest` | chaos/finale | game/snapshot |  |
| `FinaleData.used` | chaos/finale | - |  |
| `Fog.seen` | settlement/fog | - |  |
| `HeatMap.cells` | chaos/heat | - |  |
| `Outbreaks.bought` | chaos/outbreaks | - |  |
| `Outbreaks.list` | chaos/outbreaks | chaos/chaos, chaos/finale, game/codex, game/snapshot | 2 |
| `Outbreaks.nextId` | chaos/outbreaks | - |  |
| `Outbreaks.stains` | chaos/outbreaks | - | 1 |
| `Settlement.buildings` | settlement/settlement | chaos/chaos, chaos/events, chaos/finale, chaos/heat, chaos/outbreaks, chaos/pressure, game/buildingInfo, game/codex, game/score, settlement/beasts, settlement/daily, settlement/districts, settlement/flux, settlement/people, settlement/showcase, settlement/village, settlement/work, settlement/world | 5 |
| `Settlement.cleared` | settlement/settlement | - |  |
| `Settlement.felled` | settlement/settlement | - |  |
| `Settlement.foundations` | settlement/settlement | chaos/heat, chaos/pressure, game/codex | 1 |
| `Settlement.glades` | settlement/settlement | - |  |
| `Settlement.hidden` | settlement/settlement | - |  |
| `Settlement.listeners` | settlement/settlement | - |  |
| `Settlement.marked` | settlement/settlement | settlement/world | 1 |
| `Settlement.nextId` | settlement/settlement | - |  |
| `Settlement.orders` | settlement/settlement | game/snapshot, settlement/work, settlement/world | 1 |
| `Settlement.plans` | settlement/settlement, settlement/world | game/snapshot, settlement/work | 1 |
| `Settlement.roads` | settlement/settlement | chaos/events, chaos/heat, chaos/outbreaks, chaos/pressure, game/codex, settlement/daily | 1 |
| `Settlement.solid` | - | settlement/settlement |  |
| `Settlement.street` | - | settlement/settlement |  |
| `Settlement.terrain` | - | settlement/navigation, settlement/settlement, settlement/village, settlement/wildlife |  |
| `Villager.activity` | settlement/people | - |  |
| `Villager.adrift` | settlement/people | - |  |
| `Villager.cap` | settlement/people | - |  |
| `Villager.closest` | settlement/people | - |  |
| `Villager.errand` | settlement/people, settlement/world | settlement/beasts |  |
| `Villager.experience` | settlement/people, settlement/world | - |  |
| `Villager.failures` | settlement/people | - |  |
| `Villager.fighting` | settlement/people | chaos/chaos |  |
| `Villager.heading` | settlement/people | - |  |
| `Villager.hurt` | settlement/people | chaos/finale, settlement/beasts, settlement/world | 1 |
| `Villager.id` | - | game/snapshot, settlement/people, settlement/world | 2 |
| `Villager.indoors` | settlement/people | chaos/events, chaos/finale, game/buildingInfo, settlement/beasts, settlement/world | 1 |
| `Villager.job` | settlement/people | chaos/finale, chaos/outbreaks, game/snapshot, settlement/beasts, settlement/daily, settlement/world |  |
| `Villager.load` | settlement/people, settlement/work, settlement/world | settlement/beasts |  |
| `Villager.lost` | settlement/people | - |  |
| `Villager.lured` | settlement/people | settlement/beasts |  |
| `Villager.mission` | settlement/people | chaos/outbreaks, game/snapshot, settlement/beasts, settlement/world |  |
| `Villager.name` | - | chaos/events, game/buildingInfo, game/snapshot, settlement/beasts, settlement/daily, settlement/people, settlement/world |  |
| `Villager.pause` | settlement/people | - |  |
| `Villager.plan` | settlement/people | - |  |
| `Villager.quest` | settlement/people | - |  |
| `Villager.refuge` | settlement/people | - |  |
| `Villager.remaining` | settlement/people | - |  |
| `Villager.rng` | - | settlement/people |  |
| `Villager.seatLift` | settlement/people | - | 1 |
| `Villager.seatOver` | settlement/people | - | 1 |
| `Villager.sitting` | settlement/people | - | 1 |
| `Villager.straggling` | settlement/people | - |  |
| `Villager.sulking` | settlement/people | - |  |
| `Villager.walker` | settlement/people, settlement/postcard, settlement/world | chaos/outbreaks, game/buildingInfo, settlement/beasts, settlement/work | 1 |
| `Villager.working` | settlement/people | chaos/events |  |
| `Wildlife.beasts` | settlement/wildlife | game/codex, game/snapshot, settlement/beasts, settlement/people, settlement/work, settlement/world | 2 |
| `Wildlife.cells` | settlement/wildlife | - |  |
| `Wildlife.creatures` | settlement/wildlife | settlement/beasts, settlement/world |  |
| `Wildlife.gone` | settlement/wildlife | - |  |
| `Wildlife.names` | settlement/wildlife | - |  |
| `Wildlife.remains` | settlement/showcase, settlement/wildlife, settlement/world | - | 1 |
| `Wildlife.rng` | settlement/wildlife | - |  |
| `Wildlife.seed` | - | settlement/wildlife |  |
| `Wildlife.settlement` | - | settlement/wildlife |  |
| `Wildlife.site` | - | settlement/wildlife |  |
| `Wildlife.village` | settlement/wildlife | - |  |
| `World.artifacts` | settlement/world | game/score, game/snapshot |  |
| `World.beasts` | settlement/showcase, settlement/world | chaos/pressure, settlement/work | 3 |
| `World.chaos` | chaos/finale, settlement/showcase | chaos/events, chaos/heat, chaos/outbreaks, chaos/pressure, game/codex, game/snapshot, settlement/beasts, settlement/daily, settlement/flux, settlement/people, settlement/work, settlement/world | 7 |
| `World.claims` | settlement/world | - |  |
| `World.clearingSites` | settlement/world | game/snapshot, settlement/work | 1 |
| `World.codexTimer` | settlement/world | - |  |
| `World.conditions` | settlement/world | chaos/pressure, game/snapshot, settlement/beasts, settlement/daily, settlement/people, settlement/work | 1 |
| `World.crops` | settlement/world | game/buildingInfo |  |
| `World.daily` | settlement/daily | - |  |
| `World.discovered` | settlement/world | game/score |  |
| `World.elapsed` | settlement/world | chaos/chaos, chaos/finale, chaos/outbreaks, game/score, game/snapshot, settlement/beasts, settlement/daily, settlement/flux, settlement/showcase, settlement/work | 3 |
| `World.era` | settlement/postcard, settlement/showcase, settlement/world | chaos/chaos, game/buildingInfo, game/score, game/snapshot, settlement/flux, settlement/people | 1 |
| `World.finale` | settlement/world | chaos/chaos, chaos/outbreaks, game/snapshot, settlement/beasts, settlement/daily, settlement/people, settlement/work | 3 |
| `World.fish` | settlement/world | - | 1 |
| `World.focus` | render/worldRenderer, settlement/world | - |  |
| `World.fog` | - | game/snapshot, settlement/beasts, settlement/people, settlement/postcard, settlement/showcase, settlement/work, settlement/world | 4 |
| `World.forcedSeason` | render/worldRenderer | settlement/world |  |
| `World.fruitless` | settlement/world | - |  |
| `World.gen` | settlement/world | chaos/finale, settlement/current, settlement/seeds | 2 |
| `World.hunger` | settlement/daily, settlement/world | chaos/finale, chaos/pressure, settlement/people |  |
| `World.looks` | settlement/world | - |  |
| `World.looted` | settlement/world | game/snapshot, settlement/beasts | 1 |
| `World.meetings` | settlement/world | game/snapshot |  |
| `World.messages` | settlement/showcase, settlement/world | game/snapshot |  |
| `World.nextMessage` | settlement/world | - |  |
| `World.noticed` | settlement/world | - |  |
| `World.patches` | settlement/world | game/buildingInfo, settlement/people | 1 |
| `World.razedSites` | settlement/world | - |  |
| `World.records` | settlement/postcard | settlement/world |  |
| `World.regions` | settlement/world | - |  |
| `World.rng` | settlement/world | chaos/chaos, chaos/events, chaos/finale, chaos/outbreaks, settlement/beasts, settlement/daily, settlement/flux, settlement/work |  |
| `World.sea` | settlement/world | - | 1 |
| `World.seed` | - | game/score, settlement/seeds, settlement/sites, settlement/world | 3 |
| `World.settlement` | settlement/world | chaos/chaos, chaos/events, chaos/finale, chaos/heat, chaos/outbreaks, game/buildingInfo, game/score, game/snapshot, settlement/beasts, settlement/daily, settlement/districts, settlement/evening, settlement/flux, settlement/people, settlement/seeds, settlement/sites, settlement/travel, settlement/work | 5 |
| `World.shores` | settlement/world | - |  |
| `World.site` | settlement/world | chaos/finale, chaos/outbreaks, chaos/pressure, settlement/beasts, settlement/people, settlement/seeds, settlement/sites, settlement/work | 3 |
| `World.sites` | settlement/world | game/snapshot, settlement/beasts, settlement/people, settlement/work | 2 |
| `World.skirmishes` | settlement/world | - | 1 |
| `World.sky` | render/worldRenderer, settlement/postcard, settlement/world | chaos/chaos, game/snapshot, settlement/daily, settlement/work | 1 |
| `World.start` | settlement/world | - | 1 |
| `World.stock` | chaos/chaos, chaos/finale, chaos/outbreaks, settlement/beasts, settlement/daily, settlement/flux, settlement/work, settlement/world, ui/game/MenuPanel | game/buildingInfo, game/snapshot | 1 |
| `World.surveyColumn` | settlement/world | - |  |
| `World.surveyed` | settlement/world | settlement/work |  |
| `World.terrain` | settlement/world | settlement/beasts, settlement/postcard, settlement/seeds, settlement/sites, settlement/work | 2 |
| `World.tick` | settlement/world | - |  |
| `World.view` | render/worldRenderer, settlement/showcase, settlement/world | - |  |
| `World.villagers` | settlement/world | chaos/chaos, chaos/events, chaos/finale, chaos/outbreaks, chaos/pressure, game/buildingInfo, game/score, game/snapshot, settlement/beasts, settlement/daily, settlement/people, settlement/postcard | 2 |
| `World.wildlife` | settlement/showcase, settlement/world | chaos/pressure, game/codex, game/snapshot, settlement/beasts, settlement/flux, settlement/people, settlement/work | 4 |
