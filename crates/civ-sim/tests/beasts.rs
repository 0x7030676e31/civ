//! Marked animals and the great beasts.

use civ_content::{breed::Breed, building::BuildingKind, job::Job};
use civ_sim::{
    Blocked, Command, Sim, Tile, beasts::GrowthKind, calendar::DAY_SECONDS, troubles::Trouble, wildlife::Life,
};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

fn told(sim: &Sim, words: &str) -> bool {
    sim.news.iter().any(|news| news.text.contains(words))
}

fn everybody(sim: &mut Sim, job: Job) {
    for villager in &mut sim.people {
        villager.job = job;
    }
}

/// A great beast just north of the camp.
fn bring(sim: &mut Sim, breed: Breed) -> u32 {
    let at = sim.site.moved(0, -7);

    sim.arrive(breed, Some(at)).expect("it comes")
}

fn away(sim: &Sim, id: u32) -> Tile {
    sim.beast(id).expect("it is about").0.walker.tile()
}

#[test]
fn an_animal_turns_within_a_few_days_and_nothing_is_said_of_it() {
    let mut sim = Sim::new("civ");

    sim.stock.berries = 2000.0;
    sim.elapsed = DAY_SECONDS * 3.2;
    run(&mut sim, 3.0);

    assert_eq!(sim.marked().count(), 1);
    assert!(
        !sim.news
            .iter()
            .any(|news| news.text.contains("marked") || news.text.contains("not right"))
    );
    assert!(sim.pressure().sources.iter().any(|f| f.name == "Marked beasts"));
}

#[test]
fn the_old_oak_steadies_the_village_and_is_left_alone() {
    let mut sim = Sim::new("civ");

    everybody(&mut sim, Job::Hunter);

    let oak = bring(&mut sim, Breed::OldOak);

    run(&mut sim, 60.0);

    assert!(sim.beast(oak).is_some_and(|(_, mark)| mark.spared));
    assert!(sim.pressure().sinks.iter().any(|f| f.name == "The old oak"));
}

#[test]
fn hunters_bring_down_a_beast_set_on_and_carry_its_flux_home() {
    let mut sim = Sim::new("civ");

    everybody(&mut sim, Job::Idle);
    sim.people[0].job = Job::Hunter;
    sim.stock.flux = 0.0;

    let stag = bring(&mut sim, Breed::BurningStag);

    run(&mut sim, 120.0);

    assert!(sim.beast(stag).is_none(), "still at {:?}", away(&sim, stag));
    assert!(sim.stock.flux >= 3.0, "{}", sim.stock.flux);
    // Stripped of what it had, it is bones.
    assert!(
        sim.wild
            .animals
            .iter()
            .any(|a| a.id == stag && matches!(a.life, Life::Bones { .. }))
    );
}

#[test]
fn a_spared_beast_is_not_hunted_until_told_otherwise() {
    let mut sim = Sim::new("civ");

    everybody(&mut sim, Job::Warden);

    let stag = bring(&mut sim, Breed::LanternStag);

    run(&mut sim, 60.0);
    assert!(sim.beast(stag).is_some());

    sim.apply(Command::Spare {
        id: stag,
        spared: false,
    })
    .expect("it is there");
    run(&mut sim, 120.0);

    assert!(sim.beast(stag).is_none());
    assert_eq!(
        sim.check(&Command::Spare {
            id: stag,
            spared: true
        }),
        Err(Blocked::NothingThere)
    );
}

#[test]
fn great_beasts_leave_things_that_are_gathered() {
    let mut sim = Sim::new("civ");

    everybody(&mut sim, Job::Forager);

    let at = sim.site.moved(5, 5);

    sim.stock.flux = 0.0;
    sim.stock.berries = 0.0;
    sim.sprout(GrowthKind::Fruit, at);
    run(&mut sim, 60.0);

    assert!(sim.beasts.growths.iter().all(|growth| growth.tile != at));
    assert!(sim.stock.flux >= 1.0);
}

#[test]
fn a_sprung_pine_is_felled_for_wood() {
    let mut sim = Sim::new("civ");

    everybody(&mut sim, Job::Woodcutter);

    let at = sim.site.moved(6, 5);

    sim.sprout(GrowthKind::Pine, at);
    sim.apply(Command::Mark { tile: at })
        .expect("a pine can be asked down");
    run(&mut sim, 90.0);

    assert!(sim.beasts.growths.iter().all(|growth| growth.tile != at));
}

#[test]
fn the_mossback_overgrows_what_it_brushes_once_grace_is_over() {
    let mut sim = Sim::new("civ");

    sim.elapsed = DAY_SECONDS * 3.0;
    sim.stock.berries = 2000.0;

    let tent = sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::HideTent)
        .expect("the camp has tents")
        .area;
    let id = sim
        .arrive(Breed::Mossback, Some(Tile::new(tent.x - 1, tent.y)))
        .expect("it comes");

    run(&mut sim, 1.0);

    assert!(sim.beast(id).is_some());
    assert!(told(&sim, "overgrown"), "{:?}", sim.news);
}

#[test]
fn wolves_maul_only_where_there_are_wolves() {
    let mut sim = Sim::new("civ");

    sim.wild.animals.clear();

    assert!(!sim.strike(Trouble::Mauling));
}
