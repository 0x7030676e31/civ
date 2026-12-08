//! The chaos level.

use civ_content::{band::Band, building::BuildingKind, job::Job};
use civ_sim::{Blocked, Command, Sim, calendar::DAY_SECONDS, chaos::Deed};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

fn named(forces: &[civ_sim::chaos::Force], name: &str) -> f64 {
    forces
        .iter()
        .find(|force| force.name == name)
        .map_or(0.0, |force| force.value)
}

#[test]
fn a_new_camp_is_in_the_flow_where_knowledge_comes() {
    let mut sim = Sim::new("civ");

    assert_eq!(sim.band(), Band::Flow, "at {}", sim.chaos.level);
    run(&mut sim, DAY_SECONDS);
    assert!(sim.stock.knowledge > 3.0);
    assert!(sim.chaos.clock > 4.0 && sim.chaos.clock < 9.0);
}

#[test]
fn people_stir_it_and_a_campfire_and_wardens_calm_it() {
    let mut sim = Sim::new("civ");
    let pressure = sim.pressure();

    assert!((named(&pressure.sources, "People") - 8.0).abs() < 1e-9);
    assert!((named(&pressure.sinks, BuildingKind::Campfire.def().name) - 3.0).abs() < 1e-9);

    sim.people[0].job = Job::Warden;
    assert!((sim.pressure().target - (pressure.target - 4.5)).abs() < 1e-9);
}

#[test]
fn benches_add_nothing_to_it() {
    let mut sim = Sim::new("civ");
    let with = sim.pressure().target;
    let seats: Vec<u32> = sim
        .grid
        .buildings
        .values()
        .filter(|building| building.kind == BuildingKind::LogSeat)
        .map(|building| building.id)
        .collect();

    for id in seats {
        sim.grid.buildings.remove(&id);
    }

    assert!((sim.pressure().target - with).abs() < 1e-9);
}

#[test]
fn hunger_and_a_lack_of_beds_drive_it_up() {
    let mut sim = Sim::new("civ");
    let calm = sim.pressure().target;

    sim.hunger = 1.0;
    assert!(sim.pressure().target >= calm + 29.0);
}

#[test]
fn a_deed_moves_it_once_a_day_and_costs_food() {
    let mut sim = Sim::new("civ");
    let (level, food) = (sim.chaos.level, sim.stock.food());
    let misrule = Command::Deed(Deed::Misrule);

    sim.apply(misrule).expect("there is food");
    assert!(sim.chaos.level > level + 9.0);
    assert!((food - sim.stock.food() - 15.0).abs() < 1e-6);
    assert!((sim.stock.flux - 3.0).abs() < 1e-9);
    assert_eq!(sim.check(&misrule), Err(Blocked::DoneToday));

    run(&mut sim, DAY_SECONDS);
    assert_eq!(sim.check(&misrule), Ok(()));
}

#[test]
fn a_save_from_before_chaos_still_loads() {
    let sim = Sim::new("civ");
    let mut old: serde_json::Value = serde_json::from_str(&sim.save()).expect("a save is JSON");
    let state = old["state"].as_object_mut().expect("a state");

    state.remove("chaos");
    state["stock"]
        .as_object_mut()
        .expect("a stock")
        .remove("knowledge");

    let loaded = Sim::load(&old.to_string()).expect("it still loads");

    assert!((loaded.chaos.level - sim.chaos.level).abs() < 1e-9);
}
