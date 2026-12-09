//! The window: one run of the game, drawn, with the interface over it.

use std::sync::Arc;

use civ_content::plant::PlantKind;
use civ_render::{
    Renderer,
    camera::Camera,
    ground::Ground,
    paving::Paving,
    sprites::{Placed, Sprites},
    village::{self, Mark, Moment, Village},
};
use civ_sim::{
    Command, STEP_SECONDS, Sim, Tile,
    grid::{Plan, footprint_at},
};
use civ_world::TILE;
use eframe::egui;

use self::route::Route;
use crate::{
    report::Report,
    saves::{Found, Saves},
    ui::{Interface, Message, Model, Panel, Request, Subject, Tool},
    world_view,
};

const FIRST_SEED: &str = "civ";
const FIRST_ZOOM: u32 = 3;
/// How often the game saves itself, in seconds of real time.
const SAVE_EVERY: f64 = 30.0;
/// The colours of outlines: under the pointer, looked at, to be put up and to be taken away.
const HOVERED: [u8; 4] = [248, 242, 230, 230];
const CHOSEN: [u8; 4] = [251, 217, 117, 255];
const PUT: [u8; 4] = [190, 240, 150, 255];
const TAKEN: [u8; 4] = [255, 138, 122, 255];
/// The squares under a road or floor in hand: where it will go, and where it cannot.
const LAID: [u8; 4] = [251, 217, 117, 130];
const REFUSED: [u8; 4] = [220, 80, 70, 130];
/// The most steps one frame will catch up, so that a stall does not become a longer one.
const MOST_STEPS: u32 = 40;

mod route;

pub(crate) struct App {
    sim: Sim,
    camera: Camera,
    controls: world_view::Controls,
    ground: Ground,
    sprites: Arc<Sprites>,
    interface: Interface,
    model: Model,
    /// Where the pointer last was over the world, in art pixels.
    pointed: Option<(f64, f64)>,
    /// Roads and floors as they are painted over the land.
    paving: Paving,
    /// The road being drawn out.
    route: Option<Route>,
    /// The stroke being drawn with a tool: the last tile it reached, and whether it takes marks away.
    stroke: Option<(Tile, bool)>,
    /// Time owed to the sim that does not yet make a whole step.
    owed: f64,
    /// Only the untouched ground is drawn, with no interface. For the tests of the picture.
    bare: bool,
    /// Where the run is kept; none in tests.
    saves: Option<Saves>,
    /// Seconds of real time since the last save.
    unsaved: f64,
    /// Whether the menu was open last frame, so that opening it saves.
    in_menu: bool,
    /// Something wrong with saving, to be told.
    trouble: Option<&'static str>,
    /// The log of this run, and the frames it has seen; none in tests.
    report: Option<(Report, u8)>,
}

/// The camera over a camp.
fn over(sim: &Sim, zoom: u32) -> Camera {
    // A little below the site, as the camp reaches further that way.
    Camera::new((sim.site.x * TILE) as f64, (sim.site.y * TILE + 8) as f64, zoom)
}

impl App {
    pub(crate) fn new(
        context: &eframe::CreationContext<'_>,
        saves: Option<Saves>,
    ) -> Result<Self, &'static str> {
        let graphics = context
            .wgpu_render_state
            .as_ref()
            .ok_or("CiV needs a graphics card that wgpu can use")?;
        let renderer = Renderer::new(&graphics.device, graphics.target_format);

        graphics.renderer.write().callback_resources.insert(renderer);

        let mut trouble = None;
        let sim = match saves.as_ref().map_or(Found::Nothing, Saves::load) {
            Found::Run(sim) => *sim,
            Found::Backup(sim) => {
                trouble = Some("The last save was damaged. This is the one before it.");

                *sim
            }
            Found::Unreadable => {
                trouble = Some("The save could not be read. It was kept aside, and a new camp founded.");

                Sim::new(FIRST_SEED)
            }
            Found::Nothing => Sim::new(FIRST_SEED),
        };
        let sprites = Arc::new(Sprites::default());
        let mut interface = Interface::new(&context.egui_ctx, &sprites);

        sim.seed.clone_into(&mut interface.seed);

        Ok(Self {
            camera: over(&sim, FIRST_ZOOM),
            ground: Ground::new(&sim.seed, sim.season()),
            controls: world_view::Controls::default(),
            interface,
            model: Model::new(),
            sim,
            sprites,
            pointed: None,
            paving: Paving::default(),
            route: None,
            stroke: None,
            owed: 0.0,
            bare: false,
            saves,
            unsaved: 0.0,
            in_menu: false,
            trouble,
            report: None,
        })
    }

    /// Writes what happens to a log, starting with the graphics found.
    pub(crate) fn report_to(&mut self, report: Report, context: &eframe::CreationContext<'_>) {
        if let Some(graphics) = &context.wgpu_render_state {
            let info = graphics.adapter.get_info();

            report.note(&format!(
                "Graphics: {} ({:?}, {:?}), driver {} {}",
                info.name, info.backend, info.device_type, info.driver, info.driver_info
            ));
        }

        self.report = Some((report, 0));
    }

    /// Tells the log once a frame has reached the screen, which is when the second one starts.
    fn note_drawing(&mut self) {
        if let Some((report, frames)) = &mut self.report
            && *frames < 2
        {
            *frames += 1;

            if *frames == 2 {
                report.drawn();
            }
        }
    }

    fn found_camp(&mut self) {
        let seed = self.interface.seed.trim();

        if !seed.is_empty() {
            if let Some(saves) = &self.saves
                && saves.leave(&self.sim).is_err()
            {
                self.trouble = Some("The camp could not be set aside, so it was not left.");

                return;
            }

            self.sim = Sim::new(seed);
            self.trouble = None;
            self.camera = over(&self.sim, self.camera.zoom());
            self.model = Model::new();
            self.interface.state.panel = None;
            self.interface.state.look = None;
            self.interface.state.tool = None;
        }
    }

    fn save(&mut self) {
        let Some(saves) = &self.saves else { return };

        self.unsaved = 0.0;

        match saves.write(&self.sim) {
            Ok(()) => {}
            Err(_) => self.trouble = Some("The game cannot be saved. Is the disk full?"),
        }
    }

    /// Saves now and then, and whenever the menu is opened.
    fn keep(&mut self, seconds: f64) {
        let in_menu = self.interface.state.panel == Some(Panel::Menu);

        self.unsaved += seconds;

        if self.unsaved >= SAVE_EVERY || (in_menu && !self.in_menu) {
            self.save();
        }

        self.in_menu = in_menu;
    }

    /// How far the screen has got towards the next step.
    fn moment(&self) -> Moment {
        Moment {
            between: (self.owed / STEP_SECONDS).clamp(0.0, 1.0),
            revealed: !self.interface.state.cloud,
        }
    }

    /// Lets time pass at the speed chosen. The menu holds it still.
    fn advance(&mut self, seconds: f64) {
        let speed = if self.interface.state.panel == Some(Panel::Menu) {
            0
        } else {
            self.interface.state.speed
        };

        self.owed += seconds * f64::from(speed);

        if speed > 0 {
            self.interface.state.clock += seconds;
        }

        let mut taken = 0;

        while self.owed >= STEP_SECONDS && taken < MOST_STEPS {
            self.sim.step();
            self.owed -= STEP_SECONDS;
            taken += 1;
        }

        if taken == MOST_STEPS {
            self.owed = 0.0;
        }
    }

    fn tile_pointed_at(&self) -> Option<Tile> {
        let (x, y) = self.pointed?;

        Some(Tile::new(
            (x / TILE as f64).floor() as i64,
            (y / TILE as f64).floor() as i64,
        ))
    }

    /// Where what is looked at is, in art pixels.
    fn place_of(&self, subject: Subject) -> Option<(f64, f64)> {
        let middle = |tile: Tile| {
            (
                (tile.x * TILE + TILE / 2) as f64,
                (tile.y * TILE + TILE / 2) as f64,
            )
        };

        match subject {
            Subject::Person(id) => self
                .sim
                .people
                .iter()
                .find(|villager| villager.id == id)
                .map(|villager| villager.walker.shown(self.moment().between)),
            Subject::Building(id) => self.sim.grid.buildings.get(&id).map(|building| {
                middle(Tile::new(
                    building.area.x + building.area.width / 2,
                    building.area.y + building.area.height / 2,
                ))
            }),
            Subject::Rift(id) => self.sim.rift(id).map(|rift| middle(rift.tile)),
            Subject::Place(number) => self
                .sim
                .frontier
                .places
                .get(number as usize)
                .map(|place| middle(place.tile)),
            Subject::Beast(id) => self
                .sim
                .animal(id)
                .map(|animal| animal.walker.shown(self.moment().between)),
        }
    }

    fn look_at(&mut self, subject: Subject) {
        let Some(at) = self.place_of(subject) else {
            return;
        };

        self.camera.go_to(at.0, at.1);
        self.interface.state.panel = None;
        self.interface.state.look = Some(subject);
        self.interface.state.follow = false;
    }

    /// How far things reach: what is looked at, and what the building in hand would.
    fn rings(&self) -> Vec<Placed> {
        let look = self.interface.state.look;
        let looked = match look {
            Some(Subject::Building(id)) => Some(id),
            Some(Subject::Rift(id)) => return village::reach_ring(&self.sim, id, CHOSEN),
            Some(Subject::Person(_) | Subject::Beast(_) | Subject::Place(_)) | None => None,
        };
        let hand = match (self.interface.state.tool, self.tile_pointed_at()) {
            (Some(Tool::Build(kind)), Some(tile)) => {
                Some((kind, footprint_at(kind, tile, self.interface.state.facing)))
            }
            _ => None,
        };

        if self.bare {
            Vec::new()
        } else {
            village::reaches(&self.sim, looked, hand)
        }
    }

    /// What is outlined: what the pointer is on, what is looked at, what the tool in hand would take away or
    /// put up. With it, whether the pointer is on something that can be clicked.
    fn outlines(&self, hand: &Village, seconds: f64) -> (Vec<Placed>, bool) {
        let rimmed = |pictures: Vec<Placed>, tint| {
            pictures.into_iter().map(move |mut picture| {
                picture.tint = tint;

                picture
            })
        };
        let look = self.interface.state.look;
        let mut outlines = Vec::new();
        let mut hovered = false;

        if let Some(subject) = look {
            outlines.extend(rimmed(
                village::pictures(&self.sim, subject, self.moment()),
                CHOSEN,
            ));
        }

        match self.interface.state.tool {
            None => {
                let pointed = self
                    .pointed
                    .and_then(|at| village::subject_at(&self.sim, &self.sprites, at, seconds, self.moment()));

                if let Some(subject) = pointed {
                    hovered = true;

                    if look != Some(subject) {
                        outlines.extend(rimmed(
                            village::pictures(&self.sim, subject, self.moment()),
                            HOVERED,
                        ));
                    }
                }
            }
            Some(Tool::Remove) => {
                let doomed = self
                    .tile_pointed_at()
                    .and_then(|tile| self.sim.grid.building_at(tile));

                if let Some(building) = doomed {
                    let pictures =
                        village::pictures(&self.sim, Subject::Building(building.id), self.moment());

                    outlines.extend(rimmed(pictures, TAKEN));
                }
            }
            Some(Tool::Build(_)) => {
                // The building in hand glows green where it may go and red where it may not.
                for &picture in &hand.air {
                    let tint = if picture.tint[1] == 255 { PUT } else { TAKEN };

                    outlines.extend(rimmed(vec![picture], tint));
                }
            }
            Some(Tool::Lay(_) | Tool::Clear) => {}
        }

        (outlines, hovered)
    }

    /// What the tool in hand would do on a tile: the command, if it has one there.
    fn command_at(&self, tile: Tile) -> Option<Command> {
        let facing = self.interface.state.facing;

        match self.interface.state.tool? {
            Tool::Build(kind) => Some(Command::Place {
                kind,
                area: footprint_at(kind, tile, facing),
                facing,
            }),
            Tool::Lay(surface) => Some(Command::Pave { surface, tile }),
            Tool::Clear => Some(Command::Mark { tile }),
            Tool::Remove => Some(match self.sim.grid.building_at(tile) {
                Some(building) => Command::Remove { id: building.id },
                None => Command::TakeUp { tile },
            }),
        }
    }

    /// What to draw for the tool where the pointer is.
    fn in_hand(&self) -> Village {
        let Some(tile) = self.tile_pointed_at() else {
            return Village::default();
        };
        let facing = self.interface.state.facing;
        let square = |tile: Tile, colour| Mark { tile, colour };
        let on = |marks: Vec<Mark>| Village {
            marks,
            ..Village::default()
        };

        if let (Some(route), Some(Tool::Lay(_))) = (&self.route, self.interface.state.tool) {
            let mut squares: Vec<Mark> = route.tiles.iter().map(|&tile| square(tile, LAID)).collect();

            // No way leads to where the pointer is.
            if route.tiles.last() != Some(&tile) {
                squares.push(square(tile, REFUSED));
            }

            return on(squares);
        }

        match self.interface.state.tool {
            Some(Tool::Build(kind)) => {
                let area = footprint_at(kind, tile, facing);
                let fits = self.sim.check(&Command::Place { kind, area, facing }).is_ok();

                village::ghost(&self.sim, kind, area, facing, fits)
            }
            // A building to be taken down is outlined instead.
            Some(Tool::Remove) => match self.sim.grid.building_at(tile) {
                Some(_) => Village::default(),
                None => on(vec![square(tile, REFUSED)]),
            },
            Some(Tool::Lay(_)) => on(vec![square(tile, LAID)]),
            Some(Tool::Clear) => on(vec![square(tile, [243, 170, 81, 110])]),
            None => Village::default(),
        }
    }

    /// Whether a road is in hand, which is drawn out as a route rather than painted tile by tile.
    fn routes(&self) -> bool {
        matches!(self.interface.state.tool, Some(Tool::Lay(surface)) if surface.is_road())
    }

    /// Orders the road drawn out, as far along it as the materials reach.
    fn order_route(&mut self) {
        let (Some(route), Some(Tool::Lay(surface))) = (self.route.take(), self.interface.state.tool) else {
            return;
        };

        for tile in route.tiles {
            // What is paved already, or cannot be afforded, is passed over.
            let _ = self.sim.apply(Command::Pave { surface, tile });
        }
    }

    /// What the pointer's doings over the world come to.
    fn act(&mut self, ui: &egui::Ui, pointer: world_view::Pointer) {
        if pointer.dropped {
            self.interface.state.tool = None;
        }

        match self.tile_pointed_at() {
            Some(tile) if self.routes() && (pointer.held || pointer.clicked) => {
                self.route
                    .get_or_insert_with(|| Route::from(&self.sim, tile))
                    .lead(&self.sim, tile);
                ui.ctx().request_repaint();
            }
            // A click that comes and goes within a frame is drawn as a stroke of one tile.
            Some(tile) if self.paints() && (pointer.held || pointer.clicked) => {
                self.draw_stroke(tile);
                ui.ctx().request_repaint();
            }
            Some(tile) if pointer.clicked && self.interface.state.tool.is_some() => {
                if let Some(command) = self.command_at(tile) {
                    // What cannot be done is explained under the tool.
                    let _ = self.sim.apply(command);
                    ui.ctx().request_repaint();
                }
            }
            // With nothing in hand, a click opens the card of what is there, or closes the one open.
            Some(_) if pointer.clicked => {
                let seconds = self.interface.state.clock;
                let found = self
                    .pointed
                    .and_then(|at| village::subject_at(&self.sim, &self.sprites, at, seconds, self.moment()));

                self.interface.state.look = found;
                self.interface.state.follow = false;
                ui.ctx().request_repaint();
            }
            _ => {}
        }

        if !pointer.held {
            self.order_route();
            self.stroke = None;
        }
    }

    /// Carries the tool along under a held button, a tile at a time.
    fn draw_stroke(&mut self, tile: Tile) {
        let (from, lifting) = self
            .stroke
            .unwrap_or((tile, self.sim.grid.marked.contains(&tile)));
        let steps = (tile.x - from.x).abs().max((tile.y - from.y).abs());
        let first = i64::from(self.stroke.is_some());

        for step in first..=steps {
            let along = |a: i64, b: i64| {
                if steps == 0 {
                    a
                } else {
                    a + ((b - a) as f64 * step as f64 / steps as f64).round() as i64
                }
            };
            let tile = Tile::new(along(from.x, tile.x), along(from.y, tile.y));

            // A stroke that began on a mark takes marks away, and otherwise only adds them.
            if self.interface.state.tool == Some(Tool::Clear)
                && self.sim.grid.marked.contains(&tile) != lifting
            {
                continue;
            }

            let command = self.command_at(tile);

            // A building is only taken down by a click of its own, never in passing.
            let ordered = |tile| matches!(self.sim.grid.plans.get(&tile), Some(Plan::TakeUp));

            match command {
                Some(Command::Remove { .. }) if steps > 0 || self.stroke.is_some() => {}
                Some(Command::TakeUp { tile }) if ordered(tile) => {}
                Some(command) => {
                    // What cannot be done on a tile is simply passed over.
                    let _ = self.sim.apply(command);
                }
                None => {}
            }
        }

        self.stroke = Some((tile, lifting));
    }

    /// Whether the tool in hand is drawn along rather than set down once.
    fn paints(&self) -> bool {
        matches!(
            self.interface.state.tool,
            Some(Tool::Lay(_) | Tool::Clear | Tool::Remove)
        )
    }

    fn world(&mut self, ui: &mut egui::Ui) -> (egui::Rect, world_view::Pointer) {
        let mut drawn = if self.bare {
            Village::default()
        } else {
            village::village(&self.sim, self.moment())
        };
        let hand = self.in_hand();

        // While chaos is being looked into, the land shows where it gathers.
        if self.interface.state.panel == Some(Panel::Chaos) {
            drawn.ground.extend(village::heat(&self.sim));
        }

        let (outlines, hovered) = self.outlines(&hand, self.interface.state.clock);

        drawn.ground.extend(self.rings());

        drawn.ground.extend(hand.ground);
        drawn.standing.extend(hand.standing);
        drawn.air.extend(hand.air);
        drawn.marks.extend(hand.marks);

        let pointed = self.interface.state.tool.and_then(|_| self.tile_pointed_at());

        let bare = self.bare;
        let paints = self.paints();
        let light = if self.bare {
            [255; 3]
        } else {
            village::daylight(
                civ_sim::calendar::hour(self.sim.elapsed),
                civ_sim::sky::sun(self.sim.season()),
                self.sim.sky.cloud(),
            )
        };
        let grid = &self.sim.grid;
        let hidden = move |kind: PlantKind, x, y| bare || grid.is_plant_removed(kind, x, y);
        let mut things = world_view::Things {
            paving: &mut self.paving,
            sim: (!bare).then_some(&self.sim),
            sprites: &self.sprites,
            ground: &drawn.ground,
            standing: &drawn.standing,
            air: &drawn.air,
            outlines: &outlines,
            hidden: &hidden,
            paints,
            cloud: self.interface.state.cloud,
            marks: &drawn.marks,
            grid: pointed,
            running: self.interface.state.speed > 0 && self.interface.state.panel != Some(Panel::Menu),
            seconds: self.interface.state.clock,
            chaos: if bare {
                0.0
            } else {
                (self.sim.chaos.level / 100.0) as f32
            },
            light,
        };

        egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ui, |ui| {
                let area = ui.available_rect_before_wrap();
                let pointer = self
                    .controls
                    .show(ui, &mut self.camera, &mut self.ground, &mut things);

                if hovered && pointer.at.is_some() {
                    ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
                }

                (area, pointer)
            })
            .inner
    }
}

impl eframe::App for App {
    fn on_exit(&mut self) {
        self.save();
    }

    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let seconds = f64::from(ui.input(|input| input.stable_dt)).min(0.25);

        self.note_drawing();

        self.advance(seconds);
        self.keep(seconds);
        self.ground
            .change(&self.sim.seed, self.sim.season(), self.sim.clearings());

        if self.bare {
            self.world(ui);

            return;
        }

        self.model.follow(&self.sim);

        if !self.model.inspect(&self.sim, self.interface.state.look) {
            // It is gone while being looked at.
            self.interface.state.look = None;
        }

        // The view goes with whoever is being followed.
        if self.interface.state.follow {
            match self.interface.state.look {
                Some(subject @ (Subject::Person(_) | Subject::Beast(_))) => {
                    if let Some(at) = self.place_of(subject) {
                        self.camera.go_to(at.0, at.1);
                    }
                }
                _ => self.interface.state.follow = false,
            }
        }

        if let Some(trouble) = self.trouble {
            self.model.messages.push(Message {
                text: trouble.to_owned(),
                bad: true,
                at: 0,
                about: None,
            });
        }

        self.interface.top(ui, &self.model);

        let (area, pointer) = self.world(ui);

        // The country being looked at comes to life.
        let (x, y) = self.camera.heading();
        let tile = Tile::new((x as i64).div_euclid(TILE), (y as i64).div_euclid(TILE));
        let _ = self.sim.apply(Command::Watch { tile });

        self.pointed = pointer.at;

        self.act(ui, pointer);

        // Why the thing in hand cannot go where it is pointed.
        let note = match self.interface.state.tool {
            Some(Tool::Build(_)) => self
                .tile_pointed_at()
                .and_then(|tile| self.command_at(tile))
                .and_then(|command| self.sim.check(&command).err()),
            Some(Tool::Lay(_) | Tool::Clear | Tool::Remove) | None => None,
        };
        let requests = self
            .interface
            .over(ui.ctx(), area, &self.model, note.map(civ_sim::Blocked::reason));

        for request in requests {
            match request {
                Request::Reassign { job, into } => {
                    // The buttons are greyed out when nobody can be moved.
                    let _ = self.sim.apply(Command::Reassign { job, into });
                }
                Request::NewCamp => self.found_camp(),
                Request::Rift { id, dealing } => {
                    // The buttons are greyed out when it cannot be done.
                    let _ = self.sim.apply(Command::Rift { id, dealing });
                }
                Request::Look(subject) => self.look_at(subject),
                Request::Assign { who, job } => {
                    // Jobs not yet known cannot be picked.
                    let _ = self.sim.apply(Command::Assign { who, job });
                }
                Request::Order(command) => {
                    // The buttons are greyed out when it cannot be done.
                    let _ = self.sim.apply(command);
                }
                Request::Remove(id) => {
                    let _ = self.sim.apply(Command::Remove { id });
                }
                Request::Deed(deed) => {
                    // The button is greyed out when it cannot be done.
                    let _ = self.sim.apply(Command::Deed(deed));
                }
                Request::Quit => ui.ctx().send_viewport_cmd(egui::ViewportCommand::Close),
            }

            ui.ctx().request_repaint();
        }
    }
}

#[cfg(test)]
mod tests;
