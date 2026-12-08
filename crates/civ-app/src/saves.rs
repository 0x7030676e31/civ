//! The save file on disk, in the user's data folder. It is written aside and then moved into place, and the
//! one before it is kept, so that a crash or a full disk cannot take the camp with it.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use civ_sim::Sim;

const SAVE: &str = "save.json";
/// The save before the last, in case the last cannot be read.
const BACKUP: &str = "save.backup.json";
/// The camp that was left when a new one was founded.
const LEFT: &str = "save.left.json";
/// A save that could not be read is set here, never written over.
const UNREADABLE: &str = "save.unreadable.json";

#[derive(Debug, Clone)]
pub(crate) struct Saves {
    folder: PathBuf,
}

/// What was found on disk.
#[derive(Debug)]
pub(crate) enum Found {
    Nothing,
    Run(Box<Sim>),
    /// The run came from the backup, the save itself being damaged.
    Backup(Box<Sim>),
    /// There was a save, but neither it nor its backup could be read.
    Unreadable,
}

fn read(path: &Path) -> Option<Sim> {
    Sim::load(&fs::read_to_string(path).ok()?).ok()
}

impl Saves {
    pub(crate) fn in_folder(folder: PathBuf) -> Self {
        Self { folder }
    }

    pub(crate) fn folder(&self) -> &Path {
        &self.folder
    }

    /// The usual place for the system the game runs on, or the folder named in `CIV_DATA`.
    pub(crate) fn usual() -> Option<Self> {
        let variable = |name| std::env::var_os(name).map(PathBuf::from);
        let folder = variable("CIV_DATA").or_else(|| {
            if cfg!(windows) {
                variable("APPDATA").map(|data| data.join("CiV"))
            } else if cfg!(target_os = "macos") {
                variable("HOME").map(|home| home.join("Library/Application Support/CiV"))
            } else {
                variable("XDG_DATA_HOME")
                    .or_else(|| variable("HOME").map(|home| home.join(".local/share")))
                    .map(|data| data.join("civ"))
            }
        })?;

        Some(Self::in_folder(folder))
    }

    pub(crate) fn load(&self) -> Found {
        let save = self.folder.join(SAVE);
        let backup = self.folder.join(BACKUP);

        if let Some(sim) = read(&save) {
            return Found::Run(Box::new(sim));
        }

        if !save.exists() && !backup.exists() {
            return Found::Nothing;
        }

        // Kept for whoever wants to look, before anything is written again.
        if save.exists() {
            let _ = fs::rename(&save, self.folder.join(UNREADABLE));
        }

        read(&backup).map_or(Found::Unreadable, |sim| Found::Backup(Box::new(sim)))
    }

    fn write_aside(&self, name: &str, text: &str) -> io::Result<PathBuf> {
        fs::create_dir_all(&self.folder)?;

        let aside = self.folder.join(format!("{name}.new"));

        fs::write(&aside, text)?;

        Ok(aside)
    }

    pub(crate) fn write(&self, sim: &Sim) -> io::Result<()> {
        let aside = self.write_aside(SAVE, &sim.save())?;
        let save = self.folder.join(SAVE);

        if save.exists() {
            fs::rename(&save, self.folder.join(BACKUP))?;
        }

        fs::rename(aside, save)
    }

    /// Sets aside the camp being left for a new one.
    pub(crate) fn leave(&self, sim: &Sim) -> io::Result<()> {
        let aside = self.write_aside(LEFT, &sim.save())?;

        fs::rename(aside, self.folder.join(LEFT))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> Saves {
        let folder = std::env::temp_dir().join(format!("civ-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);

        Saves::in_folder(folder)
    }

    #[test]
    fn a_written_run_is_found_again_and_a_damaged_one_falls_back() {
        let saves = scratch("saves");
        let mut sim = Sim::new("kept");

        assert!(matches!(saves.load(), Found::Nothing));

        saves.write(&sim).expect("it can be written");
        sim.step();
        saves.write(&sim).expect("it can be written again");

        let Found::Run(found) = saves.load() else {
            panic!("the save was not found");
        };

        assert_eq!(found.save(), sim.save());

        fs::write(saves.folder.join(SAVE), "half a sav").expect("it can be spoiled");
        assert!(matches!(saves.load(), Found::Backup(_)));
        assert!(saves.folder.join(UNREADABLE).exists());

        let _ = fs::remove_dir_all(&saves.folder);
    }
}
