//! Where each part of the interface goes, for a window of any size. Sizes are in points.

use eframe::egui::{Rect, pos2, vec2};

use super::theme::MARGIN;

/// Narrower than this the top bar drops words and the logo; wider than `WIDE` it is a single row.
const MEDIUM: f32 = 760.0;
const WIDE: f32 = 1180.0;
/// A panel needs this much to stand beside the day panel; otherwise it takes its place.
pub(crate) const BESIDE: f32 = 440.0;
/// Room kept at the foot for the speed buttons, their margin and a gap; and for the line about the tool in
/// hand, which sits above them where the two would meet.
pub(crate) const FOOT: f32 = 76.0;
pub(crate) const HINT: f32 = 48.0;
/// A window lower than this starts with the day's details folded away.
const LOW: f32 = 470.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Width {
    Narrow,
    Medium,
    Wide,
}

impl Width {
    pub(crate) fn of(points: f32) -> Self {
        if points >= WIDE {
            Self::Wide
        } else if points >= MEDIUM {
            Self::Medium
        } else {
            Self::Narrow
        }
    }

    /// The width of the day panel.
    pub(crate) fn day_panel(self) -> f32 {
        match self {
            Self::Wide => 280.0,
            Self::Medium => 248.0,
            Self::Narrow => 224.0,
        }
    }
}

/// How the room over the world is shared.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Layout {
    pub(crate) day_panel: f32,
    /// Whether the day panel shows while a panel is open.
    pub(crate) beside: bool,
    /// The most a panel may take.
    pub(crate) panel: Rect,
    /// Whether there is too little height for the day's details.
    pub(crate) low: bool,
}

/// `world` is the part of the window under the top bar.
pub(crate) fn layout(world: Rect) -> Layout {
    let day_panel = Width::of(world.width()).day_panel();
    let beside = world.width() - day_panel - 3.0 * MARGIN >= BESIDE;
    let left = if beside {
        world.left() + 2.0 * MARGIN + day_panel
    } else {
        world.left() + MARGIN
    };
    let top = world.top() + MARGIN;
    let size = vec2(
        world.right() - MARGIN - left,
        (world.bottom() - FOOT - top).max(0.0),
    );

    Layout {
        day_panel,
        beside,
        panel: Rect::from_min_size(pos2(left, top), size),
        low: world.height() < LOW,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn world(width: f32, height: f32) -> Rect {
        Rect::from_min_size(pos2(0.0, 60.0), vec2(width, height))
    }

    #[test]
    fn a_panel_stays_in_the_window_and_clear_of_the_day_panel_and_the_foot() {
        for width in [640, 700, 760, 900, 1180, 1600, 2560] {
            for height in [360, 480, 700, 1400] {
                let world = world(width as f32, height as f32);
                let layout = layout(world);

                assert!(world.contains_rect(layout.panel), "{width}×{height}");
                assert!(layout.panel.bottom() <= world.bottom() - FOOT);
                assert!(layout.panel.width() >= BESIDE.min(world.width() - 2.0 * MARGIN));

                if layout.beside {
                    assert!(layout.panel.left() >= MARGIN + layout.day_panel);
                }
            }
        }
    }

    #[test]
    fn small_windows_give_the_panel_the_day_panels_place() {
        assert!(!layout(world(660.0, 500.0)).beside);
        assert!(layout(world(1000.0, 500.0)).beside);
    }
}
