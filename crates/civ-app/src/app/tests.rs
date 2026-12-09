use std::{
    sync::{Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use civ_content::{
    age::Age,
    breed::Breed,
    building::{BuildingKind, Surface},
    facing::Facing,
    job::Job,
};
use civ_render::{
    ground::make_chunk,
    village::{self, Moment},
};
use civ_sim::{Command, beasts::GrowthKind, grid::footprint_at, rifts::RiftKind, walker::Walker};
use civ_world::{TILE, chunk::CHUNK_PX};
use egui_kittest::{Harness, kittest::Queryable};

use super::*;
use crate::ui::{Panel, Subject, Tool};

/// The whole program in a window that is never shown, at a display scaling such as Windows uses.
fn window((width, height): (f32, f32), scaling: f32, bare: bool) -> Harness<'static, App> {
    let mut harness = Harness::builder()
        .with_size(egui::vec2(width, height))
        .with_pixels_per_point(scaling)
        // Frames as short as a screen's, so that what eases or fades can be caught on the way.
        .with_step_dt(1.0 / 30.0)
        .wgpu()
        .build_eframe(|context| App::new(context, None).expect("a graphics adapter"));

    if bare {
        // Nothing over or on the ground, for tests that compare the window with it.
        harness.state_mut().bare = true;
    }

    for _ in 0..600 {
        harness.step();

        if harness
            .state()
            .controls
            .drawn()
            .is_some_and(|drawn| !drawn.waiting)
        {
            // One more frame, so that the last chunk to arrive is on screen.
            harness.step();

            return harness;
        }

        std::thread::sleep(Duration::from_millis(10));
    }

    panic!("the ground never arrived");
}

/// Saves a picture of the window if a folder for them was asked for.
fn keep(harness: &mut Harness<'static, App>, name: &str) {
    if let Some(folder) = std::env::var_os("CIV_SHOTS") {
        let image = harness.render().expect("the window can be rendered");

        image
            .save(std::path::Path::new(&folder).join(format!("{name}.png")))
            .expect("the screenshot can be written");
    }
}

/// Held by each test that opens a window. Several at once have crashed the software graphics driver CI uses
/// on Linux.
fn one_at_a_time() -> MutexGuard<'static, ()> {
    static WINDOWS: Mutex<()> = Mutex::new(());

    // A test that failed while holding it has left nothing behind to protect.
    WINDOWS.lock().unwrap_or_else(PoisonError::into_inner)
}

fn no_graphics() -> bool {
    std::env::var_os("CIV_SKIP_GPU").is_some()
}

#[test]
fn the_window_shows_the_ground_pixel_for_pixel_at_any_display_scaling() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    for scaling in [1.0, 1.25, 1.5] {
        let mut harness = window((640.0, 400.0), scaling, true);
        let drawn = harness.state().controls.drawn().expect("something was drawn");
        let image = harness.render().expect("the window can be rendered");

        // Screen pixels spread over the world, each compared with the art pixel it should show.
        let mut chunks = std::collections::BTreeMap::new();

        for step in 0..400_u32 {
            let x = (step * 37) % drawn.view.size.0;
            let y = (step * 53) % drawn.view.size.1;
            // At rest the zoom is a whole number.
            let zoom = drawn.view.zoom as u32;
            let art_x = drawn.view.left + i64::from((x + drawn.view.shift.0) / zoom);
            let art_y = drawn.view.top + i64::from((y + drawn.view.shift.1) / zoom);
            let place = (art_x.div_euclid(CHUNK_PX), art_y.div_euclid(CHUNK_PX));
            let sim = &harness.state().sim;
            let chunk = chunks
                .entry(place)
                .or_insert_with(|| make_chunk(FIRST_SEED, place.0, place.1, sim.season(), sim.clearings()));
            let index = (art_y.rem_euclid(CHUNK_PX) * CHUNK_PX + art_x.rem_euclid(CHUNK_PX)) as usize * 4;
            let shown = image
                .get_pixel(x + drawn.origin.0 as u32, y + drawn.origin.1 as u32)
                .0;

            assert_eq!(
                shown[..3],
                chunk.rgba[index..index + 3],
                "at {scaling}x scaling, screen {x},{y}"
            );
        }
    }
}

#[test]
fn keys_zoom_but_not_while_a_seed_is_being_typed() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((900.0, 600.0), 1.0, false);

    harness.key_press(egui::Key::E);
    harness.run_steps(2);
    assert_eq!(harness.state().camera.zoom(), FIRST_ZOOM + 1);

    harness.state_mut().interface.state.panel = Some(Panel::Menu);
    harness.run_steps(3);
    harness.get_by_role(egui::accesskit::Role::TextInput).focus();
    harness.run_steps(2);
    harness.key_press(egui::Key::E);
    harness.key_press(egui::Key::B);
    harness.run_steps(2);
    assert_eq!(harness.state().camera.zoom(), FIRST_ZOOM + 1);
    assert_eq!(harness.state().interface.state.panel, Some(Panel::Menu));

    // The picture eases its way there, and comes to rest on a whole number.
    harness.run_steps(90);

    let drawn = harness.state().controls.drawn().expect("something was drawn");

    assert!((drawn.view.zoom - f64::from(FIRST_ZOOM + 1)).abs() < 1e-12);
}

#[test]
fn a_tool_is_picked_from_the_build_panel_and_put_away_again() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((1280.0, 720.0), 1.0, false);

    harness.key_press(egui::Key::B);
    harness.run_steps(3);
    assert_eq!(harness.state().interface.state.panel, Some(Panel::Build));

    harness.get_by_label(BuildingKind::HideTent.def().name).click();
    harness.run_steps(3);
    assert_eq!(
        harness.state().interface.state.tool,
        Some(Tool::Build(BuildingKind::HideTent))
    );

    // Escape puts away the tool first, then the panel.
    harness.key_press(egui::Key::Escape);
    harness.run_steps(2);
    assert_eq!(harness.state().interface.state.tool, None);
    assert_eq!(harness.state().interface.state.panel, Some(Panel::Build));
    harness.key_press(egui::Key::Escape);
    harness.run_steps(2);
    assert_eq!(harness.state().interface.state.panel, None);

    harness.key_press(egui::Key::Space);
    harness.run_steps(2);
    assert_eq!(harness.state().interface.state.speed, 0);
    harness.key_press(egui::Key::Space);
    harness.run_steps(2);
    assert_eq!(harness.state().interface.state.speed, 1);
}

#[test]
fn jobs_are_given_through_the_people_panel() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((1280.0, 720.0), 1.0, false);
    let woodcutters = |harness: &Harness<'static, App>| {
        harness
            .state()
            .sim
            .people
            .iter()
            .filter(|villager| villager.job == Job::Woodcutter)
            .count()
    };

    harness.get_by_label(Panel::People.name()).click();
    harness.run_steps(3);

    let before = woodcutters(&harness);

    // The first of the "−" buttons is the woodcutters'.
    harness.get_all_by_label("−").next().expect("a button").click();
    harness.run_steps(3);
    assert_eq!(woodcutters(&harness), before - 1);
}

#[test]
fn every_panel_fits_the_window_at_every_size() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    // The last is the room left on the smallest window at the largest interface size.
    for (width, height) in [(1600.0, 900.0), (1000.0, 640.0), (660.0, 480.0), (494.0, 340.0)] {
        let mut harness = window((width, height), 1.0, false);
        let screen = egui::Rect::from_min_size(egui::Pos2::ZERO, egui::vec2(width, height));
        let shots = [None].into_iter().chain(Panel::ALL.map(Some));

        for panel in shots {
            let state = &mut harness.state_mut().interface.state;

            state.panel = panel;
            state.tool = (panel == Some(Panel::Build)).then_some(Tool::Build(BuildingKind::HideTent));
            harness.run_steps(4);

            let name = panel.map_or("play", Panel::name).to_lowercase();
            let drawn = harness.state().interface.drawn.clone();
            let at = |wanted: &str| {
                drawn
                    .iter()
                    .find(|(part, _)| *part == wanted)
                    .map(|&(_, rect)| rect)
            };

            keep(&mut harness, &format!("ui-{width}-{name}"));

            for &(part, rect) in &drawn {
                assert!(
                    screen.expand(1.0).contains_rect(rect),
                    "{part} leaves the window at {width}×{height}, {name}: {rect:?}"
                );
            }

            for (one, other) in [
                ("day", "panel"),
                ("panel", "speed"),
                ("day", "speed"),
                ("hint", "speed"),
                ("panel", "hint"),
            ] {
                if let (Some(first), Some(second)) = (at(one), at(other)) {
                    assert!(
                        !first.shrink(1.0).intersects(second.shrink(1.0)),
                        "{one} covers {other} at {width}×{height}, {name}: {first:?} {second:?}"
                    );
                }
            }
        }
    }
}

#[test]
fn a_building_is_placed_by_pointing_and_clicking() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((1280.0, 720.0), 1.0, false);
    let sites = |harness: &Harness<'static, App>| {
        harness
            .state()
            .sim
            .grid
            .buildings
            .values()
            .filter(|building| building.site.is_some())
            .count()
    };

    harness.state_mut().interface.state.tool = Some(Tool::Build(BuildingKind::HideTent));
    harness.run_steps(2);

    let app = harness.state();
    let drawn = app.controls.drawn().expect("something was drawn");
    let view = drawn.view;
    let screen = |world: i64, first: i64, shift: u32, origin: i32| {
        ((world - first) * view.zoom as i64 - i64::from(shift) + i64::from(origin)) as f32
    };
    let on_screen = |tile: Tile| {
        egui::pos2(
            screen(tile.x * TILE + 8, view.left, view.shift.0, drawn.origin.0),
            screen(tile.y * TILE + 8, view.top, view.shift.1, drawn.origin.1),
        )
    };
    // Open ground that no panel covers, found by asking the rules.
    let clear_of_panels = egui::Rect::from_min_max(egui::pos2(340.0, 90.0), egui::pos2(1180.0, 600.0));
    let kind = BuildingKind::HideTent;
    let at = (-8..9)
        .flat_map(|down| (-12..13).map(move |across| (across, down)))
        .map(|(across, down)| app.sim.site.moved(across, down))
        .filter(|&tile| clear_of_panels.contains(on_screen(tile)))
        .find(|&tile| {
            let area = footprint_at(kind, tile, Facing::South);

            app.sim
                .check(&Command::Place {
                    kind,
                    area,
                    facing: Facing::South,
                })
                .is_ok()
        })
        .map(on_screen)
        .expect("open ground in view");

    harness.hover_at(at);
    harness.run_steps(2);
    keep(&mut harness, "ghost");
    harness.drag_at(at);
    harness.run_steps(1);
    harness.drop_at(at);
    harness.run_steps(3);

    assert_eq!(sites(&harness), 1);
    keep(&mut harness, "placed");
}

#[test]
fn time_passes_unless_paused() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((900.0, 600.0), 1.0, false);

    harness.run_steps(10);

    let running = harness.state().sim.elapsed;

    assert!(running > 0.0);
    harness.key_press(egui::Key::Space);
    harness.run_steps(3);

    let paused = harness.state().sim.elapsed;

    harness.run_steps(10);
    assert!((harness.state().sim.elapsed - paused).abs() < f64::EPSILON);
}

#[test]
fn a_path_is_dragged_out_over_open_ground() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();

    let mut harness = window((1280.0, 720.0), 1.0, false);

    harness.state_mut().interface.state.tool = Some(Tool::Lay(Surface::TroddenPath));
    harness.run_steps(2);

    // Along a row below the way out, clear of the panels.
    let (from, to) = (egui::pos2(400.0, 120.0), egui::pos2(900.0, 120.0));

    harness.hover_at(from);
    harness.run_steps(1);
    harness.drag_at(from);
    harness.run_steps(1);
    harness.hover_at(to);
    harness.run_steps(2);
    harness.drop_at(to);
    harness.run_steps(2);

    let plans = &harness.state().sim.grid.plans;

    assert!(plans.len() >= 5, "only {} tiles were ordered", plans.len());
    keep(&mut harness, "dragged");
}

#[test]
fn a_rift_is_looked_into_from_the_chaos_panel_and_somebody_sent() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let id = {
        let sim = &mut harness.state_mut().sim;

        sim.people[0].job = Job::Warden;

        for (kind, at) in [
            (RiftKind::Leak, sim.site.moved(9, 6)),
            (RiftKind::Strangers, sim.site.moved(-10, 5)),
        ] {
            sim.break_out(kind, Some(at)).expect("it breaks out");
        }

        sim.chaos.rifts.list[0].id
    };

    harness.state_mut().interface.state.panel = Some(Panel::Chaos);
    harness.run_steps(4);
    keep(&mut harness, "rift-listed");
    // It is listed in the panel, and has a card at the side too: either leads there.
    harness
        .get_all_by_label_contains("Flux leak ·")
        .last()
        .expect("it is listed")
        .click();
    harness.run_steps(4);
    assert_eq!(harness.state().interface.state.look, Some(Subject::Rift(id)));
    harness.get_by_label("Send one").click();
    harness.run_steps(4);
    assert_eq!(harness.state().sim.sent_to(id), 1);
    keep(&mut harness, "rift-card");
}

#[test]
fn clicking_a_building_or_a_person_opens_their_card_at_the_right() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);

    harness.state_mut().interface.state.speed = 0;
    harness.run_steps(3);

    let on_screen = |harness: &Harness<'static, App>, (x, y): (f64, f64)| {
        let drawn = harness.state().controls.drawn().expect("something was drawn");
        let view = drawn.view;
        let screen = |art: f64, first: i64, shift: u32, origin: i32| {
            ((art - first as f64) * view.zoom - f64::from(shift) + f64::from(origin)) as f32
        };

        egui::pos2(
            screen(x, view.left, view.shift.0, drawn.origin.0),
            screen(y, view.top, view.shift.1, drawn.origin.1),
        )
    };
    let click = |harness: &mut Harness<'static, App>, spot: (f64, f64)| {
        let at = on_screen(harness, spot);

        harness.hover_at(at);
        harness.run_steps(1);
        harness.drag_at(at);
        harness.run_steps(1);
        harness.drop_at(at);
        harness.run_steps(3);
    };
    let storehouse = harness
        .state()
        .sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::Storehouse)
        .map(|building| (building.id, building.area))
        .expect("the camp has one");
    let middle = |tile: i64| (tile * TILE + TILE / 2) as f64;

    click(&mut harness, (middle(storehouse.1.x + 1), middle(storehouse.1.y)));
    assert_eq!(
        harness.state().interface.state.look,
        Some(Subject::Building(storehouse.0))
    );

    // The pointer over a tent outlines it, with the storehouse still outlined as chosen.
    let tent = harness
        .state()
        .sim
        .grid
        .buildings
        .values()
        .find(|building| building.kind == BuildingKind::HideTent)
        .map(|building| building.area)
        .expect("the camp has tents");
    let roof = (middle(tent.x + 1), middle(tent.y) - 20.0);

    // The roof stands well above the ground the tent is on, and is still the tent.
    assert!(matches!(
        village::subject_at(
            &harness.state().sim,
            &harness.state().sprites,
            roof,
            0.0,
            Moment::NOW
        ),
        Some(Subject::Building(_))
    ));

    let at = on_screen(&harness, roof);

    harness.hover_at(at);
    harness.run_steps(3);
    keep(&mut harness, "card-building");

    // Whoever stands nearest the front, so that nobody else covers them.
    let (id, x, y) = harness
        .state()
        .sim
        .people
        .iter()
        .filter(|villager| villager.indoors.is_none())
        .max_by(|a, b| a.walker.y.total_cmp(&b.walker.y))
        .map(|villager| (villager.id, villager.walker.x, villager.walker.y))
        .expect("somebody is about");

    click(&mut harness, (x, y - 8.0));
    assert_eq!(harness.state().interface.state.look, Some(Subject::Person(id)));
    keep(&mut harness, "card-person");
    harness.get_by_label("Change job").click();
    harness.run_steps(3);
    keep(&mut harness, "job-list");
    harness.get_by_label("Warden").click();
    harness.run_steps(3);

    let job = harness
        .state()
        .sim
        .people
        .iter()
        .find(|villager| villager.id == id)
        .map(|villager| villager.job);

    assert_eq!(job, Some(Job::Warden));

    harness.key_press(egui::Key::Escape);
    harness.run_steps(2);
    assert_eq!(harness.state().interface.state.look, None);
}

#[test]
fn a_smithy_card_tells_its_reach_and_offers_to_widen_and_feed_it() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 1;
    app.sim.age = Age::Bronze;
    app.sim.stock.wood = 300.0;
    app.sim.stock.stone = 300.0;
    app.sim.stock.flux = 40.0;

    let site = app.sim.site;
    let spot = (3..14)
        .flat_map(|out| (-out..=out).flat_map(move |dy| (-out..=out).map(move |dx| site.moved(dx, dy))))
        .map(|tile| Command::Place {
            kind: BuildingKind::Smithy,
            area: footprint_at(BuildingKind::Smithy, tile, Facing::South),
            facing: Facing::South,
        })
        .find(|command| app.sim.check(command).is_ok())
        .expect("there is room for a smithy");

    app.sim.apply(spot).expect("it was checked");

    let id = app.sim.grid.buildings.keys().copied().max().expect("just placed");

    app.sim.grid.buildings.get_mut(&id).expect("just placed").site = None;
    app.interface.state.look = Some(Subject::Building(id));
    harness.run_steps(3);
    keep(&mut harness, "smithy");

    harness.get_by_label("Feed: 10 Flux").click();
    harness.run_steps(3);
    assert!(harness.state().sim.grid.buildings[&id].infused);

    harness.get_by_label_contains("Widen:").click();
    harness.run_steps(3);
    assert!(harness.state().sim.grid.buildings[&id].site.is_some());
    keep(&mut harness, "smithy-widening");
}

#[test]
fn a_road_shows_its_whole_route_and_is_ordered_when_let_go() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1280.0, 720.0), 1.0, false);

    harness.state_mut().interface.state.speed = 0;
    harness.state_mut().interface.state.tool = Some(Tool::Lay(Surface::TroddenPath));
    harness.run_steps(2);

    // Down and across, clear of the panels.
    let (from, to) = (egui::pos2(420.0, 130.0), egui::pos2(660.0, 330.0));

    harness.hover_at(from);
    harness.run_steps(1);
    harness.drag_at(from);
    harness.run_steps(1);
    harness.hover_at(to);
    harness.run_steps(2);
    keep(&mut harness, "route");

    let drawn = harness
        .state()
        .route
        .as_ref()
        .expect("a route is shown")
        .tiles
        .clone();

    assert!(drawn.len() >= 4, "only {} tiles", drawn.len());
    assert!(
        harness.state().sim.grid.plans.is_empty(),
        "ordered before letting go"
    );

    harness.drop_at(to);
    harness.run_steps(2);

    let app = harness.state();

    assert!(app.route.is_none());
    // The route follows what is paved already, where nothing new is ordered.
    let grid = &app.sim.grid;

    assert!(
        drawn
            .iter()
            .all(|tile| grid.plans.contains_key(tile) || grid.is_paved(*tile))
    );
    assert!(!grid.plans.is_empty());
}

#[test]
fn every_grade_of_road_and_floor_is_painted() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1280.0, 720.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 0;

    let site = app.sim.site;

    for grade in 1..=3_u8 {
        let top = site.y - 12 + i64::from(grade) * 3;

        // A zigzag with a diagonal run and a square, then a patch of floor.
        for (dx, dy) in [
            (-10, 0),
            (-9, 0),
            (-8, 1),
            (-7, 2),
            (-6, 2),
            (-5, 2),
            (-5, 1),
            (-6, 1),
        ] {
            app.sim.grid.roads.insert(Tile::new(site.x + dx, top + dy), grade);
        }

        for (dx, dy) in [(6, 0), (7, 0), (8, 0), (7, 1), (8, 1)] {
            app.sim
                .grid
                .floors
                .insert(Tile::new(site.x + dx, top + dy), grade);
        }
    }

    harness.run_steps(4);
    keep(&mut harness, "grades");
}

#[test]
fn a_great_beast_has_a_card_from_which_it_is_set_on() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 0;

    let site = app.sim.site;
    let oak = app
        .sim
        .arrive(Breed::OldOak, Some(site.moved(-4, -6)))
        .expect("it comes");

    app.sim.arrive(Breed::WispStag, Some(site.moved(7, -5)));

    let near: Vec<u32> = app.sim.wild.animals.iter().map(|animal| animal.id).collect();

    if let Some(&id) = near.iter().find(|&&id| app.sim.mark_animal(id)) {
        let at = site.moved(5, 4);

        if let Some(animal) = app.sim.wild.animals.iter_mut().find(|animal| animal.id == id) {
            animal.walker = Walker::new(at, 10.0);
        }
    }

    app.sim.sprout(GrowthKind::Pine, site.moved(-7, 2));
    app.sim.sprout(GrowthKind::Moss, site.moved(-6, 4));
    app.sim.sprout(GrowthKind::Fruit, site.moved(8, 1));
    app.interface.state.look = Some(Subject::Beast(oak));
    harness.run_steps(3);
    keep(&mut harness, "beast");

    harness.get_by_label("Hunt it").click();
    harness.run_steps(3);

    assert!(
        harness
            .state()
            .sim
            .beast(oak)
            .is_some_and(|(_, mark)| !mark.spared)
    );
}

#[test]
fn the_unknown_lies_under_cloud_and_a_place_seen_in_it_has_a_card() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 0;

    // Somebody walks up to the nearest old place, which lifts the cloud about it.
    let site = app.sim.site;
    let (number, place) = app
        .sim
        .frontier
        .places
        .iter()
        .enumerate()
        .min_by_key(|(_, place)| (place.tile.x - site.x).pow(2) + (place.tile.y - site.y).pow(2))
        .map(|(number, &place)| (number as u32, place))
        .expect("the world has places");

    app.sim.people[0].walker = Walker::new(place.tile.moved(0, 3), 20.0);

    for _ in 0..50 {
        app.sim.step();
    }

    assert!(app.sim.frontier.knows(place.tile));
    app.camera = Camera::new((place.tile.x * TILE) as f64, (place.tile.y * TILE) as f64, 2);
    app.interface.state.look = Some(Subject::Place(number));

    for _ in 0..200 {
        harness.run_steps(1);
        std::thread::sleep(Duration::from_millis(5));
    }

    keep(&mut harness, "place");
    assert!(harness.query_by_label(place.kind.def().name).is_some());
}

#[test]
fn what_is_put_away_fades_and_the_cloud_can_be_switched_off() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let up = |harness: &Harness<'static, App>, name: &str| {
        harness
            .state()
            .interface
            .drawn
            .iter()
            .any(|(part, _)| *part == name)
    };

    harness.state_mut().interface.state.panel = Some(Panel::Chaos);
    harness.run_steps(5);
    keep(&mut harness, "chaos-panel");
    harness.state_mut().interface.state.panel = None;
    harness.run_steps(1);
    assert!(up(&harness, "panel"), "gone at once");

    harness.run_steps(30);
    assert!(!up(&harness, "panel"), "never went");

    harness.state_mut().interface.state.panel = Some(Panel::Menu);
    harness.run_steps(5);
    harness.get_by_label("Hide the cloud").click();
    harness.run_steps(3);
    keep(&mut harness, "menu");
    assert!(!harness.state().interface.state.cloud);
    harness.get_by_label("Resume").click();
    harness.run_steps(30);
    assert!(harness.query_by_label("Resume").is_none());
}

#[test]
fn a_building_in_hand_near_mountains_shows_over_them_on_a_grid() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1280.0, 720.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 0;
    app.interface.state.cloud = false;
    app.interface.state.tool = Some(Tool::Build(BuildingKind::HideTent));

    // The nearest raised ground to the camp.
    let site = app.sim.site;
    let high = (8..200)
        .find_map(|out| {
            (-out..=out)
                .flat_map(|d| [(out, d), (-out, d), (d, out), (d, -out)])
                .map(|(dx, dy)| site.moved(dx, dy))
                .find(|tile| app.sim.terrain.at(*tile).steep)
        })
        .expect("there are mountains somewhere");

    app.camera = Camera::new((high.x * TILE) as f64, (high.y * TILE) as f64, 3);

    for _ in 0..150 {
        harness.hover_at(egui::pos2(640.0, 400.0));
        harness.run_steps(1);
        std::thread::sleep(Duration::from_millis(5));
    }

    keep(&mut harness, "mountain-hand");
}

#[test]
fn what_breaks_out_has_a_card_that_leads_to_it_and_can_be_waved_away() {
    if no_graphics() {
        return;
    }

    let _alone = one_at_a_time();
    let mut harness = window((1600.0, 900.0), 1.0, false);
    let app = harness.state_mut();

    app.interface.state.speed = 0;

    let site = app.sim.site;
    let echo = app
        .sim
        .break_out(RiftKind::Echo, Some(site.moved(7, -4)))
        .expect("it breaks out");

    app.sim.break_out(RiftKind::Leak, Some(site.moved(-8, 3)));
    harness.run_steps(4);
    harness.get_by_label_contains("Echo ·").click();
    harness.run_steps(4);
    assert_eq!(harness.state().interface.state.look, Some(Subject::Rift(echo)));
    keep(&mut harness, "anomalies");

    harness.get_by_label("Dismiss Flux leak").click();
    harness.run_steps(4);
    assert!(harness.query_by_label_contains("Flux leak ·").is_none());

    // It is only the card that is gone.
    assert_eq!(harness.state().sim.chaos.rifts.list.len(), 2);
}
