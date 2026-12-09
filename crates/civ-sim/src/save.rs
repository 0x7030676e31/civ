//! A run as text, and back. Everything the rules remember is written; only what can be worked out again from
//! the seed is left out. Where the text goes is the program's business.

use civ_world::generator::WorldGen;
use serde::{Deserialize, Serialize};

use crate::{Sim, founding::site_clearing, terrain::Terrain};

/// Raised when a save of the old shape could no longer be read.
const VERSION: u32 = 1;

#[derive(Serialize)]
struct Saving<'a> {
    version: u32,
    state: &'a Sim,
}

#[derive(Deserialize)]
struct Version {
    version: u32,
}

#[derive(Deserialize)]
struct Loading {
    state: Sim,
}

/// Why a save cannot be read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LoadError {
    /// Made by a different version of the game.
    OtherVersion,
    Damaged,
}

/// A stand in until the seed of a save is known.
pub(crate) fn unmade() -> Terrain {
    Terrain::new(WorldGen::new(""))
}

impl Sim {
    pub fn save(&self) -> String {
        serde_json::to_string(&Saving {
            version: VERSION,
            state: self,
        })
        .expect("the state holds nothing that cannot be written")
    }

    pub fn load(text: &str) -> Result<Self, LoadError> {
        let Version { version } = serde_json::from_str(text).map_err(|_| LoadError::Damaged)?;

        if version != VERSION {
            return Err(LoadError::OtherVersion);
        }

        let Loading { mut state } = serde_json::from_str(text).map_err(|_| LoadError::Damaged)?;

        state.terrain = Terrain::new(WorldGen::new(&state.seed));
        state.terrain.clear(site_clearing(state.site));

        // A save from before there was chaos starts where its village stands.
        if state.chaos == crate::chaos::Chaos::default() {
            state.settle_chaos();
        } else {
            state.warm_districts();
        }

        // The places are cleared about again, and found for saves from before there was cloud.
        state.settle_frontier();

        if state.sea.life.is_empty() || state.sea_stranded() {
            state.sea.life.clear();
            state.settle_sea();
        }

        // Nor were there animals once.
        if state.wild.animals.is_empty() {
            state.settle_animals();
        }

        Ok(state)
    }
}
