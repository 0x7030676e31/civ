//! Ground colours. Terrain blends continuously between them, so unlike sprites it is not tied to the palette.

use crate::{
    colour::{Rgb, hex},
    season::Season,
};

/// The colour of each kind of ground in one season.
#[derive(Debug, Clone, Copy)]
pub struct GroundColours {
    pub tundra: Rgb,
    pub snow: Rgb,
    pub taiga: Rgb,
    pub steppe: Rgb,
    pub grassland: Rgb,
    pub forest: Rgb,
    pub swamp: Rgb,
    pub desert: Rgb,
    pub savanna: Rgb,
    pub jungle: Rgb,
    pub hills: Rgb,
    pub volcanic: Rgb,
    pub beach: Rgb,
    pub bank: Rgb,
    pub meadow: Rgb,
}

/// The others are told by what differs from summer.
const SUMMER: GroundColours = GroundColours {
    tundra: hex(0xaeb596),
    snow: hex(0xeef2f1),
    taiga: hex(0x628660),
    steppe: hex(0xc1bd72),
    grassland: hex(0x93bd5c),
    forest: hex(0x6b9a4c),
    swamp: hex(0x6c8558),
    desert: hex(0xe8cb8b),
    savanna: hex(0xcdb662),
    jungle: hex(0x518f4d),
    hills: hex(0x8caa60),
    volcanic: hex(0x5e4a52),
    beach: hex(0xead6a4),
    bank: hex(0xbfa874),
    meadow: hex(0xa9cb66),
};

/// Fresh greens.
const SPRING: GroundColours = GroundColours {
    grassland: hex(0x8ec766),
    forest: hex(0x639f55),
    hills: hex(0x86b368),
    meadow: hex(0xaed878),
    ..SUMMER
};

/// Turned leaves and straw.
const AUTUMN: GroundColours = GroundColours {
    tundra: hex(0xb5a784),
    taiga: hex(0x78815a),
    steppe: hex(0xc9a866),
    grassland: hex(0xbcab58),
    forest: hex(0xa08a49),
    swamp: hex(0x857a50),
    hills: hex(0xab9a58),
    meadow: hex(0xcfb65e),
    ..SUMMER
};

/// Under frost.
const WINTER: GroundColours = GroundColours {
    tundra: hex(0xdfe5e4),
    taiga: hex(0xc3d1cd),
    steppe: hex(0xd8d6c4),
    grassland: hex(0xdde6df),
    forest: hex(0xc6d3c8),
    swamp: hex(0xa6b0a2),
    hills: hex(0xd5ded9),
    bank: hex(0xb9b3a6),
    meadow: hex(0xeef2ee),
    ..SUMMER
};

/// The ground of a season.
pub const fn ground(season: Season) -> &'static GroundColours {
    match season {
        Season::Spring => &SPRING,
        Season::Summer => &SUMMER,
        Season::Autumn => &AUTUMN,
        Season::Winter => &WINTER,
    }
}

/// Water by depth, its foam and its ice.
pub mod water {
    use crate::colour::{Rgb, hex};

    pub const SHALLOW: Rgb = hex(0x74c2bd);
    pub const MIDDLE: Rgb = hex(0x4696ae);
    pub const DEEP: Rgb = hex(0x2c5780);
    pub const ABYSS: Rgb = hex(0x26466d);
    pub const FOAM: Rgb = hex(0xd3f0e6);
    pub const ICE: Rgb = hex(0xbcdbe8);
    pub const ICE_SHADE: Rgb = hex(0xa3c8dc);
    pub const FROST: Rgb = hex(0xe8f6f8);
}

/// Bare rock from shadow to snow cap.
pub mod rock {
    use crate::colour::{Rgb, hex};

    pub const SHADOW: Rgb = hex(0x534a66);
    pub const MID: Rgb = hex(0x837682);
    pub const LIGHT: Rgb = hex(0xb4a299);
    pub const HIGHLIGHT: Rgb = hex(0xd6c4ab);
    pub const SNOW_SHADOW: Rgb = hex(0xb4c3da);
    pub const SNOW: Rgb = hex(0xf8f6f0);
}
