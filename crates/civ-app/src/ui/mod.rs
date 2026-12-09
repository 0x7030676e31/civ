//! The interface. It reads a [`Model`] of the game and keeps only what is its own: which panel is open, the
//! tool in hand, the speed. Anything that would change the game is handed back as a [`Request`].
//!
//! - `theme`, `widgets`, `art`: the look and the pieces.
//! - `layout`: where things go at each window size.
//! - `top_bar`, `day`, `build`, `people`, `info`, `menu`: one part of the screen each.

mod alerts;
mod art;
mod build;
mod card;
mod day;
mod info;
mod inspect;
mod layout;
mod menu;
mod model;
mod people;
mod theme;
mod top_bar;
mod widgets;

use civ_content::{
    building::{BuildingKind, Category, Surface},
    facing::Facing,
    job::Job,
};
use civ_render::sprites::Sprites;
pub(crate) use civ_render::village::Subject;
use civ_sim::{Command, Dealing, chaos::Deed};
use eframe::egui::{self, Align2, Area, Id, Key, Modifiers, Order, Rect, vec2};

pub(crate) use self::model::{Message, Model};
use self::{art::Art, layout::Layout};

/// The panels the top bar opens.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Panel {
    Build,
    People,
    Stores,
    Research,
    Chaos,
    Menu,
}

impl Panel {
    pub(crate) const ALL: [Self; 6] = [
        Self::Build,
        Self::People,
        Self::Stores,
        Self::Research,
        Self::Chaos,
        Self::Menu,
    ];

    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Build => "Build",
            Self::People => "People",
            Self::Stores => "Stores",
            Self::Research => "Research",
            Self::Chaos => "Chaos",
            Self::Menu => "Menu",
        }
    }

    fn key(self) -> Key {
        match self {
            Self::Build => Key::B,
            Self::People => Key::V,
            Self::Stores => Key::I,
            Self::Research => Key::U,
            Self::Chaos => Key::C,
            Self::Menu => Key::M,
        }
    }

    /// How wide the panel likes to be, in points.
    fn width(self) -> f32 {
        match self {
            Self::Build => 940.0,
            Self::People => 580.0,
            Self::Stores | Self::Research => 500.0,
            Self::Chaos => 460.0,
            Self::Menu => 440.0,
        }
    }
}

/// A tab of the build panel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Shelf {
    Roads,
    Floors,
    Of(Category),
}

/// What the pointer does on the land.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Tool {
    Build(BuildingKind),
    Lay(Surface),
    Clear,
    Remove,
}

/// Steps of the game for each second of real time; none is paused.
pub(crate) const SPEEDS: [u8; 4] = [0, 1, 2, 4];

/// What the player has set about the interface itself.
#[derive(Debug, Clone, Copy)]
pub(crate) struct State {
    /// Seconds of real time in which the world was not held still. All that moves for show goes by it.
    pub(crate) clock: f64,
    pub(crate) panel: Option<Panel>,
    /// What has been clicked, whose card is open at the side.
    pub(crate) look: Option<Subject>,
    /// Whether the view goes with the person looked at.
    pub(crate) follow: bool,
    pub(crate) shelf: Shelf,
    pub(crate) tool: Option<Tool>,
    /// Which way what is being placed will face.
    pub(crate) facing: Facing,
    pub(crate) speed: u8,
    /// The speed to go back to when unpaused.
    resumes: u8,
    /// Whether the day's details are folded away. `None` until the player chooses: then the window decides.
    pub(crate) folded: Option<bool>,
    pub(crate) scale: f32,
    /// Whether the cloud over the unknown is drawn. A switch for trying the game, to go before release.
    pub(crate) cloud: bool,
}

impl Default for State {
    fn default() -> Self {
        Self {
            clock: 0.0,
            panel: None,
            look: None,
            follow: false,
            shelf: Shelf::Of(Category::Homes),
            tool: None,
            facing: Facing::South,
            speed: 1,
            resumes: 1,
            folded: None,
            scale: 1.0,
            cloud: true,
        }
    }
}

impl State {
    pub(crate) fn toggle(&mut self, panel: Panel) {
        self.panel = (self.panel != Some(panel)).then_some(panel);
    }

    fn set_speed(&mut self, speed: u8) {
        if speed == 0 && self.speed != 0 {
            self.resumes = self.speed;
        }

        self.speed = speed;
    }
}

/// Something the player asked for that is not the interface's to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Request {
    Reassign {
        job: Job,
        into: bool,
    },
    Deed(Deed),
    Assign {
        who: u32,
        job: Job,
    },
    Remove(u32),
    /// Something offered by a card, to be asked of the rules as it is.
    Order(Command),
    Rift {
        id: u32,
        dealing: Dealing,
    },
    /// Something is to be brought into view, with its card.
    Look(Subject),
    /// A camp is to be founded in the world of the seed typed.
    NewCamp,
    Quit,
}

/// Everything a part of the interface reads while drawing.
pub(crate) struct Facts<'a> {
    pub(crate) art: &'a Art,
    pub(crate) model: &'a Model,
    /// The seconds the world has been moving, which pictures animate by.
    pub(crate) clock: f64,
}

/// How long something put away takes to go, in seconds. It is the time egui takes to bring one up.
const FADE: f32 = 0.1;

/// Keeps what was open a moment after it is put away, fading.
#[derive(Debug)]
struct Fading<T> {
    last: Option<T>,
}

impl<T> Default for Fading<T> {
    fn default() -> Self {
        Self { last: None }
    }
}

impl<T: Clone> Fading<T> {
    /// What to draw, how solidly, and whether it is on its way out, when it can no longer be touched.
    fn show(&mut self, context: &egui::Context, name: &str, now: Option<T>) -> Option<(T, f32, bool)> {
        let solid = context.animate_bool_with_time(Id::unique(name), now.is_some(), FADE);

        match now {
            Some(now) => {
                self.last = Some(now.clone());

                Some((now, 1.0, false))
            }
            None if solid > 0.0 => self.last.clone().map(|last| (last, solid, true)),
            None => {
                self.last = None;

                None
            }
        }
    }
}

pub(crate) struct Interface {
    art: Art,
    pub(crate) state: State,
    /// What is typed in the menu's seed box.
    pub(crate) seed: String,
    dismissed: alerts::Dismissed,
    /// What was last open, which is still drawn while it fades away.
    panel: Fading<Panel>,
    card: Fading<inspect::Card>,
    menu: Fading<()>,
    /// Where the parts over the world were last drawn, for the tests.
    #[cfg(test)]
    pub(crate) drawn: Vec<(&'static str, Rect)>,
}

impl std::fmt::Debug for Interface {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Interface")
            .field("state", &self.state)
            .finish_non_exhaustive()
    }
}

impl Interface {
    pub(crate) fn new(context: &egui::Context, sprites: &Sprites) -> Self {
        theme::install(context);

        Self {
            art: Art::load(context, sprites),
            state: State::default(),
            seed: String::new(),
            dismissed: alerts::Dismissed::default(),
            panel: Fading::default(),
            card: Fading::default(),
            menu: Fading::default(),
            #[cfg(test)]
            drawn: Vec::new(),
        }
    }

    fn keys(&mut self, context: &egui::Context) {
        // Letters typed into a box are not commands.
        if context.text_edit_focused() {
            return;
        }

        let state = &mut self.state;
        let pressed = |key| context.input_mut(|input| input.consume_key(Modifiers::NONE, key));

        for panel in Panel::ALL {
            if pressed(panel.key()) {
                state.toggle(panel);
            }
        }

        if pressed(Key::Escape) {
            if state.tool.is_some() {
                state.tool = None;
            } else if state.look.is_some() {
                state.look = None;
            } else {
                state.panel = None;
            }
        }

        if pressed(Key::Space) {
            state.set_speed(if state.speed == 0 { state.resumes } else { 0 });
        }

        if pressed(Key::Tab) {
            let at = SPEEDS.iter().position(|&speed| speed == state.speed).unwrap_or(0);

            state.set_speed(SPEEDS[at % (SPEEDS.len() - 1) + 1]);
        }

        if pressed(Key::R) {
            // A quarter turn at a time.
            state.facing = match state.facing {
                Facing::South => Facing::West,
                Facing::West => Facing::North,
                Facing::North => Facing::East,
                Facing::East => Facing::South,
            };
        }

        if pressed(Key::T) {
            state.tool = Some(Tool::Clear);
        }

        if pressed(Key::X) {
            state.tool = Some(Tool::Remove);
        }
    }

    /// The bar along the top, which takes its room from the world.
    pub(crate) fn top(&mut self, ui: &mut egui::Ui, model: &Model) {
        if (ui.ctx().zoom_factor() - self.state.scale).abs() > f32::EPSILON {
            ui.ctx().set_zoom_factor(self.state.scale);
        }

        self.keys(ui.ctx());

        let context = Facts {
            art: &self.art,
            model,
            clock: self.state.clock,
        };

        top_bar::show(ui, &context, &mut self.state);
    }

    /// Keeps where things were drawn, which only the tests ask.
    fn remember(&mut self, drawn: Vec<(&'static str, Rect)>) {
        #[cfg(test)]
        {
            self.drawn = drawn;
        }
        #[cfg(not(test))]
        let _ = (self, drawn);
    }

    /// The menu over everything, or the last of it going.
    fn menu(&mut self, egui: &egui::Context, requests: &mut Vec<Request>) {
        let open = (self.state.panel == Some(Panel::Menu)).then_some(());

        match self.menu.show(egui, "menu fades", open) {
            Some(((), solid, true)) => menu::leaving(egui, &mut self.state, &mut self.seed, solid),
            Some(_) => menu::show(egui, &mut self.state, &mut self.seed, requests),
            None => {}
        }
    }

    /// Everything that lies over the world, which fills `world`. `note` is said under the tool in hand.
    pub(crate) fn over(
        &mut self,
        egui: &egui::Context,
        world: Rect,
        model: &Model,
        note: Option<&str>,
    ) -> Vec<Request> {
        let context = Facts {
            art: &self.art,
            model,
            clock: self.state.clock,
        };
        let state = &mut self.state;
        let mut places = layout::layout(world);

        if state.tool.is_some() {
            places.panel.max.y -= layout::HINT;
        }
        let open = state.panel.filter(|&panel| panel != Panel::Menu);
        let mut requests = Vec::new();
        let mut drawn = Vec::new();

        if open.is_none() || places.beside {
            let rect = Area::new(Id::unique("day"))
                .order(Order::Middle)
                .fixed_pos(world.min + vec2(theme::MARGIN, theme::MARGIN))
                .show(egui, |ui| {
                    let alerts = (&mut self.dismissed, &mut requests);

                    day::show(ui, &context, state, places, alerts);
                })
                .response
                .rect;

            drawn.push(("day", rect));
        }

        // The card stands at the right. Panels make room for it, or where there is none, go over its place.
        let beside_card = places.panel.width() - card::WIDTH - theme::MARGIN >= layout::BESIDE;
        let looked = model
            .card
            .clone()
            .filter(|_| state.look.is_some() && (open.is_none() || beside_card));

        if let Some((card, solid, leaving)) = self.card.show(egui, "card fades", looked) {
            let corner = egui::pos2(world.max.x - theme::MARGIN, places.panel.min.y);
            let width = card::WIDTH.min(world.width() - 2.0 * theme::MARGIN);
            let rect = Area::new(Id::unique("card"))
                .order(Order::Middle)
                .interactable(!leaving)
                .pivot(Align2::RIGHT_TOP)
                .fixed_pos(corner)
                .constrain_to(world)
                .show(egui, |ui| {
                    ui.multiply_opacity(solid);
                    panel_of(ui, width, places, |ui| {
                        card::show(ui, &context, &card, state, &mut requests);
                    });
                })
                .response
                .rect;

            drawn.push(("card", rect));

            if beside_card && !leaving {
                places.panel.max.x -= card::WIDTH + theme::MARGIN;
            }
        }

        if let Some((panel, solid, leaving)) = self.panel.show(egui, "panel fades", open) {
            let rect = Area::new(Id::unique("panel"))
                .order(Order::Middle)
                .interactable(!leaving)
                .fixed_pos(places.panel.min)
                .constrain_to(world)
                .show(egui, |ui| {
                    ui.multiply_opacity(solid);
                    drop_panel(ui, panel, places, |ui| match panel {
                        Panel::Build => build::show(ui, &context, state),
                        Panel::People => people::show(ui, &context, &mut requests),
                        Panel::Stores => info::stores(ui, &context),
                        Panel::Research => info::research(ui, &context),
                        Panel::Chaos => info::chaos(ui, &context, state.speed == 0, &mut requests),
                        Panel::Menu => {}
                    });
                })
                .response
                .rect;

            drawn.push(("panel", rect));
        }

        let corner = world.max - vec2(theme::MARGIN, theme::MARGIN);
        let speed = Area::new(Id::unique("speed"))
            .order(Order::Middle)
            .pivot(Align2::RIGHT_BOTTOM)
            .fixed_pos(corner)
            .show(egui, |ui| speed_buttons(ui, state))
            .response
            .rect;

        drawn.push(("speed", speed));

        if let Some(tool) = state.tool {
            // Above the speed buttons where the two would meet.
            let lift = if speed.left() < world.center().x + 280.0 {
                speed.height() + theme::GAP
            } else {
                0.0
            };
            let rect = Area::new(Id::unique("hint"))
                .order(Order::Middle)
                .pivot(Align2::CENTER_BOTTOM)
                .fixed_pos(egui::pos2(world.center().x, corner.y - lift))
                .show(egui, |ui| build::hint(ui, tool, note, world.width()))
                .response
                .rect;

            drawn.push(("hint", rect));
        }

        self.menu(egui, &mut requests);

        self.remember(drawn);

        requests
    }
}

/// A panel under the top bar, no larger than the room there is, scrolling what does not fit.
fn drop_panel(ui: &mut egui::Ui, panel: Panel, places: Layout, add: impl FnOnce(&mut egui::Ui)) {
    panel_of(ui, panel.width().min(places.panel.width()), places, add);
}

/// The same for anything, given its width.
fn panel_of(ui: &mut egui::Ui, width: f32, places: Layout, add: impl FnOnce(&mut egui::Ui)) {
    let inside = 2.0 * (theme::MARGIN + theme::LINE);

    // A floating area starts at a size of egui's choosing, which would cut tall panels short.
    ui.set_max_height(places.panel.height());
    widgets::panel(ui, |ui| {
        ui.set_width(width - inside);
        egui::ScrollArea::vertical()
            .max_height(places.panel.height() - inside)
            .auto_shrink([false, true])
            .show(ui, add);
    });
}

fn speed_buttons(ui: &mut egui::Ui, state: &mut State) {
    widgets::panel(ui, |ui| {
        ui.horizontal(|ui| {
            for speed in SPEEDS {
                let label = if speed == 0 {
                    "Pause".to_owned()
                } else {
                    format!("{speed}×")
                };

                if widgets::button(ui, &label, state.speed == speed).clicked() {
                    state.set_speed(speed);
                }
            }
        });
    });
}
