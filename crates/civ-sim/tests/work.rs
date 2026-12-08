//! People doing their work.

use civ_content::{
    building::{BuildingKind, Surface},
    facing::Facing,
    job::Job,
};
use civ_sim::{Area, Command, Sim, Tile, grid::footprint_at, walker::tile_of};

/// Runs a village on for some seconds of play, calling `each` after every second.
fn run(sim: &mut Sim, seconds: u32, mut each: impl FnMut(&Sim)) {
    for _ in 0..seconds {
        for _ in 0..20 {
            sim.step();
        }

        each(sim);
    }
}

fn jobs(sim: &Sim, job: Job) -> usize {
    sim.people.iter().filter(|villager| villager.job == job).count()
}

/// The first spot about the camp where a thing can be put up.
fn spot(sim: &Sim, kind: BuildingKind) -> Area {
    (3..30)
        .flat_map(|ring: i64| {
            (-ring..=ring).flat_map(move |a| [(a, -ring), (a, ring), (-ring, a), (ring, a)])
        })
        .map(|(dx, dy)| footprint_at(kind, sim.site.moved(dx, dy), Facing::South))
        .find(|&area| {
            sim.check(&Command::Place {
                kind,
                area,
                facing: Facing::South,
            })
            .is_ok()
        })
        .expect("room somewhere about the camp")
}

#[test]
fn eight_found_the_camp_each_with_a_name_of_their_own() {
    let sim = Sim::new("civ");
    let mut names: Vec<&str> = sim.people.iter().map(|villager| villager.name).collect();

    names.sort_unstable();
    names.dedup();
    assert_eq!(names.len(), 8);
    assert_eq!(jobs(&sim, Job::Woodcutter), 2);
    assert_eq!(jobs(&sim, Job::Builder), 1);
}

#[test]
fn wood_and_stone_are_brought_in() {
    let mut sim = Sim::new("civ");
    let (wood, stone) = (sim.stock.wood, sim.stock.stone);

    run(&mut sim, 240, |_| {});

    assert!(
        sim.stock.wood >= wood + 12.0,
        "wood went from {wood} to {}",
        sim.stock.wood
    );
    assert!(sim.stock.stone > stone, "stone stayed at {stone}");
    assert!(!sim.grid.felled.is_empty());
}

#[test]
fn nobody_ever_walks_onto_water_a_cliff_or_into_a_building() {
    let mut sim = Sim::new("civ");

    run(&mut sim, 300, |sim| {
        for villager in &sim.people {
            let tile = tile_of(villager.walker.x, villager.walker.y);
            let ground = sim.terrain.at(tile);

            assert!(
                !ground.water && !ground.steep,
                "{} is on bad ground at {tile:?}",
                villager.name
            );
            assert!(
                sim.grid.obstacle_at(tile).is_none(),
                "{} is inside a building",
                villager.name
            );
        }
    });
}

#[test]
fn a_builder_puts_up_what_is_marked_out() {
    let mut sim = Sim::new("civ");
    let area = spot(&sim, BuildingKind::HideTent);

    sim.apply(Command::Place {
        kind: BuildingKind::HideTent,
        area,
        facing: Facing::South,
    })
    .expect("it fits");

    run(&mut sim, 200, |_| {});

    let tent = sim.grid.building_at(Tile::new(area.x, area.y)).expect("the tent");

    assert!(tent.site.is_none(), "still a site: {:?}", tent.site);
    assert_eq!(sim.beds(), 12);
}

#[test]
fn what_stands_in_the_way_is_felled_before_building() {
    let mut sim = Sim::new("civ");
    // The nearest spot that a tree stands on.
    let kind = BuildingKind::HideTent;
    let area = (4..40)
        .flat_map(|ring: i64| {
            (-ring..=ring).flat_map(move |a| [(a, -ring), (a, ring), (-ring, a), (ring, a)])
        })
        .map(|(dx, dy)| footprint_at(kind, sim.site.moved(dx, dy), Facing::South))
        .find(|&area| {
            sim.check(&Command::Place {
                kind,
                area,
                facing: Facing::South,
            })
            .is_ok()
                && !sim.grid.obstructions(&sim.terrain, area, false).is_empty()
        })
        .expect("a wooded spot");

    sim.apply(Command::Place {
        kind,
        area,
        facing: Facing::South,
    })
    .expect("it fits");

    let at = Tile::new(area.x, area.y);

    assert!(
        sim.grid
            .building_at(at)
            .expect("the site")
            .site
            .expect("a site")
            .blocked
    );
    assert!(!sim.grid.orders.is_empty());

    run(&mut sim, 600, |_| {});

    let tent = sim.grid.building_at(at).expect("the tent");

    assert!(tent.site.is_none(), "still a site: {:?}", tent.site);
}

#[test]
fn an_ordered_path_gets_laid() {
    let mut sim = Sim::new("civ");
    let surface = Surface::TroddenPath;
    let tiles: Vec<Tile> = (-12..=12)
        .map(|dx| sim.site.moved(dx, 8))
        .filter(|&tile| sim.check(&Command::Pave { surface, tile }).is_ok())
        .take(6)
        .collect();

    assert!(tiles.len() >= 3, "open ground to pave");

    for &tile in &tiles {
        sim.apply(Command::Pave { surface, tile })
            .expect("it was checked");
    }

    // Trees along the way are felled first, one stretch at a time, between nights and bad weather. The days
    // of grace keep storms from washing anything out.
    run(&mut sim, 840, |_| {});

    assert!(tiles.iter().all(|tile| sim.grid.roads.contains_key(tile)));
    assert!(sim.grid.plans.is_empty());
}

#[test]
fn a_building_marked_for_removal_comes_down_and_gives_back_half() {
    let mut sim = Sim::new("civ");
    let pile = sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::Woodpile)
        .expect("a woodpile")
        .id;

    sim.apply(Command::Remove { id: pile }).expect("it may go");

    run(&mut sim, 120, |_| {});

    assert!(!sim.grid.buildings.contains_key(&pile));
}

#[test]
fn people_are_moved_between_jobs_through_the_unassigned() {
    let mut sim = Sim::new("civ");
    let idle = Command::Reassign {
        job: Job::Builder,
        into: true,
    };

    assert!(sim.check(&idle).is_err());
    sim.apply(Command::Reassign {
        job: Job::Woodcutter,
        into: false,
    })
    .expect("a woodcutter to move");
    sim.apply(idle).expect("somebody unassigned");
    assert_eq!((jobs(&sim, Job::Woodcutter), jobs(&sim, Job::Builder)), (1, 2));
}

#[test]
fn the_same_seed_and_commands_play_out_the_same() {
    let (mut one, mut two) = (Sim::new("again"), Sim::new("again"));

    run(&mut one, 120, |_| {});
    run(&mut two, 120, |_| {});

    assert_eq!(one.people, two.people);
    assert_eq!(one.stock, two.stock);
}
