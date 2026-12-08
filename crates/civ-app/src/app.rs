//! The window: one run of the game, drawn, with the interface over it.

use std::sync::Arc;

use civ_content::plant::PlantKind;
use civ_render::{
    Renderer,
    camera::Camera,
    ground::Ground,
    sprites::{Placed, Sprite, Sprites},
    village::{self, Village},
};
use civ_sim::{
    Command, STEP_SECONDS, Sim, Tile,
    grid::{Plan, footprint_at},
};
use civ_world::TILE;
use eframe::egui;

use crate::{
    report::Report,
    saves::{Found, Saves},
    ui::{Interface, Model, Panel, Request, Subject, Tool},
    world_view,
};

const FIRST_SEED: &str = "civ";
const FIRST_ZOOM: u32 = 3;
/// How often the game saves itself, in seconds of real time.
const SAVE_EVERY: f64 = 30.0;
/// The most steps one frame will catch up, so that a stall does not become a longer one.
const MOST_STEPS: u32 = 40;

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

    /// Lets time pass at the speed chosen. The menu holds it still.
    fn advance(&mut self, seconds: f64) {
        let speed = if self.interface.state.panel == Some(Panel::Menu) {
            0
        } else {
            self.interface.state.speed
        };

        self.owed += seconds * f64::from(speed);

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

    /// What a click at a spot of the world, in art pixels, is on: somebody out of doors, something broken
    /// out, or a building, in that order.
    fn subject_at(&self, (x, y): (f64, f64), tile: Tile) -> Option<Subject> {
        // A person is drawn from a little below the middle of their tile up to their head.
        let person = self.sim.people.iter().find(|villager| {
            villager.indoors.is_none()
                && (x - villager.walker.x).abs() <= 8.0
                && (-22.0..=6.0).contains(&(y - villager.walker.y))
        });
        let rift =
            || {
                self.sim.chaos.rifts.list.iter().find(|rift| {
                    (tile.x - rift.tile.x).abs() <= 1 && (-2..=1).contains(&(tile.y - rift.tile.y))
                })
            };
        // A roof stands over the tile behind its building.
        let building = || {
            self.sim
                .grid
                .building_at(tile)
                .or_else(|| self.sim.grid.building_at(tile.moved(0, 1)))
        };

        person
            .map(|villager| Subject::Person(villager.id))
            .or_else(|| rift().map(|rift| Subject::Rift(rift.id)))
            .or_else(|| building().map(|building| Subject::Building(building.id)))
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
                .map(|villager| (villager.walker.x, villager.walker.y)),
            Subject::Building(id) => self.sim.grid.buildings.get(&id).map(|building| {
                middle(Tile::new(
                    building.area.x + building.area.width / 2,
                    building.area.y + building.area.height / 2,
                ))
            }),
            Subject::Rift(id) => self.sim.rift(id).map(|rift| middle(rift.tile)),
        }
    }

    fn look_at(&mut self, subject: Subject) {
        let Some(at) = self.place_of(subject) else {
            return;
        };

        (self.camera.x, self.camera.y) = at;
        self.interface.state.panel = None;
        self.interface.state.look = Some(subject);
        self.interface.state.follow = false;
    }

    /// The squares under what is looked at, so that it can be told from its neighbours.
    fn chosen(&self) -> Vec<Placed> {
        let tiles: Vec<Tile> = match self.interface.state.look {
            Some(Subject::Building(id)) => self
                .sim
                .grid
                .buildings
                .get(&id)
                .map_or_else(Vec::new, |building| building.area.tiles().collect()),
            Some(Subject::Person(id)) => self
                .sim
                .people
                .iter()
                .find(|villager| villager.id == id && villager.indoors.is_none())
                .map_or_else(Vec::new, |villager| vec![villager.walker.tile()]),
            Some(Subject::Rift(id)) => self.sim.rift(id).map_or_else(Vec::new, |rift| vec![rift.tile]),
            None => Vec::new(),
        };

        tiles
            .into_iter()
            .map(|tile| {
                let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

                square.tint = [255, 235, 150, 150];

                square
            })
            .collect()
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
        let square = |tile: Tile, tint| {
            let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

            square.tint = tint;

            square
        };
        let on = |tiles: Vec<Placed>| Village {
            ground: tiles,
            standing: Vec::new(),
        };

        match self.interface.state.tool {
            Some(Tool::Build(kind)) => {
                let area = footprint_at(kind, tile, facing);
                let fits = self.sim.check(&Command::Place { kind, area, facing }).is_ok();

                village::ghost(kind, area, facing, fits)
            }
            Some(Tool::Remove) => match self.sim.grid.building_at(tile) {
                Some(building) => on(building
                    .area
                    .tiles()
                    .map(|tile| square(tile, [240, 100, 90, 200]))
                    .collect()),
                None => on(vec![square(tile, [240, 100, 90, 200])]),
            },
            Some(Tool::Lay(_)) => on(vec![square(tile, [235, 200, 140, 220])]),
            Some(Tool::Clear) => on(vec![square(tile, [250, 160, 80, 220])]),
            None => Village::default(),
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
            village::village(&self.sim)
        };
        let hand = self.in_hand();

        // While chaos is being looked into, the land shows where it gathers.
        if self.interface.state.panel == Some(Panel::Chaos) {
            drawn.ground.extend(village::heat(&self.sim));
        }

        drawn.ground.extend(self.chosen());
        drawn.ground.extend(hand.ground);
        drawn.standing.extend(hand.standing);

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
        let things = world_view::Things {
            sprites: &self.sprites,
            ground: &drawn.ground,
            standing: &drawn.standing,
            hidden: &hidden,
            paints,
            light,
        };

        egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ui, |ui| {
                let area = ui.available_rect_before_wrap();
                let pointer = self
                    .controls
                    .show(ui, &mut self.camera, &mut self.ground, &things);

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
                Some(subject @ Subject::Person(_)) => {
                    if let Some(at) = self.place_of(subject) {
                        (self.camera.x, self.camera.y) = at;
                    }
                }
                _ => self.interface.state.follow = false,
            }
        }

        if let Some(trouble) = self.trouble {
            self.model.messages.push((trouble.to_owned(), true));
        }

        self.interface.top(ui, &self.model);

        let (area, pointer) = self.world(ui);

        self.pointed = pointer.at;

        if pointer.dropped {
            self.interface.state.tool = None;
        }

        match self.tile_pointed_at() {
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
            Some(tile) if pointer.clicked => {
                let found = self.pointed.and_then(|at| self.subject_at(at, tile));

                self.interface.state.look = found;
                self.interface.state.follow = false;
                ui.ctx().request_repaint();
            }
            _ => {}
        }

        if !pointer.held {
            self.stroke = None;
        }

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
