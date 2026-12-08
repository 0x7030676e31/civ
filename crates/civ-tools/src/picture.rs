//! Writing pictures to disk.

use std::{fs::File, io::BufWriter, path::Path};

/// Writes four bytes a pixel as a PNG file.
pub(crate) fn save(path: &Path, (width, height): (u32, u32), rgba: &[u8]) -> Result<(), String> {
    let failed = |error: &dyn std::fmt::Display| format!("{}: {error}", path.display());
    let file = File::create(path).map_err(|error| failed(&error))?;
    let mut encoder = png::Encoder::new(BufWriter::new(file), width, height);

    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .and_then(|mut writer| writer.write_image_data(rgba))
        .map_err(|error| failed(&error))
}
