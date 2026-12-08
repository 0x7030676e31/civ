//! The panels that only tell: stores, the ages and chaos.

use civ_content::{age::Age, band::Band};
use civ_sim::chaos::Deed;
use eframe::egui::{Align, Layout, RichText, Ui};

use super::{
    Facts, Request,
    art::Icon,
    model::Held,
    theme::{self, AMBER, DIM, EMBER, MEADOW, SAND},
    top_bar::{band_bar, band_colour},
    widgets,
};

fn row(ui: &mut Ui, context: &Facts<'_>, icon: Icon, name: &str, value: &str) {
    ui.horizontal(|ui| {
        widgets::picture(ui, context.art.icon(icon), 2.0);
        ui.label(name);
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            ui.label(RichText::new(value).font(theme::bold(theme::BODY)));
        });
    });
}

/// A list of forces, the strongest first.
fn forces(ui: &mut Ui, heading: &str, forces: &[(&'static str, f64)], colour: eframe::egui::Color32) {
    let mut ordered = forces.to_vec();

    ordered.sort_by(|a, b| b.1.total_cmp(&a.1));
    widgets::heading(ui, heading);

    for (name, value) in ordered {
        ui.horizontal(|ui| {
            ui.label(name);
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.label(RichText::new(format!("{value:.1}")).color(colour));
            });
        });
    }
}

pub(crate) fn stores(ui: &mut Ui, context: &Facts<'_>) {
    let model = context.model;
    let width = ui.available_width();

    widgets::heading(ui, "Materials");

    for (icon, name, held) in [
        (Icon::Wood, "Wood", model.wood),
        (Icon::Stone, "Stone", model.stone),
    ] {
        let Held { amount, room } = held;

        if room == 0 {
            row(ui, context, icon, name, &amount.to_string());
        } else {
            row(ui, context, icon, name, &format!("{amount} of {room}"));
            widgets::meter(ui, width - 4.0, amount as f32 / room as f32, SAND);
        }
    }

    ui.separator();
    widgets::heading(ui, "Food");

    for &(name, Held { amount, room }) in &model.larder {
        row(ui, context, Icon::Food, name, &format!("{amount} of {room}"));
        widgets::meter(ui, width - 4.0, amount as f32 / room.max(1) as f32, SAND);
    }

    let days = model.food as f32 / model.appetite.max(1) as f32;
    let text = format!("{} eaten a day, so it lasts {days:.1} days", model.appetite);

    if days < 1.0 {
        ui.label(RichText::new(text).color(EMBER));
    } else {
        widgets::dim(ui, &text);
    }
}

pub(crate) fn research(ui: &mut Ui, context: &Facts<'_>) {
    widgets::heading(ui, "Ages");

    // What lies more than an age ahead is not yet imagined.
    for age in Age::ALL
        .into_iter()
        .filter(|&age| age as usize <= context.model.age as usize + 1)
    {
        let def = age.def();
        let reached = age <= context.model.age;

        ui.horizontal(|ui| {
            widgets::picture(ui, context.art.icon(Icon::of_age(age)), 3.0);
            ui.vertical(|ui| {
                let name =
                    RichText::new(format!("{}  {}", def.numeral, def.name)).font(theme::title(theme::TITLE));

                ui.label(name.color(if reached { AMBER } else { DIM }));
                widgets::dim(ui, def.summary);
            });
        });
    }

    widgets::dim(ui, "What lies further on is not yet imagined.");
    ui.separator();
    widgets::dim(ui, "Discoveries come with the rules.");
}

pub(crate) fn chaos(ui: &mut Ui, context: &Facts<'_>, paused: bool, requests: &mut Vec<Request>) {
    let (level, target) = context.model.chaos;
    let now = Band::at(level);

    ui.label(
        RichText::new(format!("{} · {level:.0}%", now.def().name))
            .font(theme::title(theme::TITLE))
            .color(AMBER),
    );
    band_bar(ui, (level, target), ui.available_width() - 4.0);
    widgets::dim(ui, &format!("Drifting towards {target:.0}%"));

    if let Some(surge) = &context.model.surge {
        ui.label(RichText::new(format!("A surge breaks in {surge}.")).color(EMBER));
    }

    widgets::dim(ui, "The land is tinted where chaos gathers.");
    ui.separator();

    for band in Band::ALL {
        let def = band.def();
        let name = format!("{} from {:.0}%", def.name, def.from);

        ui.horizontal_top(|ui| {
            let (mark, _) =
                ui.allocate_exact_size(eframe::egui::vec2(6.0, 36.0), eframe::egui::Sense::hover());

            ui.painter()
                .rect_filled(mark, eframe::egui::CornerRadius::ZERO, band_colour(band));
            ui.vertical(|ui| {
                ui.spacing_mut().item_spacing.y = 0.0;

                let heading = RichText::new(name);

                ui.label(if band == now {
                    heading.font(theme::bold(theme::BODY))
                } else {
                    heading
                });
                widgets::dim(ui, def.summary);
            });
        });
    }

    ui.separator();
    forces(ui, "Stirring it", &context.model.sources, EMBER);
    forces(ui, "Calming it", &context.model.sinks, MEADOW);
    ui.separator();
    widgets::heading(ui, "Deeds");

    for (deed, blocked) in Deed::ALL.into_iter().zip(context.model.deeds) {
        // Nothing is paid for while time stands still.
        let blocked = blocked.or(paused.then_some("Not while paused"));

        ui.add_enabled_ui(blocked.is_none(), |ui| {
            let response = widgets::button(ui, deed.name(), false);

            if widgets::tip(response, deed.name(), &[deed.effect()]).clicked() {
                requests.push(Request::Deed(deed));
            }
        });

        widgets::dim(ui, blocked.unwrap_or(deed.effect()));
    }

    ui.separator();
    widgets::dim(
        ui,
        &format!("The Grand Chaos draws nearer: {:.0}%", context.model.doom),
    );
}
