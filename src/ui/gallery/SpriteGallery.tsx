import { useMemo, useState } from "react";
import { BIOME_IDS, BIOMES } from "../../content/biomes";
import { PALETTE, PALETTE_GROUPS } from "../../content/palette";
import { BUILDING_SPRITES, PROP_SPRITES } from "../../content/sprites/buildings";
import { ANIMAL_SPRITES } from "../../content/sprites/creatures";
import { ICON_SPRITES } from "../../content/sprites/icons";
import { ROLES } from "../../render/art/citizens";
import { paintPlant, type PlantKind } from "../../render/art/vegetation";
import { SpriteCanvas } from "../SpriteCanvas";
import { CSS_NAMES } from "../theme";
import { playSfx } from "../audioBridge";
import { useSettings } from "../settingsStore";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const PLANTS: [PlantKind, string][] = [
    ["oak", "Oak"],
    ["pine", "Pine"],
    ["jungle", "Jungle tree"],
    ["palm", "Palm"],
    ["cactus", "Cactus"],
    ["bush", "Bush"],
    ["rock", "Rocks"],
    ["reeds", "Reeds"],
    ["flowers", "Flowers"],
    ["tuft", "Grass"],
];

const CITIZEN_ANIMATIONS = [
    { id: "walk-down", label: "Walk toward" },
    { id: "walk-side", label: "Walk sideways" },
    { id: "walk-up", label: "Walk away" },
    { id: "idle-down", label: "Idle" },
    { id: "work", label: "Work" },
];

function Buildings() {
    return (
        <section>
            <h2 className="section">Buildings and props</h2>
            <p className="dim">
                Composed from shapes with a small pixel painter: shingled roofs, stonework, lit windows, with
                animated smoke, fire and sails.
            </p>
            <div className="cards">
                {[...BUILDING_SPRITES, ...PROP_SPRITES].map((building) => (
                    <div className="panel card" key={building.id}>
                        <div className="stage">
                            <SpriteCanvas id={building.id} scale={3} fit={170} />
                        </div>
                        <span className="name">{building.name}</span>
                        <span className="tag">Era {ROMAN[building.era ?? 1]}</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function Citizens() {
    const [animation, setAnimation] = useState("walk-side");

    return (
        <section>
            <h2 className="section">Citizens</h2>
            <div className="row">
                {CITIZEN_ANIMATIONS.map((option) => (
                    <button
                        key={option.id}
                        className={`btn sm ${animation === option.id ? "active" : "ghost"}`}
                        onClick={() => {
                            setAnimation(option.id);
                            playSfx("ui-click");
                        }}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            <div className="panel row meadow">
                {Object.keys(ROLES).map((role) => (
                    <div key={role} className="specimen">
                        <SpriteCanvas
                            id="citizen"
                            variant={role}
                            animation={animation}
                            scale={4}
                            fps={animation.startsWith("idle") ? 3 : 8}
                        />
                        <span className="num">{role}</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function Wildlife() {
    const flyers = ["bird", "butterfly", "fish"];

    return (
        <section>
            <h2 className="section">Wildlife</h2>
            <p className="dim">Each animal has a walking cycle (left) and a grazing or idle cycle (right).</p>
            <div className="cards wide">
                {ANIMAL_SPRITES.map((animal) => (
                    <div className="panel card meadow" key={animal.id}>
                        <div className="row stage">
                            <SpriteCanvas id={animal.id} animation="walk" scale={3} />
                            {!flyers.includes(animal.id) && (
                                <SpriteCanvas id={animal.id} animation="idle" scale={3} fps={4} />
                            )}
                        </div>
                        <span className="name">{animal.name}</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function Nature() {
    const season = useSettings((state) => (state.season === "auto" ? "summer" : state.season));
    const [page, setPage] = useState(0);

    const rows = useMemo(
        () =>
            PLANTS.map(([kind, label]) => ({
                label,
                plants: [0, 1, 2, 3].map((offset) => paintPlant(kind, page * 4 + offset, season)),
            })),
        [season, page],
    );

    return (
        <section>
            <div className="row spread">
                <h2 className="section">Nature</h2>
                <button
                    className="btn"
                    onClick={() => {
                        setPage((current) => (current + 1) % 3);
                        playSfx("ui-click");
                    }}
                >
                    More variants
                </button>
            </div>
            <p className="dim">
                Generated plants, shown in the {season} palette (season selector, top right).
            </p>
            <div className="cards wide">
                {rows.map((row) => (
                    <div className="panel card meadow" key={row.label}>
                        <div className="row stage">
                            {row.plants.map((plant, index) => (
                                <SpriteCanvas
                                    key={index}
                                    grids={[plant.grid]}
                                    remap={plant.remap}
                                    scale={2}
                                />
                            ))}
                        </div>
                        <span className="name">{row.label}</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function Reference() {
    return (
        <>
            <section className="grid-2">
                <div>
                    <h3>HUD icons</h3>
                    <div className="panel row">
                        {ICON_SPRITES.map((icon) => (
                            <div key={icon.id} className="specimen">
                                <SpriteCanvas id={icon.id} scale={4} />
                                <span className="num dim">{icon.name}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <h3>Biomes in the generator</h3>
                    <div className="panel biome-list">
                        {BIOME_IDS.map((id) => {
                            const biome = BIOMES[id];
                            const details = [
                                `Good: ${biome.pros.join(", ")}`,
                                `Bad: ${biome.cons.join(", ")}`,
                                `Resources: ${biome.resources.join(", ")}`,
                            ];

                            return (
                                <div key={id} className="row" title={details.join("\n")}>
                                    <i style={{ background: biome.mapColor }} />
                                    <span>{biome.name}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            <section>
                <h2 className="section">Sprite palette</h2>
                <div className="panel stack">
                    {PALETTE_GROUPS.map((group) => (
                        <div key={group.name} className="row">
                            <span className="dim palette-label">{group.name}</span>
                            {group.keys.map((key) => (
                                <div className="swatch" key={key} title={`--${CSS_NAMES[key]}`}>
                                    <i style={{ background: PALETTE[key] }} />
                                    <span className="num">{PALETTE[key]}</span>
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            </section>
        </>
    );
}

export function SpriteGallery() {
    return (
        <div className="gallery-page">
            <Buildings />
            <Citizens />
            <Wildlife />
            <Nature />
            <Reference />
        </div>
    );
}
