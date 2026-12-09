//! The panel at the top left: the age, the day and its sky, and the news.

use eframe::egui::{self, Align2, Color32, Rect, RichText, Ui, pos2, vec2};

use super::{
    Facts, Panel, State,
    art::Icon,
    layout::Layout,
    theme::{self, AMBER, BONE, DIM, EMBER, GRASS, MEADOW},
    widgets,
};

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State, places: Layout) {
    let model = context.model;
    let folded = state.folded.unwrap_or(places.low);
    let width = places.day_panel - 2.0 * (theme::MARGIN + theme::LINE);

    ui.set_width(places.day_panel);
    widgets::panel(ui, |ui| {
        ui.set_width(width);
        age_banner(ui, context, state, folded, width);

        if folded {
            fold_button(ui, state, folded, width);

            return;
        }

        ui.separator();

        let season = model.season.name();

        widgets::heading(ui, &format!("Day {} · {season}", model.day));
        widgets::dim(
            ui,
            &format!(
                "{}, {} · season day {} of {}",
                model.clock, model.weather, model.season_day.0, model.season_day.1
            ),
        );

        widgets::dim(ui, &model.daylight);

        if model.grace_days > 0 {
            let text = format!("Grace: {} days left", model.grace_days);
            let response = ui.label(RichText::new(text).color(MEADOW));

            widgets::tip(
                response,
                "Grace period",
                &["Until it ends nobody starves or leaves, and nothing burns, breaks or raids."],
            );
        }

        if let Some(surge) = &model.surge {
            ui.label(RichText::new(format!("A surge of chaos in {surge}")).color(EMBER));
        }

        ui.separator();
        widgets::heading(ui, model.sky.0);
        widgets::dim(ui, model.sky.1);
        fold_button(ui, state, folded, width);
    });

    // The news goes when there is little height.
    if places.low {
        return;
    }

    for (message, bad) in &model.messages {
        let shown = widgets::panel(ui, |ui| {
            ui.set_width(width);
            ui.add(egui::Label::new(message.as_str()).wrap());
        });
        let stripe = Rect::from_min_size(
            shown.response.rect.min + vec2(5.0, 10.0),
            vec2(3.0, shown.response.rect.height() - 20.0),
        );

        let colour = if *bad { EMBER } else { GRASS };

        ui.painter().rect_filled(stripe, egui::CornerRadius::ZERO, colour);
    }
}

/// The age across the head of the panel, and the way into the ages.
fn age_banner(ui: &mut Ui, context: &Facts<'_>, state: &mut State, folded: bool, width: f32) {
    let model = context.model;
    let age = model.age.def();
    let line = if folded {
        format!("Day {} · {}", model.day, model.clock)
    } else {
        format!("Age {} · view the ages", age.numeral)
    };
    let icon = context.art.icon(Icon::of_age(model.age));
    let shown = widgets::pixels(ui, icon, 3.0);
    let (rect, response) = ui.allocate_exact_size(vec2(width, 44.0), egui::Sense::click());
    let painter = ui.painter().with_clip_rect(rect);
    let words = rect.left() + 40.0;

    widgets::draw(
        &painter,
        icon,
        Rect::from_center_size(pos2(rect.left() + 17.0, rect.center().y), shown),
        Color32::WHITE,
    );
    painter.text(
        pos2(words, rect.top() + 13.0),
        Align2::LEFT_CENTER,
        age.name,
        theme::bold(theme::HEADLINE),
        AMBER,
    );
    painter.text(
        pos2(words, rect.bottom() - 8.0),
        Align2::LEFT_CENTER,
        line,
        theme::body(theme::SMALL),
        DIM,
    );

    let response = widgets::named(response, "View the ages").on_hover_cursor(egui::CursorIcon::PointingHand);

    if widgets::tip(response, age.name, &[age.summary]).clicked() {
        // Ages are looked over in the research panel until they have a screen of their own.
        state.toggle(Panel::Research);
    }
}

/// A strip along the foot of the panel that folds the day's details away or brings them back.
fn fold_button(ui: &mut Ui, state: &mut State, folded: bool, width: f32) {
    let (rect, response) = ui.allocate_exact_size(vec2(width, 14.0), egui::Sense::click());
    let colour = if response.hovered() { BONE } else { DIM };
    // A chevron, pointing the way the details will go.
    let tip = if folded { 3.0 } else { -3.0 };
    let middle = rect.center();

    ui.painter().add(egui::Shape::line(
        vec![
            middle + vec2(-6.0, -tip),
            middle + vec2(0.0, tip),
            middle + vec2(6.0, -tip),
        ],
        egui::Stroke::new(theme::LINE, colour),
    ));

    let hint = if folded {
        "Show the day's details"
    } else {
        "Fold the details away"
    };
    let response = widgets::named(response, hint).on_hover_cursor(egui::CursorIcon::PointingHand);

    if response.on_hover_text(hint).clicked() {
        state.folded = Some(!folded);
    }
}
