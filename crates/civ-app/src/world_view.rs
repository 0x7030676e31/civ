//! The part of the window the world is shown in, and how it is steered.

use std::{sync::Arc, time::Duration};

use civ_render::{
    Haze, Lamps, Quad, Renderer, TextureKey,
    camera::{Camera, View},
    effects,
    ground::{Ground, KEPT, Land},
    paving::{Patch, Paving},
    scene,
    sprites::{Placed, Sprites},
    village::{self, Mark},
};
use civ_sim::{Sim, Tile};
use eframe::{egui, egui_wgpu, wgpu};
/// Points of smooth scrolling that count as one notch of a wheel.
const NOTCH: f32 = 50.0;
/// How often the picture is drawn again while time stands still and fires still flicker.
const MOVING_FRAME: Duration = Duration::from_millis(33);

/// What stands on the ground this frame.
pub(crate) struct Things<'a> {
    /// The paintwork of roads and floors, and the run it follows; none for the bare land.
    pub(crate) paving: &'a mut Paving,
    pub(crate) sim: Option<&'a Sim>,
    pub(crate) sprites: &'a Arc<Sprites>,
    /// What lies flat on the ground, drawn in the order given.
    pub(crate) ground: &'a [Placed],
    pub(crate) standing: &'a [Placed],
    /// What is on the wing, drawn over what stands.
    pub(crate) air: &'a [Placed],
    /// What is to be outlined, over everything and unlit, each in its tint.
    pub(crate) outlines: &'a [Placed],
    /// Which plants are not to be drawn.
    pub(crate) hidden: scene::Hidden<'a>,
    /// Whether the main button draws with a tool, leaving the others to move the view.
    pub(crate) paints: bool,
    /// Whether time is passing, when the picture is drawn afresh every time the screen is.
    pub(crate) running: bool,
    /// What everything that moves for show goes by. It stands still while the game does.
    pub(crate) seconds: f64,
    /// Whether the cloud over the unknown is drawn.
    pub(crate) cloud: bool,
    /// Tiles picked out, and with a tool in hand the tile about which the grid's corners are dotted.
    pub(crate) marks: &'a [Mark],
    pub(crate) grid: Option<Tile>,
    /// The colour of the light on everything.
    pub(crate) light: [u8; 3],
    /// How badly chaos tears at the picture, from 0 to 1.
    pub(crate) chaos: f32,
}

/// How far from the pointer the corners of the grid are dotted, in tiles.
const GRID_REACH: i64 = 7;

/// Draws on the screen over the picture of the world, following the lie of the land.
struct Onto<'a> {
    view: &'a View,
    origin: (i32, i32),
    /// Screen pixels to a point.
    scale: f32,
    painter: egui::Painter,
}

impl<'a> Onto<'a> {
    fn new(view: &'a View, origin: (i32, i32), scale: f32, painter: egui::Painter) -> Self {
        Self {
            view,
            origin,
            scale,
            painter,
        }
    }

    /// The tiles picked out and the dots of the grid, where there is a run for them to follow.
    fn over(&self, things: &Things<'_>) {
        let Some(sim) = things.sim else {
            return;
        };

        self.marks(sim, things.marks);

        if let Some(about) = things.grid {
            self.grid(sim, about);
        }
    }

    /// The point of the window at which a spot of the world, in art pixels, is shown.
    fn point(&self, (x, y): (i64, i64)) -> egui::Pos2 {
        let screen = |art: i64, first: i64, shift: u32, origin: i32| {
            ((art - first) as f64 * self.view.zoom - f64::from(shift) + f64::from(origin)) as f32
        };

        egui::pos2(
            screen(x, self.view.left, self.view.shift.0, self.origin.0) / self.scale,
            screen(y, self.view.top, self.view.shift.1, self.origin.1) / self.scale,
        )
    }

    /// Each marked tile as a patch with its corners on the ground, and a line about it.
    fn marks(&self, sim: &Sim, marks: &[Mark]) {
        let wide = (self.view.zoom as f32 / self.scale).max(1.0);

        for &Mark { tile, colour } in marks {
            let corners = [(0, 0), (1, 0), (1, 1), (0, 1)]
                .map(|(dx, dy)| self.point(village::corner(sim, tile.x + dx, tile.y + dy)));

            if !corners.iter().any(|&at| self.painter.clip_rect().contains(at)) {
                continue;
            }

            let [r, g, b, a] = colour;
            let fill = egui::Color32::from_rgba_unmultiplied(r, g, b, a);
            let line = egui::Color32::from_rgba_unmultiplied(r, g, b, a.saturating_mul(2));
            // A hairline is left between neighbouring tiles.
            let middle = corners
                .iter()
                .fold(egui::Vec2::ZERO, |sum, at| sum + at.to_vec2())
                / 4.0;
            let inset: Vec<egui::Pos2> = corners
                .iter()
                .map(|&at| at + (middle - at.to_vec2()) * 0.06)
                .collect();

            self.painter.add(egui::Shape::convex_polygon(
                inset,
                fill,
                egui::Stroke::new(wide * 0.5, line),
            ));
        }
    }

    /// A dot on each corner of the grid about a tile, fainter the farther off.
    fn grid(&self, sim: &Sim, about: Tile) {
        let side = (self.view.zoom as f32 / self.scale).max(1.0);

        for dy in -GRID_REACH..=GRID_REACH {
            for dx in -GRID_REACH..=GRID_REACH {
                let strength = 1.0 - (dx as f32).hypot(dy as f32) / GRID_REACH as f32;

                if strength <= 0.0 {
                    continue;
                }

                let at = self.point(village::corner(sim, about.x + dx, about.y + dy));
                let alpha = (strength * 200.0) as u8;

                // A dark edge, so that a dot shows on snow as well as on grass.
                let dot = |side: f32, [r, g, b]: [u8; 3]| {
                    self.painter.rect_filled(
                        egui::Rect::from_center_size(at, egui::vec2(side, side)),
                        egui::CornerRadius::ZERO,
                        egui::Color32::from_rgba_unmultiplied(r, g, b, alpha),
                    );
                };

                dot(side * 2.0, [46, 31, 46]);
                dot(side, [248, 242, 230]);
            }
        }
    }
}

/// What the pointer did over the world.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Pointer {
    /// The spot of the world under it, in art pixels.
    pub(crate) at: Option<(f64, f64)>,
    pub(crate) clicked: bool,
    /// The main button is down on the world.
    pub(crate) held: bool,
    /// A click of the other button, which puts down whatever is in hand.
    pub(crate) dropped: bool,
}

#[derive(Debug, Default)]
pub(crate) struct Controls {
    scrolled: f32,
    /// What was last drawn, for the tests to check the picture against.
    #[cfg(test)]
    drawn: Option<Drawn>,
}

/// Where in the window the world was drawn, what view of it, and whether ground was still being made.
#[cfg(test)]
#[derive(Debug, Clone, Copy)]
pub(crate) struct Drawn {
    pub(crate) origin: (i32, i32),
    pub(crate) view: View,
    pub(crate) waiting: bool,
}

/// A rectangle in screen pixels, rounded exactly as egui rounds the viewport it gives to drawing code.
fn pixels(rect: egui::Rect, scale: f32) -> ((i32, i32), (u32, u32)) {
    let left = (scale * rect.min.x).round() as i32;
    let top = (scale * rect.min.y).round() as i32;
    let right = (scale * rect.max.x).round() as i32;
    let bottom = (scale * rect.max.y).round() as i32;

    (
        (left, top),
        ((right - left).max(1) as u32, (bottom - top).max(1) as u32),
    )
}

impl Controls {
    #[cfg(test)]
    pub(crate) fn drawn(&self) -> Option<Drawn> {
        self.drawn
    }

    pub(crate) fn show(
        &mut self,
        ui: &mut egui::Ui,
        camera: &mut Camera,
        ground: &mut Ground,
        things: &mut Things<'_>,
    ) -> Pointer {
        let (rect, response) = ui.allocate_exact_size(ui.available_size(), egui::Sense::click_and_drag());
        let scale = ui.ctx().pixels_per_point();
        let (origin, size) = pixels(rect, scale);
        // The pointer in screen pixels from the corner of the world.
        let pointer = response.hover_pos().map(|at| {
            (
                f64::from(at.x * scale) - f64::from(origin.0),
                f64::from(at.y * scale) - f64::from(origin.1),
            )
        });

        let drags = if things.paints {
            response.dragged_by(egui::PointerButton::Secondary)
                || response.dragged_by(egui::PointerButton::Middle)
        } else {
            response.dragged()
        };

        if drags {
            let moved = response.drag_delta() * scale;

            camera.drag(f64::from(moved.x), f64::from(moved.y));
        }

        let moving = self.keys(ui, camera, pointer, size);
        let view = camera.view(size.0, size.1);

        let context = ui.ctx().clone();
        let coming = ground.update(&view, &move || context.request_repaint());
        let land = ground.visible(&view);
        let paving = things
            .sim
            .map_or_else(Vec::new, |sim| things.paving.visible(sim, &view));
        let Lit {
            over,
            rims,
            glows,
            ambient,
            haze,
        } = compose(things, &view, &land);
        let moves = !over.is_empty();

        let callback = WorldView {
            view,
            origin,
            light: ambient,
            glows,
            haze,
            chaos: things.chaos,
            seconds: things.seconds as f32,
            land,
            paving,
            sprites: Arc::clone(things.sprites),
            over,
            rims,
        };

        #[cfg(test)]
        {
            self.drawn = Some(Drawn {
                origin,
                view,
                waiting: coming,
            });
        }

        ui.painter()
            .add(egui_wgpu::Callback::new_paint_callback(rect, callback));

        Onto::new(&view, origin, scale, ui.painter().with_clip_rect(rect)).over(things);

        if moving || coming || things.running {
            ui.ctx().request_repaint();
        } else if moves {
            ui.ctx().request_repaint_after(MOVING_FRAME);
        }

        Pointer {
            at: pointer.map(|(x, y)| view.world_at(x, y)),
            clicked: response.clicked(),
            held: response.is_pointer_button_down_on() && ui.input(|input| input.pointer.primary_down()),
            dropped: response.secondary_clicked(),
        }
    }

    /// Applies the keyboard and the wheel and lets the camera move. Returns whether it is still moving.
    fn keys(
        &mut self,
        ui: &egui::Ui,
        camera: &mut Camera,
        pointer: Option<(f64, f64)>,
        (width, height): (u32, u32),
    ) -> bool {
        let typing = ui.ctx().text_edit_focused();
        let seconds = f64::from(ui.input(|input| input.stable_dt)).min(0.1);
        let held = |first: egui::Key, second: egui::Key| {
            !typing && ui.input(|input| input.key_down(first) || input.key_down(second))
        };
        let steer_x = i32::from(held(egui::Key::D, egui::Key::ArrowRight))
            - i32::from(held(egui::Key::A, egui::Key::ArrowLeft));
        let steer_y = i32::from(held(egui::Key::S, egui::Key::ArrowDown))
            - i32::from(held(egui::Key::W, egui::Key::ArrowUp));

        let mut notches = 0;

        if !typing {
            notches += i32::from(ui.input(|input| input.key_pressed(egui::Key::E)));
            notches -= i32::from(ui.input(|input| input.key_pressed(egui::Key::Q)));
        }

        // The wheel zooms about the pointer, the keys about the middle.
        let mut anchor = (f64::from(width) / 2.0, f64::from(height) / 2.0);

        if let Some(at) = pointer {
            for event in ui.input(|input| input.events.clone()) {
                if let egui::Event::MouseWheel { unit, delta, .. } = event {
                    self.scrolled += match unit {
                        egui::MouseWheelUnit::Point => delta.y / NOTCH,
                        egui::MouseWheelUnit::Line | egui::MouseWheelUnit::Page => delta.y,
                    };
                }
            }

            let whole = self.scrolled.trunc();

            if whole != 0.0 {
                self.scrolled -= whole;
                notches += whole as i32;
                anchor = at;
            }
        }

        if notches != 0 {
            camera.zoom_at(notches, anchor.0, anchor.1, width, height);
        }

        camera.update((f64::from(steer_x), f64::from(steer_y)), seconds)
    }
}

/// What the graphics card is asked to draw this frame.
/// What is drawn over the land, and the light on it.
struct Lit {
    over: Vec<Quad>,
    rims: Vec<Quad>,
    glows: Vec<Quad>,
    ambient: [u8; 3],
    haze: Haze,
}

/// Everything over the land at this moment, back to front: what lies on it, water, what stands, the air, the
/// weather and the unknown.
fn compose(things: &Things<'_>, view: &View, land: &[Land]) -> Lit {
    let seconds = things.seconds;
    let quad = |thing: Placed| things.sprites.quad(thing, seconds, 0.0);
    let air = things
        .sim
        .map(|sim| effects::air(sim, view, seconds, things.light));
    let (water, weather, lamps, ambient, haze) = match air {
        Some(air) => (air.water, air.over, air.glows, air.ambient, air.haze),
        None => (Vec::new(), Vec::new(), Vec::new(), things.light, Haze::default()),
    };
    let mut over: Vec<Quad> = water.into_iter().map(quad).collect();

    over.extend(things.ground.iter().map(|&thing| quad(thing)));
    over.extend(scene::standing(
        things.sprites,
        land,
        things.standing,
        view,
        seconds,
        things.hidden,
    ));
    over.extend(things.air.iter().map(|&thing| quad(thing)));
    over.extend(weather.into_iter().map(quad));

    // The unknown lies over everything.
    if let Some(sim) = things.sim.filter(|_| things.cloud) {
        over.extend(village::cloud(sim, view, seconds).into_iter().map(quad));
    }

    let rims: Vec<Quad> = things
        .outlines
        .iter()
        .map(|&thing| Quad {
            outline: true,
            ..quad(thing)
        })
        .collect();
    // An outline is lit however dark it is, or what is picked out would be lost in the night.
    let glows = lamps
        .into_iter()
        .map(quad)
        .chain(rims.iter().map(|&rim| Quad {
            tint: [255; 4],
            ..rim
        }))
        .collect();

    Lit {
        over,
        rims,
        glows,
        ambient,
        haze,
    }
}

struct WorldView {
    view: View,
    origin: (i32, i32),
    land: Vec<Land>,
    paving: Vec<Patch>,
    sprites: Arc<Sprites>,
    /// What lies on the ground and then what stands on it, farthest first.
    over: Vec<Quad>,
    rims: Vec<Quad>,
    light: [u8; 3],
    glows: Vec<Quad>,
    haze: Haze,
    chaos: f32,
    seconds: f32,
}

impl egui_wgpu::CallbackTrait for WorldView {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _screen: &egui_wgpu::ScreenDescriptor,
        encoder: &mut wgpu::CommandEncoder,
        resources: &mut egui_wgpu::CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        let Some(renderer) = resources.get_mut::<Renderer>() else {
            return Vec::new();
        };
        if !renderer.has(TextureKey::Atlas) {
            let (size, rgba) = self.sprites.atlas();

            renderer.upload(device, queue, TextureKey::Atlas, size, rgba);
        }

        let pictures = self.land.iter().flat_map(Land::pictures);

        for (key, size, rgba) in pictures.chain(self.paving.iter().map(Patch::picture)) {
            if !renderer.has(key) {
                renderer.upload(device, queue, key, size, rgba);
            }
        }

        let mut quads: Vec<Quad> = self.land.iter().map(Land::quad).collect();

        quads.extend(self.paving.iter().map(Patch::quad));
        quads.extend_from_slice(&self.over);

        quads.extend_from_slice(&self.rims);
        renderer.draw(
            device,
            queue,
            encoder,
            (&self.view, self.origin),
            &quads,
            &Lamps {
                ambient: self.light,
                glows: &self.glows,
                haze: self.haze,
                chaos: self.chaos,
                // Long sessions would wear down the precision.
                seconds: self.seconds % 600.0,
            },
        );
        // Each chunk has two pictures, the paving one a block, and the atlas is one more.
        renderer.trim(2 * KEPT.max(self.land.len()) + self.paving.len() + 1);

        Vec::new()
    }

    fn paint(
        &self,
        _info: egui::PaintCallbackInfo,
        pass: &mut wgpu::RenderPass<'static>,
        resources: &egui_wgpu::CallbackResources,
    ) {
        if let Some(renderer) = resources.get::<Renderer>() {
            renderer.show(pass);
        }
    }
}
