//! The card of something broken out: what it is, how it goes and what can be done.

use civ_sim::Dealing;
use eframe::egui::{Align, Layout, RichText, Ui};

use super::{
    Facts, Request, State,
    model::Broken,
    theme::{self, AMBER, EMBER, MEADOW},
    widgets,
};

/// How wide the card is, in points.
pub(crate) const WIDTH: f32 = 380.0;

fn button(ui: &mut Ui, label: &str, blocked: Option<&str>, tip: &str) -> bool {
    ui.add_enabled_ui(blocked.is_none(), |ui| {
        let response = widgets::button(ui, label, false);
        let mut lines = vec![tip];

        lines.extend(blocked);

        widgets::tip(response, label, &lines).clicked()
    })
    .inner
}

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State, requests: &mut Vec<Request>) {
    let Some(broken) = state
        .rift
        .and_then(|id| context.model.rifts.iter().find(|broken| broken.id == id))
    else {
        // It has ended while being looked at.
        state.rift = None;

        return;
    };
    let width = ui.available_width() - 4.0;
    let paused = (state.speed == 0).then_some("Not while paused");

    ui.horizontal(|ui| {
        ui.label(
            RichText::new(broken.name)
                .font(theme::bold(theme::LARGE))
                .color(AMBER),
        );
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            if widgets::button(ui, "Close", false).clicked() {
                state.rift = None;
            }
        });
    });
    widgets::dim(ui, &broken.whereabouts);
    ui.add(eframe::egui::Label::new(broken.text).wrap());

    if !broken.visit {
        ui.label(format!("Ripeness {:.0}%", broken.strength * 100.0));
        widgets::meter(ui, width, broken.strength as f32, EMBER);
        ui.label(format!("Contained {:.0}%", broken.contained * 100.0));
        widgets::meter(ui, width, broken.contained as f32, MEADOW);
    }

    widgets::dim(ui, broken.threat);
    ui.separator();
    choices(ui, broken, paused, requests);
}

fn choices(ui: &mut Ui, broken: &Broken, paused: Option<&str>, requests: &mut Vec<Request>) {
    let id = broken.id;
    let mut ask = |dealing| requests.push(Request::Rift { id, dealing });

    if !broken.visit {
        widgets::dim(
            ui,
            &format!("{} sent. One warden's worth holds it still.", broken.sent),
        );
    }

    ui.horizontal_wrapped(|ui| {
        let price = format!("{}: {}", broken.pay, broken.price);

        if broken.visit {
            if button(ui, &price, paused.or(broken.no_pay), "Two more to feed and house") {
                ask(Dealing::Pay);
            }

            if button(ui, "Send them away", paused, "Nothing is lost, or gained") {
                ask(Dealing::Dismiss);
            }

            return;
        }

        if button(
            ui,
            "Send one",
            paused.or(broken.no_send),
            "Wardens, priests, weavers or the unassigned. Brings something back",
        ) {
            ask(Dealing::Send);
        }

        let none = (broken.sent == 0).then_some("Nobody has been sent");

        if button(ui, "Call one back", none, "They return to their work") {
            ask(Dealing::Recall);
        }

        if button(
            ui,
            &price,
            paused.or(broken.no_pay),
            "Ends it at once and brings nothing. Each one bought makes the next dearer",
        ) {
            ask(Dealing::Pay);
        }
    });
}
