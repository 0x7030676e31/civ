//! The bar along the top: the name, the panels, what is in store and how restless the land is.

use civ_content::band::Band;
use eframe::egui::{
    self, Align, Align2, Color32, CornerRadius, Layout, Rect, Response, Sense, Ui, Vec2, pos2, vec2,
};

use super::{
    Facts, Panel, State,
    art::Icon,
    layout::Width,
    theme::{self, AMBER, BONE, BUTTON, DIM, EMBER, GRASS, INK, LINE, PANEL, RIFT},
    widgets,
};

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State) {
    let width = Width::of(ui.available_width());
    let frame = egui::Frame::new()
        .fill(PANEL)
        .inner_margin(egui::Margin::symmetric(12, 8));
    let bar = egui::Panel::top("top").frame(frame).show(ui, |ui| match width {
        Width::Wide => {
            ui.horizontal(|ui| {
                logo(ui);
                ui.add_space(theme::MARGIN);
                tabs(ui, context, state, width);
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    gauge(ui, context, state, 190.0);
                    ui.add_space(theme::MARGIN);
                    resources(ui, context);
                });
            });
        }
        Width::Medium | Width::Narrow => {
            ui.horizontal(|ui| {
                if width == Width::Medium {
                    logo(ui);
                    ui.add_space(theme::GAP);
                }

                tabs(ui, context, state, width);

                // The gauge takes what the tabs leave, up to its full width.
                let left = ui.available_width() - theme::MARGIN;

                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    gauge(ui, context, state, left.clamp(100.0, 190.0));
                });
            });
            ui.horizontal_wrapped(|ui| resources(ui, context));
        }
    });
    let edge = bar.response.rect.bottom();

    ui.painter().hline(
        bar.response.rect.x_range(),
        edge,
        egui::Stroke::new(2.0 * LINE, INK),
    );
}

/// "CiV": the dot over the i is a spark.
fn logo(ui: &mut Ui) {
    let font = theme::title(theme::LOGO);
    let letters = [("C", BONE), ("ı", AMBER), ("V", BONE)].map(|(letter, colour)| {
        ui.painter()
            .layout_no_wrap(letter.to_owned(), font.clone(), colour)
    });
    let width: f32 = letters.iter().map(|galley| galley.size().x).sum();
    let (rect, response) = ui.allocate_exact_size(vec2(width, 46.0), Sense::hover());
    let mut x = rect.left();

    for (index, galley) in letters.into_iter().enumerate() {
        let size = galley.size();

        ui.painter()
            .galley(pos2(x, rect.center().y - size.y / 2.0), galley, Color32::WHITE);

        if index == 1 {
            let spark = Rect::from_center_size(pos2(x + size.x / 2.0, rect.top() + 7.0), vec2(6.0, 6.0));

            ui.painter()
                .rect_filled(spark.expand(1.0), CornerRadius::ZERO, INK);
            ui.painter().rect_filled(spark, CornerRadius::ZERO, EMBER);
        }

        x += size.x;
    }

    widgets::tip(response, "CiV", &["Chaos is Vital"]);
}

/// A button for each panel: picture over word, or the picture alone where there is no room for words.
fn tabs(ui: &mut Ui, context: &Facts<'_>, state: &mut State, width: Width) {
    let words = width != Width::Narrow;
    let size = if words { vec2(62.0, 40.0) } else { vec2(30.0, 30.0) };

    ui.spacing_mut().item_spacing.x = 2.0;

    for panel in Panel::ALL {
        let icon = context.art.icon(match panel {
            Panel::Build => Icon::Build,
            Panel::People => Icon::People,
            Panel::Stores => Icon::Stores,
            Panel::Research => Icon::Research,
            Panel::Chaos => Icon::Chaos,
            Panel::Menu => Icon::Menu,
        });
        let shown = widgets::pixels(ui, icon, 2.0);
        let response = widgets::press(ui, size, state.panel == Some(panel), |painter, rect, colour| {
            let middle = if words {
                pos2(rect.center().x, rect.top() + 13.0)
            } else {
                rect.center()
            };

            widgets::draw(
                painter,
                icon,
                Rect::from_center_size(middle, shown),
                Color32::WHITE,
            );

            if words {
                let at = pos2(rect.center().x, rect.bottom() - 10.0);

                painter.text(
                    at,
                    Align2::CENTER_CENTER,
                    panel.name(),
                    theme::body(theme::SMALL),
                    colour,
                );
            }
        });
        let response = widgets::named(response, panel.name());
        let key = format!("Key: {}", panel.key().name());

        let about = match panel {
            Panel::Build => "Homes, food, works and paving",
            Panel::People => "Who does what",
            Panel::Stores => "What is held, and how long the food lasts",
            Panel::Research => "The ages",
            Panel::Chaos => "What stirs it, what calms it, and where it gathers",
            Panel::Menu => "Size, a new camp, keys and leaving",
        };

        if widgets::tip(response, panel.name(), &[about, &key]).clicked() {
            state.toggle(panel);
        }
    }

    ui.spacing_mut().item_spacing.x = theme::GAP;
}

/// One of the counts along the bar: its picture and number, and what hovering over it tells.
type Count = (Icon, String, &'static str, Vec<String>, bool);

fn counts(context: &Facts<'_>) -> [Count; 7] {
    let model = context.model;
    let people = model.villagers.len() as u32;
    let days = model.food as f32 / model.appetite.max(1) as f32;
    let held = |held: super::model::Held| {
        if held.room == 0 {
            held.amount.to_string()
        } else {
            format!("{}/{}", held.amount, held.room)
        }
    };
    let flux = held(model.flux);
    let loose = model.flux.amount.saturating_sub(model.flux.room);
    let kept = if loose > 0 {
        format!("{loose} loose, stirring chaos. Jars and vaults keep it quiet")
    } else {
        "Jars and vaults keep it quiet".to_owned()
    };
    let crowding = if people > model.beds {
        "Crowding stirs up chaos: build homes"
    } else {
        "Everyone has a bed"
    };
    let mut larder: Vec<String> = model
        .larder
        .iter()
        .filter(|(_, held)| held.amount > 0)
        .map(|(name, held)| format!("{name}: {}", held.amount))
        .collect();

    larder.push(format!(
        "{} food eaten a day, so it lasts {days:.1} days",
        model.appetite
    ));

    let free = "Shown: what no building site is waiting for, and the room for it";
    [
        (
            Icon::People,
            format!("{people}/{}", model.beds),
            "People and beds",
            vec![
                format!("{people} people, {} beds", model.beds),
                crowding.to_owned(),
            ],
            people > model.beds,
        ),
        (
            Icon::Food,
            format!("{} · {days:.1}d", model.food),
            "Food",
            larder,
            days < 1.0,
        ),
        (
            Icon::Wood,
            held(model.wood),
            "Wood",
            vec!["From woodcutters".to_owned(), free.to_owned()],
            false,
        ),
        (
            Icon::Stone,
            held(model.stone),
            "Stone",
            vec!["From stonecutters".to_owned(), free.to_owned()],
            false,
        ),
        (
            Icon::Knowledge,
            model.knowledge.to_string(),
            "Knowledge",
            vec![
                format!("People come upon {:.1} a day as things stand", model.insight),
                "It buys research and new ages".to_owned(),
            ],
            false,
        ),
        (
            Icon::Artifact,
            model.artifacts.to_string(),
            "Artifacts",
            vec![
                "Brought back from old places in the wild".to_owned(),
                "Later ages ask for them. They are kept, not spent".to_owned(),
            ],
            false,
        ),
        (
            Icon::Flux,
            flux,
            "Flux",
            vec![
                "Drawn at altars and from chaos itself".to_owned(),
                "Later buildings and ages ask for it".to_owned(),
                kept,
            ],
            loose > 0,
        ),
    ]
}

fn resources(ui: &mut Ui, context: &Facts<'_>) {
    let mut entries = counts(context);

    // A right to left row is filled from its end.
    if ui.layout().prefer_right_to_left() {
        entries.reverse();
    }

    for (icon, value, name, lines, warn) in entries {
        let picture = context.art.icon(icon);
        let size = widgets::pixels(ui, picture, 2.0);
        let colour = if warn { EMBER } else { BONE };
        let text = ui
            .painter()
            .layout_no_wrap(value, theme::bold(theme::SMALL), colour);
        // One piece, so that a wrapping row never parts a picture from its number.
        let (rect, response) =
            ui.allocate_exact_size(vec2(size.x + 4.0 + text.size().x + 4.0, 22.0), Sense::hover());
        let at = Rect::from_min_size(pos2(rect.left(), rect.center().y - size.y / 2.0), size);

        widgets::draw(ui.painter(), picture, at, Color32::WHITE);
        ui.painter().galley(
            pos2(at.right() + 4.0, rect.center().y - text.size().y / 2.0),
            text,
            colour,
        );
        let lines: Vec<&str> = lines.iter().map(String::as_str).collect();

        widgets::tip(response, name, &lines);
    }
}

/// The colour of each band, as on the gauge.
pub(crate) fn band_colour(band: Band) -> Color32 {
    match band {
        Band::Stagnation => BUTTON,
        Band::Flow => GRASS,
        Band::Turmoil => AMBER,
        Band::Collapse => RIFT,
    }
}

/// The bar of the four bands, with a mark at the level and a smaller one where it is drifting.
pub(crate) fn band_bar(ui: &mut Ui, (level, target): (f32, f32), size: Vec2) -> Response {
    let (rect, response) = ui.allocate_exact_size(size, Sense::hover());
    let at = |percent: f32| rect.left() + rect.width() * percent / 100.0;

    ui.painter()
        .rect_filled(rect.expand(LINE), CornerRadius::ZERO, INK);

    for (index, band) in Band::ALL.into_iter().enumerate() {
        let until = Band::ALL.get(index + 1).map_or(100.0, |next| next.def().from);
        let part = Rect::from_x_y_ranges(at(band.def().from)..=at(until), rect.y_range());

        ui.painter()
            .rect_filled(part, CornerRadius::ZERO, band_colour(band));
    }

    let heading = Rect::from_center_size(pos2(at(target), rect.center().y), vec2(2.0, rect.height()));
    let marker = Rect::from_center_size(pos2(at(level), rect.center().y), vec2(4.0, rect.height() + 6.0));

    ui.painter().rect_filled(heading, CornerRadius::ZERO, DIM);
    ui.painter()
        .rect_filled(marker.expand(LINE), CornerRadius::ZERO, INK);
    ui.painter().rect_filled(marker, CornerRadius::ZERO, BONE);

    response
}

fn gauge(ui: &mut Ui, context: &Facts<'_>, state: &mut State, width: f32) {
    let (level, target) = context.model.chaos;
    let band = Band::at(level).def();
    let response = ui
        .allocate_ui_with_layout(vec2(width, 34.0), Layout::top_down(Align::Min), |ui| {
            ui.set_width(width);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(band.name).font(theme::body(theme::SMALL)));
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let percent = format!("{level:.0}%");

                    ui.label(egui::RichText::new(percent).font(theme::bold(theme::SMALL)));
                });
            });
            band_bar(ui, (level, target), vec2(width, 10.0));
        })
        .response
        .interact(Sense::click());

    let drift = format!("Drifting towards {target:.0}%");
    let bands: Vec<String> = Band::ALL
        .into_iter()
        .map(|band| format!("{} from {:.0}%", band.def().name, band.def().from))
        .collect();
    let mut lines = vec![band.summary, drift.as_str()];

    lines.extend(bands.iter().map(String::as_str));

    let title = format!("Chaos {level:.0}%: {}", band.name);

    if widgets::tip(response, &title, &lines).clicked() {
        state.toggle(Panel::Chaos);
    }
}
