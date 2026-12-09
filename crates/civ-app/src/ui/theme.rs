//! The look: colours, sizes, fonts and egui's settings. Panels take all of these from here.

use std::sync::Arc;

use eframe::egui::{
    self, Color32, FontData, FontDefinitions, FontFamily, FontId, Stroke, TextStyle, style::ScrollStyle,
};

const fn rgb(hex: u32) -> Color32 {
    Color32::from_rgb((hex >> 16) as u8, (hex >> 8) as u8, hex as u8)
}

// From the game's palette.
pub(crate) const INK: Color32 = rgb(0x2e1f2e);
pub(crate) const PANEL: Color32 = rgb(0x4a364a);
pub(crate) const BUTTON: Color32 = rgb(0x655b69);
pub(crate) const HOVER: Color32 = rgb(0x57506a);
pub(crate) const STONE: Color32 = rgb(0x8d838c);
pub(crate) const BONE: Color32 = rgb(0xf8f2e6);
pub(crate) const DIM: Color32 = rgb(0xbcb2bf);
pub(crate) const SAND: Color32 = rgb(0xe9cb8f);
pub(crate) const AMBER: Color32 = rgb(0xf3aa51);
pub(crate) const EMBER: Color32 = rgb(0xe27c40);
pub(crate) const MEADOW: Color32 = rgb(0x73a554);
pub(crate) const GRASS: Color32 = rgb(0x4b824b);
pub(crate) const RIFT: Color32 = rgb(0xdf499d);
/// The lit edge of a panel, darker than its face, as the web game draws it.
pub(crate) const BEVEL: Color32 = rgb(0x3a3146);

/// Space between things, and round the edges of the screen and of panels, in points.
pub(crate) const GAP: f32 = 6.0;
pub(crate) const MARGIN: f32 = 12.0;
/// The width of the ink and bevel lines.
pub(crate) const LINE: f32 = 2.0;

pub(crate) const SMALL: f32 = 13.0;
pub(crate) const BODY: f32 = 15.0;
pub(crate) const LARGE: f32 = 17.0;
/// The name of an age, a band of chaos or a screen.
pub(crate) const HEADLINE: f32 = 21.0;
pub(crate) const TITLE: f32 = 28.0;
pub(crate) const LOGO: f32 = 48.0;

/// The ordinary face.
pub(crate) fn body(size: f32) -> FontId {
    FontId::new(size, FontFamily::Proportional)
}

/// The heavy face, for numbers and names.
pub(crate) fn bold(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("bold".into()))
}

/// The blackletter face, of the game's name.
pub(crate) fn title(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("title".into()))
}

macro_rules! font {
    ($file:literal) => {
        Arc::new(FontData::from_static(include_bytes!(concat!(
            "../../../../assets/fonts/",
            $file
        ))))
    };
}

fn fonts() -> FontDefinitions {
    let mut fonts = FontDefinitions::default();
    // egui's own fonts stay behind ours, for marks ours do not have.
    let behind = fonts.families[&FontFamily::Proportional].clone();

    for (name, data) in [
        ("semibold", font!("nunito-semibold.ttf")),
        ("extrabold", font!("nunito-extrabold.ttf")),
        ("jacquard", font!("jacquard24.ttf")),
    ] {
        fonts.font_data.insert(name.to_owned(), data);
    }

    for (family, name) in [
        (FontFamily::Proportional, "semibold"),
        (FontFamily::Name("bold".into()), "extrabold"),
        (FontFamily::Name("title".into()), "jacquard"),
    ] {
        let mut faces = vec![name.to_owned()];

        faces.extend(behind.iter().cloned());
        fonts.families.insert(family, faces);
    }

    fonts
}

/// Sets up egui. Once, when the window opens.
pub(crate) fn install(context: &egui::Context) {
    context.set_fonts(fonts());
    context.set_theme(egui::ThemePreference::Dark);
    context.all_styles_mut(|style| {
        style.text_styles.insert(TextStyle::Small, body(SMALL));
        style.text_styles.insert(TextStyle::Body, body(BODY));
        style.text_styles.insert(TextStyle::Button, body(BODY));
        style.text_styles.insert(TextStyle::Heading, title(TITLE));
        style.spacing.item_spacing = egui::vec2(GAP, GAP);
        // A scrollbar takes its own room, so it never covers what is under it.
        style.spacing.scroll = ScrollStyle::solid();
        style.interaction.selectable_labels = false;

        let visuals = &mut style.visuals;
        let square = egui::CornerRadius::ZERO;

        visuals.override_text_color = Some(BONE);
        visuals.panel_fill = PANEL;
        visuals.window_fill = BEVEL;
        visuals.window_stroke = Stroke::new(LINE, INK);
        visuals.window_corner_radius = square;
        visuals.menu_corner_radius = square;
        visuals.extreme_bg_color = INK;
        visuals.selection.bg_fill = HOVER;

        for widget in [
            &mut visuals.widgets.noninteractive,
            &mut visuals.widgets.inactive,
            &mut visuals.widgets.hovered,
            &mut visuals.widgets.active,
            &mut visuals.widgets.open,
        ] {
            widget.corner_radius = square;
        }

        visuals.widgets.noninteractive.bg_stroke = Stroke::new(LINE, INK);
        visuals.widgets.inactive.bg_fill = BUTTON;
        visuals.widgets.inactive.weak_bg_fill = BUTTON;
        visuals.widgets.hovered.bg_fill = HOVER;
        visuals.widgets.hovered.weak_bg_fill = HOVER;
    });
}
