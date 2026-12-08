//! What happened when the game ran, written to `log.txt` beside the save. A game with no console that fails
//! says nothing by itself: here it says why, and on Windows the log is opened for the player.
//!
//! Some graphics drivers take the whole program down while starting, leaving nothing to catch. So the way of
//! drawing to try next is noted before each start and confirmed once a frame is on screen: after a start that
//! never got that far, the next one goes another way.

use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::Arc,
};

use eframe::wgpu::Backends;

const LOG: &str = "log.txt";
const BEFORE: &str = "log.before.txt";
const GRAPHICS: &str = "graphics.txt";

/// The ways of drawing tried on Windows, in turn. Direct3D comes first: left to choose, wgpu took one that
/// closed the game at once on the first real PC it met (an Intel UHD 630), where Direct3D and OpenGL drew.
const WINDOWS: [(&str, Backends); 3] = [
    ("dx12", Backends::DX12),
    ("gl", Backends::GL),
    ("vulkan", Backends::VULKAN),
];

#[derive(Debug, Clone)]
pub(crate) struct Report {
    log: Arc<PathBuf>,
    graphics: Arc<PathBuf>,
    /// Which of the ways of drawing this start uses, on Windows.
    way: usize,
}

fn append(path: &Path, line: &str) {
    // Nothing can be done if even the log cannot be written.
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{line}");
    }
}

/// The way noted in a file by name, the first if there is none.
fn noted(path: &Path) -> usize {
    fs::read_to_string(path)
        .ok()
        .and_then(|text| WINDOWS.iter().position(|&(name, _)| name == text.trim()))
        .unwrap_or(0)
}

impl Report {
    /// Begins a new log in a folder, keeping the last one.
    pub(crate) fn begin(folder: &Path) -> Self {
        let _ = fs::create_dir_all(folder);
        let log = folder.join(LOG);
        let graphics = folder.join(GRAPHICS);

        let _ = fs::rename(&log, folder.join(BEFORE));
        let _ = File::create(&log);

        let way = noted(&graphics);

        if cfg!(windows) {
            let _ = fs::write(&graphics, WINDOWS[(way + 1) % WINDOWS.len()].0);
        }

        let report = Self {
            log: Arc::new(log),
            graphics: Arc::new(graphics),
            way,
        };

        report.note(&format!(
            "CiV {} on {} {}",
            env!("CARGO_PKG_VERSION"),
            std::env::consts::OS,
            std::env::consts::ARCH
        ));

        report
    }

    /// The graphics backends to ask for, if not whatever wgpu would pick.
    pub(crate) fn backends(&self) -> Option<Backends> {
        cfg!(windows).then(|| WINDOWS[self.way].1)
    }

    pub(crate) fn note(&self, line: &str) {
        append(&self.log, line);
    }

    /// A frame has reached the screen: this way of drawing works, and is used again.
    pub(crate) fn drawn(&self) {
        self.note("Drawing");

        if cfg!(windows) {
            let _ = fs::write(self.graphics.as_ref(), WINDOWS[self.way].0);
        }
    }

    /// Writes down why the game is stopping and shows the log.
    pub(crate) fn fail(&self, why: &str) {
        self.note(why);
        self.note("Starting the game again will try another way of drawing.");

        if cfg!(windows) {
            let _ = std::process::Command::new("notepad.exe")
                .arg(self.log.as_ref())
                .spawn();
        }
    }

    /// Has panics, and the warnings of the libraries below, written to the log.
    pub(crate) fn watch(&self) {
        let report = self.clone();
        let usual = std::panic::take_hook();

        std::panic::set_hook(Box::new(move |panic| {
            report.fail(&format!("Crashed: {panic}"));
            usual(panic);
        }));

        if log::set_boxed_logger(Box::new(self.clone())).is_ok() {
            log::set_max_level(log::LevelFilter::Warn);
        }
    }
}

impl log::Log for Report {
    fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
        metadata.level() <= log::Level::Warn
    }

    fn log(&self, record: &log::Record<'_>) {
        if self.enabled(record.metadata()) {
            self.note(&format!(
                "{} {}: {}",
                record.level(),
                record.target(),
                record.args()
            ));
        }
    }

    fn flush(&self) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_log_is_begun_the_last_one_kept_and_failures_written() {
        let folder = std::env::temp_dir().join(format!("civ-report-{}", std::process::id()));
        let first = Report::begin(&folder);

        first.fail("Crashed: for the test");
        Report::begin(&folder);

        let before = fs::read_to_string(folder.join(BEFORE)).expect("the last log is kept");

        assert!(before.contains("Crashed: for the test"), "{before}");

        let now = fs::read_to_string(folder.join(LOG)).expect("a new log");

        assert!(now.starts_with("CiV "), "{now}");
        let _ = fs::remove_dir_all(folder);
    }

    #[test]
    fn a_noted_way_of_drawing_is_read_back_and_nonsense_is_the_first() {
        let path = std::env::temp_dir().join(format!("civ-way-{}", std::process::id()));

        assert_eq!(noted(&path), 0);
        fs::write(&path, "gl\n").expect("the file can be written");
        assert_eq!(noted(&path), 1);
        // What an earlier build wrote there.
        fs::write(&path, "2").expect("the file can be written");
        assert_eq!(noted(&path), 0);
        let _ = fs::remove_file(path);
    }
}
