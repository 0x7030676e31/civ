//! The build panel: shelves of what can be built, and the tools that take things away.

use civ_content::{
    age::Age,
    building::{BuildingKind, Category, Cost, Surface},
};
use eframe::egui::{self, Align2, Color32, Rect, RichText, Ui, pos2, vec2};

use super::{
    Facts, Shelf, State, Tool,
    art::Icon,
    theme::{self, BONE, DIM, EMBER, SAND},
    widgets,
};

/// The size of a card, without its edge.
const CARD: egui::Vec2 = vec2(104.0, 142.0);
/// The room for the picture on it.
const PICTURE: egui::Vec2 = vec2(96.0, 88.0);

/// A panel narrower than this shows its buttons without words.
const WORDS: f32 = 640.0;

const SHELVES: [(Shelf, &str); 7] = [
    (Shelf::Roads, "Roads"),
    (Shelf::Floors, "Floors"),
    (Shelf::Of(Category::Homes), "Homes"),
    (Shelf::Of(Category::Food), "Food"),
    (Shelf::Of(Category::Craft), "Works"),
    (Shelf::Of(Category::Order), "Order"),
    (Shelf::Of(Category::Decor), "Street"),
];

/// Something on a shelf.
#[derive(Clone, Copy)]
enum Entry {
    Building(BuildingKind),
    Surface(Surface),
}

impl Entry {
    fn age(self) -> Age {
        match self {
            Self::Building(kind) => kind.def().age,
            Self::Surface(surface) => surface.def().age,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Self::Building(kind) => kind.def().name,
            Self::Surface(surface) => surface.def().name,
        }
    }

    fn cost(self) -> Cost {
        match self {
            Self::Building(kind) => kind.def().cost,
            Self::Surface(surface) => surface.def().cost,
        }
    }

    fn tool(self) -> Tool {
        match self {
            Self::Building(kind) => Tool::Build(kind),
            Self::Surface(surface) => Tool::Lay(surface),
        }
    }
}

fn entries(shelf: Shelf) -> Vec<Entry> {
    match shelf {
        Shelf::Roads | Shelf::Floors => Surface::ALL
            .into_iter()
            .filter(|surface| surface.is_road() == (shelf == Shelf::Roads))
            .map(Entry::Surface)
            .collect(),
        Shelf::Of(category) => {
            let mut kinds: Vec<BuildingKind> = BuildingKind::ALL
                .into_iter()
                // The hearth is there from the founding and can be neither lost nor doubled.
                .filter(|&kind| kind.def().category == category && kind != BuildingKind::Campfire)
                .collect();

            kinds.sort_by_key(|kind| kind.def().age);

            kinds.into_iter().map(Entry::Building).collect()
        }
    }
}

fn cost_text(cost: Cost) -> String {
    let parts: Vec<String> = [(cost.wood, "wood"), (cost.stone, "stone"), (cost.flux, "Flux")]
        .into_iter()
        .filter(|&(amount, _)| amount > 0)
        .map(|(amount, name)| format!("{amount} {name}"))
        .collect();

    if parts.is_empty() {
        "free".to_owned()
    } else {
        parts.join(", ")
    }
}

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State) {
    // In a narrow panel the shelves are known by their pictures.
    let button = if ui.available_width() < WORDS {
        widgets::icon_button
    } else {
        widgets::picture_button
    };

    ui.horizontal_wrapped(|ui| {
        for (shelf, name) in SHELVES {
            let icon = context.art.icon(match shelf {
                Shelf::Roads => Icon::Roads,
                Shelf::Floors => Icon::Floors,
                Shelf::Of(category) => Icon::of_category(category),
            });

            if button(ui, icon, name, state.shelf == shelf).clicked() {
                state.shelf = shelf;
            }
        }

        ui.add_space(theme::MARGIN);

        for (tool, icon, name, hint) in [
            (
                Tool::Clear,
                Icon::Clear,
                "Clear",
                "Mark trees and boulders to be taken down (T)",
            ),
            (
                Tool::Remove,
                Icon::Remove,
                "Remove",
                "Mark buildings and roads to be taken away (X)",
            ),
        ] {
            let held = state.tool == Some(tool);
            let response = button(ui, context.art.icon(icon), name, held);

            if widgets::tip(response, name, &[hint]).clicked() {
                state.tool = (!held).then_some(tool);
            }
        }
    });
    ui.add_space(theme::GAP);

    let entries = entries(state.shelf);
    let room = ui.available_width();

    // Each age's cards stay together, and the groups wrap as the panel narrows.
    ui.horizontal_wrapped(|ui| {
        ui.spacing_mut().item_spacing = vec2(18.0, theme::MARGIN);

        for age in Age::ALL {
            let own: Vec<Entry> = entries
                .iter()
                .copied()
                .filter(|entry| entry.age() == age)
                .collect();

            if !own.is_empty() {
                group(ui, context, state, (age, &own), room);
            }
        }
    });
}

fn group(ui: &mut Ui, context: &Facts<'_>, state: &mut State, (age, own): (Age, &[Entry]), room: f32) {
    let step = CARD.x + 2.0 * theme::LINE + theme::GAP;
    let per_row = (((room + theme::GAP) / step).floor() as usize).clamp(1, own.len());
    let rows = own.len().div_ceil(per_row);
    let size = vec2(
        per_row as f32 * step - theme::GAP,
        24.0 + rows as f32 * (CARD.y + 2.0 * theme::LINE + theme::GAP),
    );
    // What lies more than an age ahead is not yet imagined.
    let unknown = age as usize > context.model.age as usize + 1;
    let layout = egui::Layout::top_down(egui::Align::Min);

    ui.allocate_ui_with_layout(size, layout, |ui| {
        ui.set_width(size.x);
        ui.spacing_mut().item_spacing = vec2(theme::GAP, theme::GAP);

        let def = age.def();
        let name = if unknown { "???" } else { def.name };
        let colour = if age > context.model.age { DIM } else { BONE };
        let title = format!("{} · {name}", def.numeral);

        ui.horizontal(|ui| {
            if !unknown {
                widgets::picture(ui, context.art.icon(Icon::of_age(age)), 1.5);
            }

            ui.label(RichText::new(title).font(theme::body(theme::SMALL)).color(colour));
        });

        for row in own.chunks(per_row) {
            ui.horizontal(|ui| {
                for &entry in row {
                    if unknown {
                        mystery(ui);
                    } else {
                        card(ui, context, state, entry);
                    }
                }
            });
        }
    });
}

fn mystery(ui: &mut Ui) {
    ui.add_enabled_ui(false, |ui| {
        let card = widgets::press(ui, CARD, false, |painter, rect, _| {
            painter.text(
                rect.center() - vec2(0.0, 16.0),
                Align2::CENTER_CENTER,
                "?",
                theme::bold(theme::TITLE),
                DIM,
            );
            painter.text(
                rect.center() + vec2(0.0, 32.0),
                Align2::CENTER_CENTER,
                "Unknown",
                theme::body(theme::SMALL),
                DIM,
            );
        });

        widgets::tip(
            card,
            "Unknown",
            &["What lies this far ahead is not yet imagined."],
        );
    });
}

fn card(ui: &mut Ui, context: &Facts<'_>, state: &mut State, entry: Entry) {
    let model = context.model;
    let cost = entry.cost();
    let locked = entry.age() > model.age;
    let poor = u32::from(cost.wood) > model.wood.amount
        || u32::from(cost.stone) > model.stone.amount
        || u32::from(cost.flux) > model.flux.amount;
    let picture = match entry {
        Entry::Building(kind) => context.art.building(kind),
        Entry::Surface(surface) => context.art.surface(surface),
    };
    let shown = widgets::fitted(ui, picture, PICTURE);
    let held = state.tool == Some(entry.tool());
    let response = widgets::press(ui, CARD, held, |painter, rect, colour| {
        let middle = pos2(rect.center().x, rect.top() + 4.0 + PICTURE.y / 2.0);
        let tint = if locked {
            Color32::from_gray(80)
        } else {
            Color32::WHITE
        };

        widgets::draw(painter, picture, Rect::from_center_size(middle, shown), tint);

        if locked {
            let lock = context.art.icon(Icon::Lock);
            let size = lock.resolution_vec2() * 2.0;

            widgets::draw(
                painter,
                lock,
                Rect::from_center_size(middle, size),
                Color32::WHITE,
            );
        }

        let name = painter.layout_no_wrap(entry.name().to_owned(), theme::body(theme::SMALL), colour);

        painter.galley(
            pos2(rect.center().x - name.size().x / 2.0, rect.bottom() - 42.0),
            name,
            colour,
        );
        price(painter, context, rect, cost, if poor { EMBER } else { SAND });
    });
    let response = widgets::named(response, entry.name()).on_hover_ui(|ui| {
        tooltip(ui, entry, locked, poor);
    });

    if response.clicked() && !locked {
        state.tool = (!held).then_some(entry.tool());
    }
}

/// The cost along the foot of a card, each amount after its picture.
fn price(painter: &egui::Painter, context: &Facts<'_>, card: Rect, cost: Cost, colour: Color32) {
    let parts: Vec<(Icon, u16)> = [
        (Icon::Wood, cost.wood),
        (Icon::Stone, cost.stone),
        (Icon::Flux, cost.flux),
    ]
    .into_iter()
    .filter(|&(_, amount)| amount > 0)
    .collect();
    let y = card.bottom() - 15.0;
    let font = theme::bold(theme::SMALL);

    if parts.is_empty() {
        painter.text(
            pos2(card.center().x, y),
            Align2::CENTER_CENTER,
            "free",
            font,
            colour,
        );

        return;
    }

    let texts: Vec<_> = parts
        .iter()
        .map(|&(_, amount)| painter.layout_no_wrap(amount.to_string(), font.clone(), colour))
        .collect();
    let width: f32 = texts
        .iter()
        .map(|text| 8.0 + 3.0 + text.size().x + 6.0)
        .sum::<f32>()
        - 6.0;
    let mut x = card.center().x - width / 2.0;

    for ((icon, _), text) in parts.into_iter().zip(texts) {
        let at = Rect::from_min_size(pos2(x, y - 4.0), vec2(8.0, 8.0));

        widgets::draw(painter, context.art.icon(icon), at, Color32::WHITE);
        x += 11.0;

        let size = text.size();

        painter.galley(pos2(x, y - size.y / 2.0), text, colour);
        x += size.x + 6.0;
    }
}

fn tooltip(ui: &mut Ui, entry: Entry, locked: bool, poor: bool) {
    let small = |text: String| RichText::new(text).font(theme::body(theme::SMALL));

    ui.set_max_width(280.0);
    ui.label(RichText::new(entry.name()).font(theme::bold(theme::BODY)));

    match entry {
        Entry::Building(kind) => {
            let def = kind.def();

            ui.label(small(def.use_text.to_owned()));
            ui.label(small(format!("{} × {} tiles", def.footprint.0, def.footprint.1)).color(DIM));
        }
        Entry::Surface(surface) => {
            ui.label(small(surface.def().use_text.to_owned()));
            ui.label(small("Cost is for each tile".to_owned()).color(DIM));
        }
    }

    let short = if poor { ": not enough in store" } else { "" };
    let price = small(format!("Costs {}{short}", cost_text(entry.cost())));

    ui.label(if poor { price.color(EMBER) } else { price });

    if locked {
        let age = entry.age().def();
        let text = format!("Unlocks in age {}: {}", age.numeral, age.name);

        ui.label(small(text).color(EMBER));
    }
}

/// A line at the foot of the screen saying what the tool in hand does.
pub(crate) fn hint(ui: &mut Ui, tool: Tool, note: Option<&str>, world_width: f32) {
    let text = match tool {
        Tool::Build(kind) => {
            let def = kind.def();

            format!("Placing: {} ({}). R turns it", def.name, cost_text(def.cost))
        }
        Tool::Lay(surface) => {
            let def = surface.def();

            format!("{} ({} a tile): drag to order it", def.name, cost_text(def.cost))
        }
        Tool::Clear => "Drag over trees and boulders to have them taken down".to_owned(),
        Tool::Remove => "Click a building, or drag over paving, to have it taken away".to_owned(),
    };
    let text = format!("{text}. Right click or Esc to stop");

    ui.set_max_width((world_width - 2.0 * theme::MARGIN).min(560.0));
    egui::Frame::new()
        .fill(Color32::from_rgba_unmultiplied(20, 16, 26, 220))
        .inner_margin(egui::Margin::symmetric(10, 6))
        .show(ui, |ui| {
            ui.add(egui::Label::new(text).wrap());

            if let Some(note) = note {
                ui.add(egui::Label::new(RichText::new(note).color(EMBER)).wrap());
            }
        });
}
