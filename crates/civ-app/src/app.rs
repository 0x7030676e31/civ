//! The window: one run of the game, drawn, with the interface over it.

use std::sync::Arc;

use civ_content::{facing::Facing, plant::PlantKind};
use civ_render::{
    Renderer,
    camera::Camera,
    ground::Ground,
    sprites::{Placed, Sprite, Sprites},
    village::{self, Village},
};
use civ_sim::{Command, STEP_SECONDS, Sim, Tile, grid::footprint_at};
use civ_world::TILE;
use eframe::egui;

use crate::{
    ui::{Interface, Model, Panel, Request, Tool},
    world_view,
};

const FIRST_SEED: &str = "civ";
const FIRST_ZOOM: u32 = 3;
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
    /// Time owed to the sim that does not yet make a whole step.
    owed: f64,
    /// Only the untouched ground is drawn, with no interface. For the tests of the picture.
    bare: bool,
}

/// The camera over a camp.
fn over(sim: &Sim, zoom: u32) -> Camera {
    // A little below the site, as the camp reaches further that way.
    Camera::new((sim.site.x * TILE) as f64, (sim.site.y * TILE + 8) as f64, zoom)
}

impl App {
    pub(crate) fn new(context: &eframe::CreationContext<'_>) -> Result<Self, &'static str> {
        let graphics = context
            .wgpu_render_state
            .as_ref()
            .ok_or("CiV needs a graphics card that wgpu can use")?;
        let renderer = Renderer::new(&graphics.device, graphics.target_format);

        graphics.renderer.write().callback_resources.insert(renderer);

        let sim = Sim::new(FIRST_SEED);
        let sprites = Arc::new(Sprites::default());
        let mut interface = Interface::new(&context.egui_ctx, &sprites);

        FIRST_SEED.clone_into(&mut interface.seed);

        Ok(Self {
            camera: over(&sim, FIRST_ZOOM),
            ground: Ground::new(FIRST_SEED, sim.season()),
            controls: world_view::Controls::default(),
            interface,
            model: Model::new(),
            sim,
            sprites,
            pointed: None,
            owed: 0.0,
            bare: false,
        })
    }

    fn found_camp(&mut self) {
        let seed = self.interface.seed.trim();

        if !seed.is_empty() {
            self.sim = Sim::new(seed);
            self.camera = over(&self.sim, self.camera.zoom());
            self.model = Model::new();
            self.interface.state.panel = None;
            self.interface.state.tool = None;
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

    /// What the tool in hand would do where the pointer is: the command, and what to draw for it.
    fn in_hand(&self) -> (Option<Command>, Village) {
        let nothing = (None, Village::default());
        let Some(tile) = self.tile_pointed_at() else {
            return nothing;
        };
        let facing: Facing = self.interface.state.facing;

        match self.interface.state.tool {
            Some(Tool::Build(kind)) => {
                let area = footprint_at(kind, tile, facing);
                let command = Command::Place { kind, area, facing };
                let fits = self.sim.check(&command).is_ok();

                (Some(command), village::ghost(kind, area, facing, fits))
            }
            Some(Tool::Remove) => {
                let Some(building) = self.sim.grid.building_at(tile) else {
                    return nothing;
                };
                let marked = building
                    .area
                    .tiles()
                    .map(|tile| {
                        let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

                        square.tint = [240, 100, 90, 200];

                        square
                    })
                    .collect();
                let shown = Village {
                    ground: marked,
                    standing: Vec::new(),
                };

                (Some(Command::Remove { id: building.id }), shown)
            }
            Some(Tool::Lay(_) | Tool::Clear) | None => nothing,
        }
    }

    fn world(&mut self, ui: &mut egui::Ui) -> (egui::Rect, world_view::Pointer) {
        let mut drawn = if self.bare {
            Village::default()
        } else {
            village::village(&self.sim)
        };
        let (_, hand) = self.in_hand();

        drawn.ground.extend(hand.ground);
        drawn.standing.extend(hand.standing);

        let bare = self.bare;
        let grid = &self.sim.grid;
        let hidden = move |kind: PlantKind, x, y| bare || grid.is_plant_removed(kind, x, y);
        let things = world_view::Things {
            sprites: &self.sprites,
            ground: &drawn.ground,
            standing: &drawn.standing,
            hidden: &hidden,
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
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let seconds = f64::from(ui.input(|input| input.stable_dt)).min(0.25);

        self.advance(seconds);
        self.ground
            .change(&self.sim.seed, self.sim.season(), self.sim.clearings());

        if self.bare {
            self.world(ui);

            return;
        }

        self.model.follow(&self.sim);
        self.interface.top(ui, &self.model);

        let (area, pointer) = self.world(ui);

        self.pointed = pointer.at;

        if pointer.dropped {
            self.interface.state.tool = None;
        }

        let (command, _) = self.in_hand();

        if pointer.clicked
            && let Some(command) = command
            && self.sim.apply(command).is_ok()
        {
            ui.ctx().request_repaint();
        }

        // Why the thing in hand cannot go where it is pointed.
        let note = command.and_then(|command| self.sim.check(&command).err());
        let requests = self
            .interface
            .over(ui.ctx(), area, &self.model, note.map(civ_sim::Blocked::reason));

        for request in requests {
            match request {
                Request::Reassign { job, into } => self.model.reassign(job, into),
                Request::NewCamp => self.found_camp(),
                Request::Quit => ui.ctx().send_viewport_cmd(egui::ViewportCommand::Close),
            }

            ui.ctx().request_repaint();
        }
    }
}

#[cfg(test)]
mod tests;
