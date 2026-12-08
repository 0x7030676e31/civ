//! Flux: vessels, ward stones, feeding buildings and holding rifts open.

use civ_content::{age::Age, building::BuildingKind, facing::Facing, job::Job};
use civ_sim::{
    Blocked, Command, Dealing, Sim, calendar::DAY_SECONDS, grid::footprint_at, rifts::RiftKind,
    troubles::Trouble,
};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

/// A camp that knows everything and wants for nothing, past its days of grace.
fn camp() -> Sim {
    let mut sim = Sim::new("civ");

    sim.age = Age::Bronze;
    sim.elapsed = 3.0 * DAY_SECONDS;
    sim.stock.wood = 400.0;
    sim.stock.stone = 400.0;
    sim.stock.berries = 900.0;
    sim.stock.flux = 40.0;

    sim
}

/// Stands a building up at once, on the nearest ground that takes it.
fn put(sim: &mut Sim, kind: BuildingKind) -> u32 {
    let flux = sim.stock.flux;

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
                    let building = sim.grid.buildings.values_mut().last().expect("just placed");

                    building.site = None;
                    sim.stock.flux = flux;

                    return building.id;
                }
            }
        }
    }

    panic!("no room for a {}", kind.def().name);
}

#[test]
fn jars_keep_it_quiet_and_only_what_has_no_room_is_loose() {
    let mut sim = camp();
    let loose = |sim: &Sim| {
        sim.pressure()
            .sources
            .iter()
            .find(|force| force.name == "Loose Flux")
            .map_or(0.0, |force| force.value)
    };

    assert!((loose(&sim) - 40.0 * 0.45).abs() < 1e-9);

    let jar = put(&mut sim, BuildingKind::FluxJar);
    let vault = put(&mut sim, BuildingKind::FluxVault);

    assert!((sim.flux_room() - 70.0).abs() < 1e-9);
    assert!(sim.loose_flux() < 1e-9 && loose(&sim) < 1e-9);
    // The vault is filled first.
    assert!((sim.flux_held(vault) - 40.0).abs() < 1e-9);
    assert!(sim.flux_held(jar) < 1e-9);
}

#[test]
fn a_burst_vessel_spills_half_of_what_it_held() {
    let mut sim = camp();
    let jar = put(&mut sim, BuildingKind::FluxJar);

    sim.burst(jar);

    assert!((sim.stock.flux - 35.0).abs() < 1e-9);
    assert!(
        sim.chaos
            .rifts
            .list
            .iter()
            .any(|rift| rift.kind == RiftKind::Leak)
    );
}

#[test]
fn a_ward_stone_holds_a_rift_still_and_goes_dark_without_flux() {
    let mut sim = camp();
    let ward = put(&mut sim, BuildingKind::WardStone);
    let area = sim.grid.buildings[&ward].area;
    let near = civ_sim::Tile::new(area.x + 2, area.y);
    let id = sim.break_out(RiftKind::Leak, Some(near)).expect("it breaks out");

    run(&mut sim, DAY_SECONDS / 4.0);

    assert!(sim.grid.warded(near));
    assert!(sim.rift(id).is_some_and(|rift| rift.strength < 0.36));
    assert!(sim.ripens_in(id).is_none());

    sim.stock.flux = 0.0;
    run(&mut sim, 1.0);

    assert!(sim.grid.buildings[&ward].dark && !sim.grid.warded(near));
}

#[test]
fn feeding_doubles_a_building_stains_it_until_it_wakes_and_it_then_recovers() {
    let mut sim = camp();
    let tent = put(&mut sim, BuildingKind::HideTent);
    let beds = sim.beds();
    let one = sim.beds_in(&sim.grid.buildings[&tent]);

    sim.apply(Command::Feed { id: tent })
        .expect("there is Flux for it");
    assert_eq!(sim.beds(), beds + one);

    // Nearly stained through.
    sim.grid.buildings.get_mut(&tent).expect("it stands").taint = 0.999;
    run(&mut sim, DAY_SECONDS * 0.05);

    assert!(sim.grid.buildings[&tent].woken);
    assert_eq!(sim.beds_in(&sim.grid.buildings[&tent]), 0);
    assert_eq!(sim.check(&Command::Feed { id: tent }), Err(Blocked::Woken));

    run(&mut sim, DAY_SECONDS * 2.6);

    assert!(!sim.grid.buildings.get(&tent).expect("it stands").woken);
}

#[test]
fn without_flux_a_building_is_simply_let_go() {
    let mut sim = camp();
    let tent = put(&mut sim, BuildingKind::HideTent);

    sim.apply(Command::Feed { id: tent })
        .expect("there is Flux for it");
    sim.stock.flux = 0.0;
    run(&mut sim, 1.0);

    assert!(!sim.grid.buildings[&tent].infused);
}

#[test]
fn an_anchored_rift_stays_while_paid_for_and_breaks_loose_when_it_is_not() {
    let mut sim = camp();
    let at = sim.site.moved(12, 6);
    let id = sim.break_out(RiftKind::Echo, Some(at)).expect("it breaks out");
    let anchor = Command::Rift {
        id,
        dealing: Dealing::Anchor,
    };
    let knowledge = sim.stock.knowledge;

    sim.apply(anchor).expect("there is Flux for it");
    assert!((sim.stock.flux - 32.0).abs() < 1e-9);

    run(&mut sim, DAY_SECONDS * 3.0);

    let rift = sim.rift(id).expect("it has not burned out");

    assert!(rift.anchored && (rift.strength - 0.6).abs() < 1e-9);
    assert!(sim.stock.knowledge > knowledge + 10.0);

    sim.stock.flux = 0.0;
    run(&mut sim, 1.0);

    assert!(sim.rift(id).is_some_and(|rift| !rift.anchored));
}

#[test]
fn a_leak_cannot_be_anchored() {
    let mut sim = camp();
    let at = sim.site.moved(12, 6);
    let id = sim.break_out(RiftKind::Leak, Some(at)).expect("it breaks out");
    let anchor = Command::Rift {
        id,
        dealing: Dealing::Anchor,
    };

    assert_eq!(sim.check(&anchor), Err(Blocked::NothingThere));
}

#[test]
fn a_weaver_draws_flux_by_night() {
    let mut sim = camp();

    put(&mut sim, BuildingKind::FluxAltar);
    sim.stock.flux = 0.0;

    for villager in &mut sim.people {
        villager.job = Job::FluxWeaver;
    }

    // Evening to morning.
    while !sim.is_night() {
        sim.step();
    }

    run(&mut sim, 60.0);

    assert!(sim.is_night() && sim.stock.flux > 0.0);
}

#[test]
fn troubles_do_not_trip_over_a_widening() {
    let mut sim = camp();
    let post = put(&mut sim, BuildingKind::Smithy);

    sim.apply(Command::Widen { id: post }).expect("it can be widened");
    sim.strike(Trouble::Fire);
    run(&mut sim, 5.0);

    assert!(
        sim.grid
            .buildings
            .get(&post)
            .is_none_or(civ_sim::grid::Building::stands)
    );
}
