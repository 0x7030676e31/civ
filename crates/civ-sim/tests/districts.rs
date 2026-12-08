//! Buildings that serve what is about them.

use civ_content::{age::Age, building::BuildingKind, facing::Facing, job::Job};
use civ_sim::{
    Blocked, Command, Sim,
    calendar::DAY_SECONDS,
    districts::{reach, reach_at},
    grid::footprint_at,
};

fn camp() -> Sim {
    let mut sim = Sim::new("civ");

    sim.age = Age::Bronze;
    sim.stock.wood = 400.0;
    sim.stock.stone = 400.0;
    sim.stock.berries = 900.0;

    sim
}

fn place(sim: &mut Sim, kind: BuildingKind) -> u32 {
    for out in 3..16 {
        for dy in -out..=out {
            for dx in -out..=out {
                let area = footprint_at(kind, sim.site.moved(dx, dy), Facing::South);
                let command = Command::Place {
                    kind,
                    area,
                    facing: Facing::South,
                };

                if sim.apply(command).is_ok() {
                    return sim.grid.buildings.keys().copied().max().expect("just placed");
                }
            }
        }
    }

    panic!("no room for a {}", kind.def().name);
}

fn put(sim: &mut Sim, kind: BuildingKind) -> u32 {
    let id = place(sim, kind);

    sim.grid.buildings.get_mut(&id).expect("just placed").site = None;

    id
}

#[test]
fn a_service_reaches_farther_widened_and_fed() {
    let mut sim = camp();
    let smithy = put(&mut sim, BuildingKind::Smithy);
    let building = sim.grid.buildings.get_mut(&smithy).expect("it stands");

    assert!((reach(building).expect("it serves") - 16.0).abs() < 1e-9);
    assert!((reach_at(building, 3).expect("it serves") - 16.0 * 1.8).abs() < 1e-9);

    building.infused = true;

    assert!((reach(building).expect("it serves") - 16.0 * 1.3).abs() < 1e-9);
}

#[test]
fn a_lantern_among_the_buildings_is_worth_more_than_one_out_in_the_wild() {
    let mut sim = camp();
    let calm = |sim: &Sim| {
        sim.pressure()
            .sinks
            .iter()
            .find(|force| force.name == "Lantern")
            .map_or(0.0, |force| force.value)
    };

    // Lanterns stand by a path.
    for dx in -6..=6 {
        sim.grid.roads.insert(sim.site.moved(dx, 5), 1);
    }

    // The camp may have been founded with lanterns of its own: only what this one adds is looked at.
    let before = calm(&sim);
    let lantern = put(&mut sim, BuildingKind::Lantern);
    let among = calm(&sim) - before;

    sim.grid.buildings.get_mut(&lantern).expect("it stands").area.x += 80;

    let alone = calm(&sim) - before;

    assert!(among > alone);
    assert!((alone - 1.1 * 0.25).abs() < 0.2, "{alone}");
}

#[test]
fn a_building_is_widened_an_age_at_a_time_and_stays_in_use() {
    let mut sim = camp();
    let smithy = put(&mut sim, BuildingKind::Smithy);
    let widen = Command::Widen { id: smithy };

    sim.age = Age::Embers;
    assert_eq!(sim.check(&widen), Err(Blocked::NotKnownYet));

    sim.age = Age::Bronze;
    sim.apply(widen).expect("there are materials");
    assert_eq!(sim.check(&widen), Err(Blocked::Busy));
    assert!(sim.grid.buildings[&smithy].works(sim.elapsed));

    for villager in &mut sim.people {
        villager.job = Job::Builder;
    }

    let until = sim.elapsed + DAY_SECONDS * 2.0;

    while sim.elapsed < until && sim.grid.buildings[&smithy].site.is_some() {
        sim.step();
    }

    assert_eq!(sim.grid.buildings[&smithy].level(), 2);
}

#[test]
fn calling_a_widening_off_leaves_the_building() {
    let mut sim = camp();
    let smithy = put(&mut sim, BuildingKind::Smithy);

    sim.apply(Command::Widen { id: smithy })
        .expect("there are materials");
    sim.apply(Command::Remove { id: smithy }).expect("it is there");

    let building = &sim.grid.buildings[&smithy];

    assert!(building.site.is_none() && building.razing.is_none());
}
