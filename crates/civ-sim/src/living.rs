//! What every day asks of a settlement: room for its goods, food eaten and spoiled, crops grown, firewood in
//! winter, and newcomers when there is plenty.

use civ_content::{building::BuildingKind, job::Job, season::Season};

use crate::{
    Sim, Tile,
    calendar::{self, DAY_SECONDS},
    goods::Good,
    people,
    rifts::{Rift, RiftKind},
    sky,
};

/// Room by the campfire for each sort of goods, in a storehouse's place, and added by woodpiles and
/// granaries.
const CAMP_PILE: f64 = 40.0;
const STORE_PLACE: f64 = 120.0;
const WOODPILE_ROOM: f64 = 40.0;
const GRANARY_ROOM: f64 = 50.0;
/// Food value one person eats in a day, and the share each of up to three granaries saves.
const APPETITE: f64 = 4.0;
const GRANARY_SAVES: f64 = 0.06;
/// Share of all food that rots in a day, and of whatever has no room: food, and materials.
const ROT: f64 = 0.025;
const GRANARY_KEEPS: f64 = 0.15;
const SPOIL_FOOD: f64 = 0.4;
const SPOIL_MATERIALS: f64 = 0.15;
/// Wood a person burns in a winter day, and how long without it before somebody is bitten, in days.
const FIREWOOD: f64 = 1.2;
const COLD_BITE: f64 = 0.16;
/// Growth of a field in a day of each season, and the loads of a ripe one.
const GROWTH: [f64; 4] = [0.5, 0.65, 0.4, 0.0];
const LOADS: u8 = 4;
/// How much rain speeds growth, how fast a storm sets it back, and how often one washes a road, in seconds.
const RAINED: f64 = 1.5;
const BATTERED: f64 = 0.4;
const WASHOUT_EVERY: f64 = 100.0;
/// Food the wolves make off with.
const RAIDED: f64 = 8.0;
/// Newcomers turn up at these hours, at most this many.
const ARRIVAL_HOURS: [f64; 2] = [6.0, 13.0];
const NEWCOMERS: usize = 2;

impl Sim {
    /// Buildings of a kind that stand and are in use.
    fn standing(&self, kind: BuildingKind) -> impl Iterator<Item = &crate::grid::Building> {
        self.grid
            .buildings
            .values()
            .filter(move |building| building.kind == kind && building.works(self.elapsed))
    }

    /// How much of a good can be kept without spoiling.
    pub fn room(&self, good: Good) -> f64 {
        let mut room = if self.standing(BuildingKind::Campfire).next().is_some() {
            CAMP_PILE
        } else {
            0.0
        };
        let of = |kind| self.grid.strength(kind, usize::MAX, self.elapsed);

        match good {
            Good::Wood => room += of(BuildingKind::Woodpile) * WOODPILE_ROOM,
            // A storehouse's place is set to wheat until its goods can be chosen.
            Good::Wheat => {
                room += of(BuildingKind::Storehouse) * STORE_PLACE;
                room += of(BuildingKind::Granary) * GRANARY_ROOM;
            }
            Good::Stone | Good::Berries | Good::Fish | Good::Meat | Good::Flux => {}
        }

        room
    }

    /// What a kind of building keeps from spoiling, in words.
    pub fn keeps(kind: BuildingKind) -> Option<&'static str> {
        match kind {
            BuildingKind::Campfire => Some("40 of each good"),
            BuildingKind::Storehouse => Some("120 wheat"),
            BuildingKind::Woodpile => Some("40 wood"),
            BuildingKind::Granary => Some("50 wheat, and less is eaten"),
            _ => None,
        }
    }

    /// Seconds until a field is ripe at this season's pace, if it is growing.
    pub fn crop_ready_in(&self, id: u32) -> Option<f64> {
        let building = self.grid.buildings.get(&id)?;
        let crop = building.crop.filter(|crop| crop.loads == 0)?;
        let rate = GROWTH[self.season() as usize] * building.worth(self.elapsed);

        (rate > 0.0).then(|| (1.0 - crop.growth) / rate * DAY_SECONDS)
    }

    fn granaries(&self) -> f64 {
        self.grid.strength(BuildingKind::Granary, 3, self.elapsed)
    }

    /// Food value eaten in a day.
    pub fn appetite(&self) -> f64 {
        self.people.len() as f64 * APPETITE * (1.0 - self.granaries() * GRANARY_SAVES)
    }

    pub(crate) fn in_grace(&self) -> bool {
        calendar::grace_days_left(self.elapsed) > 0
    }

    fn eat(&mut self, days: f64) {
        let needed = self.appetite() * days;
        let missed = needed - self.stock.lose_food(needed);

        if needed > 0.0 && missed > needed * 0.01 {
            self.hunger += days * (missed / needed);
        } else {
            self.hunger = (self.hunger - days * 2.0).max(0.0);
        }

        // Said once a day at most, however often the stores run dry and fill again.
        if self.hunger > 0.08 && self.elapsed >= self.told_hunger + DAY_SECONDS {
            self.told_hunger = self.elapsed;

            if self.in_grace() {
                self.tell(
                    "The food has run out. Nobody leaves yet, but act soon.".to_owned(),
                    true,
                );
            } else {
                self.tell("The food has run out!".to_owned(), true);
            }
        }

        if self.in_grace() {
            // Hunger is never banked up against the day the grace ends.
            self.hunger = self.hunger.min(0.5);
        } else if self.hunger > 1.0 && !self.people.is_empty() {
            let leaver = self
                .people
                .iter()
                .position(|villager| villager.job == Job::Idle)
                .unwrap_or_else(|| self.rng.int(0, self.people.len() as i64 - 1) as usize);

            self.hunger -= 0.5;

            let name = self.people[leaver].name;

            self.remove_person(leaver);
            self.tell(format!("{name} has left: there was nothing to eat."), true);
        }
    }

    /// Winter burns wood; without it people are bitten by the cold.
    fn warm(&mut self, days: f64) {
        if self.season() != Season::Winter || self.in_grace() {
            return;
        }

        let burned = self.people.len() as f64 * FIREWOOD * days;

        if self.stock.wood >= burned {
            self.stock.wood -= burned;
            self.chilled = 0.0;

            return;
        }

        self.stock.wood = 0.0;
        self.chilled += days;

        if self.chilled >= COLD_BITE && !self.people.is_empty() {
            self.chilled = 0.0;
            let bitten = self.rng.int(0, self.people.len() as i64 - 1) as usize;

            self.injure(bitten, "was bitten by the cold");
        }
    }

    /// Whatever has no room lies outside and is slowly lost; food rots a little wherever it is.
    fn spoil(&mut self, days: f64) {
        if self.in_grace() {
            return;
        }

        let keeping = 1.0 - self.granaries() * GRANARY_KEEPS;

        for good in Good::FOODS {
            *self.stock.of_mut(good) *= 1.0 - ROT * keeping * days;
        }

        for good in Good::ALL {
            let over = self.stock.of(good) - self.room(good);

            if over > 0.0 {
                let rate = if good.nourishment() > 0.0 {
                    SPOIL_FOOD
                } else {
                    SPOIL_MATERIALS
                };

                *self.stock.of_mut(good) -= over * (rate * days).min(1.0);
            }
        }
    }

    /// Storms wash out paths: gravel holds half the time, stone always.
    fn wash_roads(&mut self, seconds: f64) {
        if !self.sky.is_storm() || self.in_grace() || self.grid.roads.is_empty() {
            return;
        }

        if !self.rng.chance(seconds / WASHOUT_EVERY) {
            return;
        }

        let index = self.rng.int(0, self.grid.roads.len() as i64 - 1) as usize;

        if let Some((&tile, &grade)) = self.grid.roads.iter().nth(index)
            && grade < 3
            && (grade == 1 || !self.rng.chance(0.5))
        {
            self.grid.roads.remove(&tile);
            self.grid.forget();
            self.tell("The storm washed out a stretch of road.".to_owned(), true);
        }
    }

    fn grow_crops(&mut self, days: f64) {
        // A storm batters what stands in the fields.
        let battered = self.sky.is_storm() && !self.in_grace();
        let season = GROWTH[self.season() as usize];
        let rained = if self.sky.is_wet() { RAINED } else { 1.0 };
        // Time runs on inside an anchored pocket, whatever the season outside.
        let hastened: Vec<Rift> = self
            .anchored()
            .filter(|rift| rift.kind == RiftKind::TimePocket)
            .cloned()
            .collect();

        let now = self.elapsed;
        // Rot and frost reach what grows near them.
        let spoilt: Vec<(Rift, f64)> = self
            .loose()
            .filter_map(|rift| match rift.kind {
                RiftKind::Blight => Some((rift.clone(), -0.4)),
                RiftKind::TimePocket => Some((rift.clone(), -0.3)),
                _ => None,
            })
            .collect();

        for building in self.grid.buildings.values_mut() {
            if !building.works(now) {
                continue;
            }

            let heart = Tile::new(building.area.x + 1, building.area.y);
            let worth = building.worth(now);

            if let Some(crop) = &mut building.crop
                && crop.loads == 0
            {
                let warmth = if hastened.iter().any(|rift| rift.covers(heart)) {
                    season.max(0.5) * 3.0
                } else {
                    season
                };
                let spoiling = spoilt
                    .iter()
                    .find(|(rift, _)| rift.covers(heart))
                    .map(|&(_, spoiling)| spoiling);
                let rate = spoiling.unwrap_or(if battered {
                    -BATTERED
                } else {
                    warmth * rained * worth
                });

                crop.growth = (crop.growth + rate * days).max(0.0);

                if crop.growth >= 1.0 {
                    crop.growth = 0.0;
                    crop.loads = LOADS;
                }
            }
        }
    }

    /// With beds and food to spare, newcomers turn up of a morning and again at midday.
    fn welcome(&mut self, before: f64) {
        let (then, now) = (calendar::hour(before), calendar::hour(self.elapsed));

        if !ARRIVAL_HOURS.iter().any(|&at| then < at && now >= at) {
            return;
        }

        for _ in 0..NEWCOMERS {
            // Nobody comes to a place that is falling apart.
            let plenty = self.stock.food() > self.appetite() * 2.0 && self.chaos.level < 85.0;

            if self.people.is_empty() || self.people.len() >= self.beds() as usize || !plenty {
                return;
            }

            let id = self.next_person;
            let newcomer = people::newcomer(id, &self.people, self.site, &mut self.rng);
            let name = newcomer.name;

            self.next_person += 1;
            self.people.push(newcomer);
            self.tell(format!("{name} has come to live here."), false);
        }
    }

    /// Passes the days for the settlement as a whole.
    pub(crate) fn live(&mut self, before: f64) {
        let days = (self.elapsed - before) / DAY_SECONDS;

        self.eat(days);
        self.warm(days);
        self.grow_crops(days);
        self.wash_roads(self.elapsed - before);
        self.spoil(days);
        self.welcome(before);
        self.raid(before);
    }

    /// Wolves come for the stores at nightfall, the likelier the wilder things are. Lanterns and wardens keep
    /// them wary.
    fn raid(&mut self, before: f64) {
        let (_, set) = sky::sun(self.season());
        let nightfall = calendar::hour(before) < set && calendar::hour(self.elapsed) >= set;

        if !nightfall || self.in_grace() || !self.wolves() {
            return;
        }

        let lanterns = self.spread_worth(BuildingKind::Lantern, 8);
        let wardens = self
            .people
            .iter()
            .filter(|villager| villager.job == Job::Warden)
            .count();
        let held = 1.0 + lanterns * 0.25 + wardens as f64 * 0.5;

        if self.rng.chance(self.chaos.level / 130.0 / held) && self.stock.food() > 1.0 {
            self.stock.lose_food(RAIDED);
            self.tell(
                "Wolves raided the stores in the night. Lanterns keep them wary.".to_owned(),
                true,
            );
        }
    }
}
