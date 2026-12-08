//! Chaos broken out in places, and what can be done about it.

use civ_content::job::Job;
use civ_sim::{Blocked, Command, Dealing, Sim, calendar::DAY_SECONDS, rifts::RiftKind};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

fn leak(sim: &mut Sim) -> u32 {
    let at = sim.site.moved(9, 4);

    sim.break_out(RiftKind::Leak, Some(at)).expect("it breaks out")
}

fn deal(sim: &mut Sim, id: u32, dealing: Dealing) -> Result<(), Blocked> {
    sim.apply(Command::Rift { id, dealing })
}

#[test]
fn an_untended_rift_ripens_and_a_leak_tears_a_second() {
    let mut sim = Sim::new("civ");

    sim.stock.berries = 900.0;
    sim.elapsed = 3.0 * DAY_SECONDS;

    let id = leak(&mut sim);

    run(&mut sim, DAY_SECONDS * 1.4);
    assert!(sim.rift(id).is_none_or(|rift| rift.strength >= 1.0));
    assert!(
        sim.chaos
            .rifts
            .list
            .iter()
            .filter(|rift| rift.kind == RiftKind::Leak)
            .count()
            >= 2
    );
}

#[test]
fn those_sent_contain_it_and_bring_something_back() {
    let mut sim = Sim::new("civ");

    for villager in &mut sim.people {
        villager.job = Job::Warden;
    }

    let id = leak(&mut sim);

    for _ in 0..3 {
        deal(&mut sim, id, Dealing::Send).expect("wardens are free");
    }

    assert_eq!(sim.sent_to(id), 3);
    run(&mut sim, 100.0);
    assert!(sim.rift(id).is_none(), "{:?}", sim.rift(id));
    assert!(sim.stock.flux >= 3.0);
    assert!(sim.people.iter().all(|villager| villager.mission.is_none()));
    assert_eq!(sim.chaos.rifts.stains.len(), 1);
}

#[test]
fn only_some_can_be_sent_and_they_can_be_called_back() {
    let mut sim = Sim::new("civ");
    let id = leak(&mut sim);

    assert_eq!(deal(&mut sim, id, Dealing::Send), Err(Blocked::Nobody));
    assert_eq!(deal(&mut sim, id, Dealing::Recall), Err(Blocked::Nobody));
    sim.people[0].job = Job::Idle;
    deal(&mut sim, id, Dealing::Send).expect("the unassigned can go");
    deal(&mut sim, id, Dealing::Recall).expect("and come back");
    assert_eq!(sim.sent_to(id), 0);
}

#[test]
fn paying_ends_it_and_the_next_costs_more() {
    let mut sim = Sim::new("civ");

    sim.stock.stone = 100.0;

    let first = leak(&mut sim);
    let price = sim.price_of(sim.rift(first).expect("it is there"));

    assert_eq!(price, (0, 15, 0));
    deal(&mut sim, first, Dealing::Pay).expect("there is stone");
    assert!(sim.rift(first).is_none());
    assert!((sim.stock.stone - 85.0).abs() < 1e-9);

    let second = leak(&mut sim);

    assert!(sim.price_of(sim.rift(second).expect("it is there")).1 > 15);
    sim.stock.stone = 0.0;
    assert_eq!(deal(&mut sim, second, Dealing::Pay), Err(Blocked::CannotAfford));
}

#[test]
fn strangers_are_taken_in_or_sent_away() {
    let mut sim = Sim::new("civ");
    let people = sim.people.len();
    let id = sim.break_out(RiftKind::Strangers, None).expect("they come");

    assert_eq!(deal(&mut sim, id, Dealing::Send), Err(Blocked::NothingThere));
    deal(&mut sim, id, Dealing::Pay).expect("there is food");
    assert_eq!(sim.people.len(), people + 2);

    let others = sim.break_out(RiftKind::Strangers, None).expect("more come");

    deal(&mut sim, others, Dealing::Dismiss).expect("and go");
    assert_eq!(sim.people.len(), people + 2);
}

#[test]
fn a_silence_puts_buildings_out_of_use() {
    let mut sim = Sim::new("civ");
    let home = sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind.beds() > 0)
        .expect("a home")
        .area;
    let beds = sim.beds();

    sim.elapsed = 3.0 * DAY_SECONDS;
    sim.break_out(RiftKind::Silence, Some(civ_sim::Tile::new(home.x, home.y)));
    run(&mut sim, 1.0);
    assert!(sim.beds() < beds);
}

#[test]
fn rifts_survive_saving_and_loading() {
    let mut sim = Sim::new("civ");

    sim.people[0].job = Job::Priest;

    let id = leak(&mut sim);

    deal(&mut sim, id, Dealing::Send).expect("a priest");
    run(&mut sim, 5.0);

    let loaded = Sim::load(&sim.save()).expect("it loads");

    assert_eq!(loaded.chaos.rifts, sim.chaos.rifts);
    assert_eq!(loaded.sent_to(id), 1);
}
