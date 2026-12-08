//! The window: a bar of controls over the world.

use std::sync::Arc;

use civ_content::season::Season;
use civ_render::{Renderer, camera::Camera, ground::Ground, preview, sprites::Sprites};
use civ_world::{TILE, generator::WorldGen};
use eframe::egui;

use crate::world_view;

const FIRST_SEED: &str = "civ";
const FIRST_ZOOM: u32 = 3;

pub(crate) struct App {
    seed: String,
    /// What is typed in the seed box, which becomes the seed when entered.
    typed: String,
    season: Season,
    camera: Camera,
    controls: world_view::Controls,
    ground: Ground,
    /// For answering what lies under the pointer.
    world: WorldGen,
    sprites: Arc<Sprites>,
    /// Whether the tents and the walker are shown.
    preview: bool,
    plants: bool,
}

/// The world position of the first meadow, in art pixels.
fn meadow(world: &WorldGen) -> (i64, i64) {
    let (x, y) = world.first_meadow(preview::ROOM.0, preview::ROOM.1);

    (x * TILE, y * TILE)
}

fn starting_camera(world: &WorldGen, zoom: u32) -> Camera {
    let (x, y) = meadow(world);

    Camera::new(x as f64, y as f64, zoom)
}

impl App {
    pub(crate) fn new(context: &eframe::CreationContext<'_>) -> Result<Self, &'static str> {
        let graphics = context
            .wgpu_render_state
            .as_ref()
            .ok_or("CiV needs a graphics card that wgpu can use")?;
        let renderer = Renderer::new(&graphics.device, graphics.target_format);

        graphics.renderer.write().callback_resources.insert(renderer);

        let world = WorldGen::new(FIRST_SEED);

        Ok(Self {
            seed: FIRST_SEED.to_owned(),
            typed: FIRST_SEED.to_owned(),
            season: Season::Summer,
            camera: starting_camera(&world, FIRST_ZOOM),
            controls: world_view::Controls::default(),
            ground: Ground::new(FIRST_SEED, Season::Summer),
            world,
            sprites: Arc::default(),
            preview: true,
            plants: true,
        })
    }

    fn change_seed(&mut self) {
        let seed = self.typed.trim();

        if !seed.is_empty() && seed != self.seed {
            seed.clone_into(&mut self.seed);
            self.world = WorldGen::new(&self.seed);
            self.camera = starting_camera(&self.world, self.camera.zoom());
        }
    }

    fn bar(&mut self, ui: &mut egui::Ui) {
        ui.horizontal(|ui| {
            ui.label("Seed");

            let entry = ui.add(egui::TextEdit::singleline(&mut self.typed).desired_width(120.0));

            if entry.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter)) {
                self.change_seed();
            }

            ui.separator();

            for season in Season::ALL {
                ui.selectable_value(&mut self.season, season, season.name());
            }

            ui.separator();
            ui.checkbox(&mut self.plants, "Plants");
            ui.checkbox(&mut self.preview, "Preview");
            ui.separator();
            ui.label(format!("Zoom {}×", self.camera.zoom()));

            if let Some((x, y)) = self.controls.pointed_at() {
                let (tile_x, tile_y) = ((x / TILE as f64).floor() as i64, (y / TILE as f64).floor() as i64);

                ui.separator();
                ui.label(format!(
                    "{tile_x}, {tile_y}: {}",
                    self.world.biome_at(tile_x, tile_y).def().name
                ));
            }
        });
    }
}

impl eframe::App for App {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        egui::Panel::top("bar").show(ui, |ui| self.bar(ui));
        self.ground.change(&self.seed, self.season);

        let spot = meadow(&self.world);
        let standing = if self.preview {
            preview::placed(spot, ui.input(|input| input.time))
        } else {
            Vec::new()
        };
        let preview_on = self.preview;
        let hidden = move |x, y| preview_on && preview::crowds(spot, x, y);

        egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ui, |ui| {
                let things = world_view::Things {
                    sprites: &self.sprites,
                    standing: &standing,
                    plants: self.plants,
                    hidden: &hidden,
                };

                self.controls
                    .show(ui, &mut self.camera, &mut self.ground, &things);
            });
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use civ_render::ground::make_chunk;
    use civ_world::chunk::CHUNK_PX;
    use egui_kittest::{Harness, kittest::Queryable};

    use super::*;

    /// The whole program in a window that is never shown, at a display scaling such as Windows uses.
    fn window(scaling: f32) -> Harness<'static, App> {
        let mut harness = Harness::builder()
            .with_size(egui::vec2(640.0, 400.0))
            .with_pixels_per_point(scaling)
            .wgpu()
            .build_eframe(|context| App::new(context).expect("a graphics adapter"));

        // These tests compare the window with the ground, so nothing stands on it.
        harness.state_mut().preview = false;
        harness.state_mut().plants = false;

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

    #[test]
    fn the_window_shows_the_ground_pixel_for_pixel_at_any_display_scaling() {
        if std::env::var_os("CIV_SKIP_GPU").is_some() {
            return;
        }

        for scaling in [1.0, 1.25, 1.5] {
            let mut harness = window(scaling);
            let drawn = harness.state().controls.drawn().expect("something was drawn");
            let image = harness.render().expect("the window can be rendered");

            if let Some(folder) = std::env::var_os("CIV_SHOTS") {
                let path = std::path::Path::new(&folder).join(format!("app-{scaling}.png"));

                image.save(path).expect("the screenshot can be written");
            }

            // Screen pixels spread over the world, each compared with the art pixel it should show.
            let mut chunks = std::collections::BTreeMap::new();

            for step in 0..400_u32 {
                let x = (step * 37) % drawn.view.size.0;
                let y = (step * 53) % drawn.view.size.1;
                let zoom = drawn.view.zoom;
                let art_x = drawn.view.left + i64::from((x + drawn.view.shift.0) / zoom);
                let art_y = drawn.view.top + i64::from((y + drawn.view.shift.1) / zoom);
                let place = (art_x.div_euclid(CHUNK_PX), art_y.div_euclid(CHUNK_PX));
                let chunk = chunks
                    .entry(place)
                    .or_insert_with(|| make_chunk(FIRST_SEED, place.0, place.1, Season::Summer));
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
        if std::env::var_os("CIV_SKIP_GPU").is_some() {
            return;
        }

        let mut harness = window(1.0);

        harness.key_press(egui::Key::E);
        harness.run_steps(2);
        assert_eq!(harness.state().camera.zoom(), FIRST_ZOOM + 1);

        harness.get_by_role(egui::accesskit::Role::TextInput).focus();
        harness.run_steps(2);
        harness.key_press(egui::Key::E);
        harness.run_steps(2);
        assert_eq!(harness.state().camera.zoom(), FIRST_ZOOM + 1);
    }
}
