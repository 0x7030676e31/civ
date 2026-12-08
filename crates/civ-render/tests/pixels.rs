//! Every art pixel must reach the screen as one solid square, wherever the camera stands.

use std::sync::{Mutex, MutexGuard, PoisonError};

use civ_render::{Quad, TextureKey, camera::Camera, headless::Headless};

/// Held by each test while it has a graphics device. Several at once have crashed the software graphics
/// driver CI uses on Linux.
fn one_at_a_time() -> MutexGuard<'static, ()> {
    static DEVICES: Mutex<()> = Mutex::new(());

    // A test that failed while holding it has left nothing behind to protect.
    DEVICES.lock().unwrap_or_else(PoisonError::into_inner)
}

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

    // Taken before the device is made, so that it is let go after it.
    let _alone = one_at_a_time();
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
                source: (0, 0),
                x: -20,
                y: -13,
                width,
                height,
                flip,
                lean: 0.0,
                tint: civ_render::PLAIN,
                outline: false,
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

#[test]
fn a_leaning_picture_moves_whole_rows_and_a_part_of_a_picture_can_be_drawn() {
    if std::env::var_os("CIV_SKIP_GPU").is_some() {
        return;
    }

    // Taken before the device is made, so that it is let go after it.
    let _alone = one_at_a_time();
    let mut gpu = Headless::new().expect("a graphics adapter (set CIV_SKIP_GPU=1 where there is none)");
    let key = TextureKey::Atlas;

    gpu.renderer
        .upload(&gpu.device, &gpu.queue, key, (64, 40), &checked(64, 40));

    // A part 8 wide and 10 high, starting at (16, 20), its top row moved 3 pixels right.
    let quad = Quad {
        texture: key,
        source: (16, 20),
        x: 0,
        y: 0,
        width: 8,
        height: 10,
        flip: false,
        lean: 3.0,
        tint: civ_render::PLAIN,
        outline: false,
    };
    let view = Camera::new(8.0, 5.0, 1).view(16, 10);
    let shown = gpu.render(&view, &[quad]);

    for row in 0..10_i64 {
        let moved = (3.0 * (10 - row) as f64 / 10.0).round() as i64;

        for x in 0..view.size.0 {
            let column = view.left + i64::from(x) - moved;
            let screen_row = row - view.top;

            if !(0..i64::from(view.size.1)).contains(&screen_row) {
                continue;
            }

            let index = (screen_row as u32 * view.size.0 + x) as usize * 4;
            let expected = if (0..8).contains(&column) {
                [(16 + column) as u8 * 3 + 1, (20 + row) as u8 * 5 + 1, 200]
            } else {
                [0, 0, 0]
            };

            assert_eq!(shown[index..index + 3], expected, "row {row}, screen x {x}");
        }
    }
}

#[test]
fn an_outline_rims_the_shape_by_a_pixel_and_washes_over_it() {
    if std::env::var_os("CIV_SKIP_GPU").is_some() {
        return;
    }

    // Taken before the device is made, so that it is let go after it.
    let _alone = one_at_a_time();
    let mut gpu = Headless::new().expect("a graphics adapter (set CIV_SKIP_GPU=1 where there is none)");
    let key = TextureKey::Ground {
        epoch: 0,
        cx: 0,
        cy: 0,
    };
    // One solid pixel in the middle of three by three.
    let mut picture = vec![0_u8; 3 * 3 * 4];

    picture[4 * 4..5 * 4].copy_from_slice(&[10, 20, 30, 255]);
    gpu.renderer
        .upload(&gpu.device, &gpu.queue, key, (3, 3), &picture);

    let view = Camera::new(0.0, 0.0, 1).view(21, 21);
    let quad = Quad {
        texture: key,
        source: (0, 0),
        x: view.left + 5,
        y: view.top + 5,
        width: 3,
        height: 3,
        flip: false,
        lean: 0.0,
        tint: [200, 100, 50, 255],
        outline: true,
    };
    let screen = gpu.render(&view, &[quad]);
    let at = |x: u32, y: u32| {
        let index = ((y * view.size.0 + x) * 4) as usize;

        [screen[index], screen[index + 1], screen[index + 2]]
    };
    let middle = (6, 6);

    for (x, y) in [(5, 6), (7, 6), (6, 5), (6, 7)] {
        assert_eq!(at(x, y), [200, 100, 50], "rim at {x},{y}");
    }

    // Corners are not rim, and the shape itself is only washed.
    assert_eq!(at(5, 5), [0, 0, 0]);
    assert!(at(middle.0, middle.1)[0] > 0 && at(middle.0, middle.1)[0] < 60);
}
