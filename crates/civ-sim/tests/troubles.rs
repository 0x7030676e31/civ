//! Fire, sudden troubles, surges and the heat of districts.

use civ_content::{building::BuildingKind, job::Job};
use civ_sim::{Sim, calendar::DAY_SECONDS, troubles::Trouble};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

fn told(sim: &Sim, words: &str) -> bool {
    sim.news.iter().any(|news| news.text.contains(words))
}

fn first(sim: &Sim, kind: BuildingKind) -> u32 {
    sim.grid
        .buildings
        .values()
        .find(|building| building.kind == kind)
        .expect("the camp has one")
        .id
}

fn everybody(sim: &mut Sim, job: Job) {
    for villager in &mut sim.people {
        villager.job = job;
    }
}

#[test]
fn an_untended_fire_takes_the_building() {
    let mut sim = Sim::new("civ");
    let tent = first(&sim, BuildingKind::HideTent);

    everybody(&mut sim, Job::Forager);
    sim.ignite(tent);
    run(&mut sim, 150.0);

    assert!(!sim.grid.buildings.contains_key(&tent));
}

#[test]
fn wardens_put_a_fire_out() {
    let mut sim = Sim::new("civ");
    let tent = first(&sim, BuildingKind::HideTent);

    everybody(&mut sim, Job::Warden);
    sim.ignite(tent);
    run(&mut sim, 90.0);

    let building = sim.grid.buildings.get(&tent).expect("it still stands");

    assert!(building.fire.is_none());
}

#[test]
fn a_fire_stirs_chaos_and_warms_its_district() {
    let mut sim = Sim::new("civ");
    let tent = first(&sim, BuildingKind::HideTent);
    let area = sim.grid.buildings[&tent].area;
    let at = civ_sim::Tile::new(area.x, area.y);

    run(&mut sim, 3.0);

    let (calm, cool) = (sim.pressure().target, sim.heat.at(at));

    sim.ignite(tent);
    run(&mut sim, 2.1);

    assert!(sim.pressure().target > calm + 6.0);
    assert!(sim.heat.at(at) > cool + 0.5);
}

#[test]
fn nothing_strikes_while_there_is_grace() {
    let mut sim = Sim::new("civ");

    sim.stock.berries = 500.0;

    let people = sim.people.len();

    for _ in 0..24 {
        run(&mut sim, DAY_SECONDS / 8.0);
        sim.chaos.level = 90.0;
        assert!(sim.burning().next().is_none());
        assert!(sim.surge_in().is_none());
    }

    assert!(sim.people.len() >= people);
}

#[test]
fn a_surge_is_told_of_and_then_breaks() {
    let mut sim = Sim::new("civ");

    sim.stock.berries = 2000.0;
    sim.stock.wood = 500.0;
    sim.elapsed = 3.0 * DAY_SECONDS;
    run(&mut sim, DAY_SECONDS * 1.2);

    let left = sim.surge_in().expect("it has been told of");

    assert!(told(&sim, "A surge of chaos is coming") || left < DAY_SECONDS * 0.3);
    run(&mut sim, left + 1.0);
    assert!(told(&sim, "The surge breaks"));
    assert!(sim.surge_in().is_none());
}

#[test]
fn a_quarrel_keeps_two_from_work() {
    let mut sim = Sim::new("civ");

    run(&mut sim, 5.0);
    assert!(sim.strike(Trouble::Quarrel));
    assert_eq!(
        sim.people
            .iter()
            .filter(|villager| villager.sulking > 0.0)
            .count(),
        2
    );
    run(&mut sim, 91.0);
    assert!(sim.people.iter().all(|villager| villager.sulking <= 0.0));
}

#[test]
fn blight_withers_a_field_and_rot_takes_food() {
    let mut sim = Sim::new("civ");
    let food = sim.stock.food();

    assert!(sim.strike(Trouble::Blight));
    assert!(sim.strike(Trouble::Rot));
    assert!(sim.stock.food() < food - 8.0);
}

#[test]
fn a_burning_camp_survives_saving_and_loading() {
    let mut sim = Sim::new("civ");
    let tent = first(&sim, BuildingKind::HideTent);

    everybody(&mut sim, Job::Warden);
    sim.ignite(tent);
    run(&mut sim, 5.0);

    let mut loaded = Sim::load(&sim.save()).expect("it loads");

    assert_eq!(loaded.grid.buildings[&tent].fire, sim.grid.buildings[&tent].fire);
    run(&mut loaded, 90.0);
    assert!(loaded.grid.buildings[&tent].fire.is_none());
}
