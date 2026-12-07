//! Every art pixel must reach the screen as one solid square, wherever the camera stands.

use civ_render::{Quad, TextureKey, camera::Camera, headless::Headless};

/// A picture in which every pixel has its own colour.
fn checked(width: u32, height: u32) -> Vec<u8> {
    (0..height)
        .flat_map(|y| (0..width).flat_map(move |x| [x as u8 * 3 + 1, y as u8 * 5 + 1, 200, 255]))
        .collect()
}

#[test]
fn art_pixels_are_whole_squares_and_mirroring_is_exact() {
    // Skipping has to be asked for: a test that quietly does nothing looks like a pass.
    if std::env::var_os("CIV_SKIP_GPU").is_some() {
        return;
    }

    let mut gpu = Headless::new().expect("a graphics adapter (set CIV_SKIP_GPU=1 where there is none)");
    let key = TextureKey::Ground {
        epoch: 0,
        cx: 0,
        cy: 0,
    };
    let (width, height) = (64_u32, 40_u32);

    gpu.renderer.upload(
        &gpu.device,
        &gpu.queue,
        key,
        (width, height),
        &checked(width, height),
    );

    for zoom in [1, 2, 3, 4, 7] {
        for (x, y, flip) in [
            (0.0, 0.0, false),
            (3.4, -2.7, false),
            (-5.95, 4.05, true),
            (11.5, 7.49, true),
        ] {
            let view = Camera::new(x, y, zoom).view(101, 77);
            let quad = Quad {
                texture: key,
                x: -20,
                y: -13,
                width,
                height,
                flip,
            };
            let screen = gpu.render(&view, &[quad]);

            for sy in 0..view.size.1 {
                for sx in 0..view.size.0 {
                    // Which art pixel this screen pixel belongs to, in whole numbers.
                    let ax = view.left + i64::from((sx + view.shift.0) / zoom) - quad.x;
                    let ay = view.top + i64::from((sy + view.shift.1) / zoom) - quad.y;
                    let inside = (0..i64::from(width)).contains(&ax) && (0..i64::from(height)).contains(&ay);
                    let from_x = if flip { i64::from(width) - 1 - ax } else { ax };
                    let expected = if inside {
                        [from_x as u8 * 3 + 1, ay as u8 * 5 + 1, 200, 255]
                    } else {
                        [0, 0, 0, 255]
                    };
                    let at = (sy * view.size.0 + sx) as usize * 4;

                    assert_eq!(
                        screen[at..at + 4],
                        expected,
                        "zoom {zoom}, flip {flip}, screen {sx},{sy}"
                    );
                }
            }
        }
    }
}
