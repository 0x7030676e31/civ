//! The panels that only tell: stores, the ages and chaos.

use civ_content::{age::Age, band::Band};
use civ_sim::chaos::{Deed, Force};
use eframe::egui::{Align, Label, Layout, RichText, Sense, Ui, vec2};

use super::{
    Facts, Request, Subject,
    art::Icon,
    model::Held,
    theme::{self, AMBER, DIM, EMBER, MEADOW, RIFT, SAND},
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
fn forces(ui: &mut Ui, heading: &str, forces: &[Force], colour: eframe::egui::Color32) {
    let mut ordered = forces.to_vec();

    ordered.sort_by(|a, b| b.value.total_cmp(&a.value));
    ui.spacing_mut().item_spacing.y = 4.0;
    widgets::heading(ui, heading);

    for Force { name, value, hint } in ordered {
        let row = ui.horizontal(|ui| {
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.label(RichText::new(format!("{value:.1}")).color(colour));
                // A long name is cut short rather than taking a second line.
                ui.with_layout(Layout::left_to_right(Align::Center), |ui| {
                    ui.add(Label::new(name).truncate());
                });
            });
        });
        let row = row.response.interact(Sense::hover());

        widgets::tip(row, name, &[hint]);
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
                let name = RichText::new(format!("{}  {}", def.numeral, def.name))
                    .font(theme::bold(theme::HEADLINE));

                ui.label(name.color(if reached { AMBER } else { DIM }));
                widgets::dim(ui, def.summary);
            });
        });
    }

    widgets::dim(ui, "What lies further on is not yet imagined.");
    ui.separator();
    widgets::dim(ui, "Discoveries come with the rules.");
}

/// The level: the band it is in and the number, the bar of all the bands, and what this one means.
fn level_now(ui: &mut Ui, context: &Facts<'_>) {
    let (level, target) = context.model.chaos;
    let now = Band::at(level);

    ui.horizontal(|ui| {
        ui.label(
            RichText::new(now.def().name)
                .font(theme::bold(theme::HEADLINE))
                .color(AMBER),
        );
        ui.add_space(theme::GAP);
        ui.label(RichText::new(format!("{level:.0}%")).font(theme::bold(theme::HEADLINE)));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            widgets::dim(ui, &format!("drifting towards {target:.0}%"));
        });
    });
    ui.add_space(theme::GAP);

    let bar = band_bar(ui, (level, target), vec2(ui.available_width() - 4.0, 14.0));

    // The other stretches are told of on the bar.
    bar.on_hover_ui(|ui| {
        ui.set_max_width(280.0);

        for band in Band::ALL {
            let def = band.def();
            let name = format!("{} from {:.0}%", def.name, def.from);

            ui.label(RichText::new(name).color(band_colour(band)));
            ui.label(RichText::new(def.summary).font(theme::body(theme::SMALL)));
        }
    });
    ui.add_space(theme::GAP);
    widgets::dim(ui, now.def().summary);
}

/// How far the clock to the Grand Chaos has run.
fn grand(ui: &mut Ui, doom: f32) {
    let all = ui.vertical(|ui| {
        ui.horizontal(|ui| {
            widgets::heading(ui, "The Grand Chaos");
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.label(RichText::new(format!("{doom:.0}%")).font(theme::bold(theme::BODY)));
            });
        });
        widgets::meter(ui, ui.available_width() - 4.0, doom / 100.0, RIFT);
    });

    widgets::tip(
        all.response.interact(Sense::hover()),
        "The Grand Chaos",
        &[
            "It draws nearer all the time, faster the wilder things are.",
            "When the bar fills, a day of omens begins, then three trials that end the run.",
        ],
    );
}

/// The two deeds that move the level, and why one cannot be done.
fn deeds(ui: &mut Ui, context: &Facts<'_>, paused: bool, requests: &mut Vec<Request>) {
    let mut held_back = None;

    ui.horizontal_wrapped(|ui| {
        for (deed, blocked) in Deed::ALL.into_iter().zip(context.model.deeds) {
            // Nothing is paid for while time stands still.
            let blocked = blocked.or(paused.then_some("Not while paused"));

            if held_back.is_none() {
                held_back = blocked.map(|why| format!("{}: {why}", deed.name()));
            }
            ui.add_enabled_ui(blocked.is_none(), |ui| {
                let response = widgets::button(ui, deed.name(), false);
                let mut lines = vec![deed.effect(), "Once a day"];

                lines.extend(blocked);

                if widgets::tip(response, deed.name(), &lines).clicked() {
                    requests.push(Request::Deed(deed));
                }
            });
        }
    });

    if let Some(why) = held_back {
        widgets::dim(ui, &why);
    }
}

pub(crate) fn chaos(ui: &mut Ui, context: &Facts<'_>, paused: bool, requests: &mut Vec<Request>) {
    /// Room between one part of the panel and the next.
    const APART: f32 = 8.0;

    let part = |ui: &mut Ui| {
        ui.add_space(APART);
        ui.separator();
        ui.add_space(APART);
    };

    level_now(ui, context);
    ui.add_space(APART * 2.0);
    grand(ui, context.model.doom);

    if context.model.surge.is_some() || !context.model.rifts.is_empty() {
        part(ui);
    }

    if let Some(surge) = &context.model.surge {
        ui.label(RichText::new(format!("A surge breaks in {surge}.")).color(EMBER));
    }

    for broken in &context.model.rifts {
        let held = if broken.anchored { " · held" } else { "" };
        let words = format!("{} · {}{held}", broken.name, broken.whereabouts);
        let response = widgets::button(ui, &words, false);

        if widgets::tip(response, broken.name, &[broken.threat, "Click to see to it"]).clicked() {
            requests.push(Request::Look(Subject::Rift(broken.id)));
        }
    }

    part(ui);
    ui.spacing_mut().item_spacing.x = theme::MARGIN * 1.5;
    ui.columns(2, |columns| {
        forces(&mut columns[0], "Stirring it", &context.model.sources, EMBER);
        forces(&mut columns[1], "Calming it", &context.model.sinks, MEADOW);
    });
    ui.spacing_mut().item_spacing.x = theme::GAP;
    part(ui);
    deeds(ui, context, paused, requests);
}
