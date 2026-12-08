//! The window: the interface over the world.

use std::sync::Arc;

use civ_content::season::Season;
use civ_render::{Renderer, camera::Camera, ground::Ground, preview, sprites::Sprites};
use civ_world::{TILE, generator::WorldGen};
use eframe::egui;

use crate::{
    ui::{Interface, Model, Request, World},
    world_view,
};

const FIRST_SEED: &str = "civ";
const FIRST_ZOOM: u32 = 3;

pub(crate) struct App {
    seed: String,
    /// What the menu can change about the world.
    world: World,
    camera: Camera,
    controls: world_view::Controls,
    ground: Ground,
    generator: WorldGen,
    sprites: Arc<Sprites>,
    interface: Interface,
    model: Model,
    /// Whether the interface is drawn. The tests of the picture of the world turn it off.
    shows_interface: bool,
}

/// The world position of the first meadow, in art pixels.
fn meadow(world: &WorldGen) -> (i64, i64) {
    let (x, y) = world.first_meadow(preview::ROOM.0, preview::ROOM.1);

    (x * TILE, y * TILE)
}

fn starting_camera(world: &WorldGen, zoom: u32) -> Camera {
    let (x, y) = meadow(world);

    // A little above the spot, where the tallest things on it stand.
    Camera::new(x as f64, (y - TILE) as f64, zoom)
}

impl App {
    pub(crate) fn new(context: &eframe::CreationContext<'_>) -> Result<Self, &'static str> {
        let graphics = context
            .wgpu_render_state
            .as_ref()
            .ok_or("CiV needs a graphics card that wgpu can use")?;
        let renderer = Renderer::new(&graphics.device, graphics.target_format);

        graphics.renderer.write().callback_resources.insert(renderer);

        let generator = WorldGen::new(FIRST_SEED);
        let sprites = Arc::new(Sprites::default());
        let world = World {
            seed: FIRST_SEED.to_owned(),
            season: Season::Summer,
            plants: true,
            preview: true,
        };

        Ok(Self {
            seed: FIRST_SEED.to_owned(),
            world,
            camera: starting_camera(&generator, FIRST_ZOOM),
            controls: world_view::Controls::default(),
            ground: Ground::new(FIRST_SEED, Season::Summer),
            generator,
            interface: Interface::new(&context.egui_ctx, &sprites),
            sprites,
            model: Model::made_up(),
            shows_interface: true,
        })
    }

    fn change_seed(&mut self) {
        let seed = self.world.seed.trim();

        if !seed.is_empty() && seed != self.seed {
            seed.clone_into(&mut self.seed);
            self.generator = WorldGen::new(&self.seed);
            self.camera = starting_camera(&self.generator, self.camera.zoom());
        }
    }

    fn world(&mut self, ui: &mut egui::Ui) -> egui::Rect {
        let spot = meadow(&self.generator);
        let standing = if self.world.preview {
            preview::placed(spot, ui.input(|input| input.time))
        } else {
            Vec::new()
        };
        let preview_on = self.world.preview;
        let hidden = move |x, y| preview_on && preview::crowds(spot, x, y);

        egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ui, |ui| {
                let things = world_view::Things {
                    sprites: &self.sprites,
                    standing: &standing,
                    plants: self.world.plants,
                    hidden: &hidden,
                };
                let area = ui.available_rect_before_wrap();

                if self
                    .controls
                    .show(ui, &mut self.camera, &mut self.ground, &things)
                {
                    self.interface.state.tool = None;
                }

                area
            })
            .inner
    }
}

impl eframe::App for App {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        self.ground.change(&self.seed, self.world.season);

        if !self.shows_interface {
            self.world(ui);

            return;
        }

        self.interface.top(ui, &self.model, self.world.season);

        let area = self.world(ui);
        let requests = self.interface.over(ui.ctx(), area, &self.model, &mut self.world);

        for request in requests {
            match request {
                Request::Reassign { job, into } => self.model.reassign(job, into),
                Request::NewSeed => self.change_seed(),
                Request::Quit => ui.ctx().send_viewport_cmd(egui::ViewportCommand::Close),
            }

            ui.ctx().request_repaint();
        }
    }
}

#[cfg(test)]
mod tests;
