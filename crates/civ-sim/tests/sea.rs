//! Fish, whales and sharks.

use civ_sim::{Sim, Tile, sea::Swimmer, walker::tile_of};

/// A founding with water enough for big swimmers about it.
fn coast() -> Sim {
    ["civ", "shore", "tide", "reef", "harbour", "cove"]
        .into_iter()
        .map(Sim::new)
        .find(|sim| sim.sea.life.iter().any(|s| s.kind == Swimmer::Shark))
        .expect("one of these seeds has a sea")
}

#[test]
fn what_swims_stays_in_the_water() {
    let mut sim = coast();

    for _ in 0..4000 {
        sim.step();
    }

    for swimmer in sim.sea.life.iter().filter(|s| s.up.is_none()) {
        assert!(
            sim.terrain.at(tile_of(swimmer.x, swimmer.y)).water,
            "{:?} is aground",
            swimmer.kind
        );
    }
}

#[test]
fn a_shark_keeps_people_off_the_water_near_it() {
    let sim = coast();
    let shark = sim
        .sea
        .life
        .iter()
        .find(|s| s.kind == Swimmer::Shark)
        .expect("there is one");
    let at = tile_of(shark.x, shark.y);

    assert!(sim.sea.shark_near(at));
    assert!(!sim.sea.shark_near(Tile::new(at.x + 900, at.y)));
}
