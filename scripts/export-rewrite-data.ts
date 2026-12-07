/**
 * Writes the facts the rewrite is built from into docs/rewrite/data, straight from the running code, so
 * that nothing in them is copied by hand:
 *   rules.json       every exported rule table and tuning number
 *   structures.json  what each placeable thing is to the rules (footprint, door, placement)
 *   constants.md     numbers kept inside modules, as written there
 *   fixtures.json    reference values for porting random numbers, noise and world generation
 *   state-xref.md    which module writes and reads each piece of game state
 *   chunks/          ground made by the TypeScript, to compare the port's against pixel by pixel
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

import { DAY_SECONDS } from "../src/atmosphere/sky";
import * as chaosBalance from "../src/balance/chaos";
import * as combat from "../src/balance/combat";
import * as districts from "../src/balance/districts";
import * as expedition from "../src/balance/expedition";
import * as finaleBalance from "../src/balance/finale";
import * as hardship from "../src/balance/hardship";
import * as levels from "../src/balance/levels";
import * as scoring from "../src/balance/score";
import * as skirmish from "../src/balance/skirmish";
import * as village from "../src/balance/village";
import { BANDS } from "../src/chaos/bands";
import { ACTIONS } from "../src/chaos/chaos";
import { CLIMES, DEEDS, TRIALS } from "../src/chaos/finale";
import { OUTBREAKS, SKILL } from "../src/chaos/outbreaks";
import { createRng, hash3, hashSeed } from "../src/core/rng";
import * as calendar from "../src/game/calendar";
import * as chronicle from "../src/game/chronicle";
import * as crops from "../src/game/crops";
import * as eras from "../src/game/eras";
import * as flux from "../src/game/flux";
import * as greatBeasts from "../src/game/greatBeasts";
import * as jobs from "../src/game/jobs";
import * as research from "../src/game/research";
import * as resources from "../src/game/resources";
import * as score from "../src/game/score";
import * as storage from "../src/game/storage";
import { SPRITE_DEFS } from "../src/render/sprites";
import { SALVAGE, SITES } from "../src/settlement/sites";
import { SPECIES } from "../src/settlement/wildlife";
import { createNoise2D, fbm, ridged } from "../src/world/noise";
import { findSite, siteClearing } from "../src/settlement/village";
import { CHUNK_PX, generateChunk } from "../src/world/chunk";
import { WorldGen } from "../src/world/worldgen";
import { encodePng } from "./png";

const root = join(import.meta.dir, "..");
const out = join(root, "docs", "rewrite", "data");

mkdirSync(out, { recursive: true });

const json = (name: string, value: unknown) =>
    writeFileSync(join(out, name), `${JSON.stringify(value, null, 4)}\n`);

// ───────────── rule tables ─────────────

json("rules.json", {
    daySeconds: DAY_SECONDS,
    balance: {
        chaos: chaosBalance,
        combat,
        districts,
        expedition,
        finale: finaleBalance,
        hardship,
        levels,
        score: scoring,
        skirmish,
        village,
    },
    calendar,
    resources,
    storage,
    eras,
    research,
    crops,
    jobs,
    flux,
    chronicle: { LANDS: chronicle.LANDS, BOONS: chronicle.BOONS, PERKS: chronicle.PERKS },
    chaos: { BANDS, ACTIONS, OUTBREAKS, SKILL },
    finale: { CLIMES, TRIALS, DEEDS, ENDINGS: score.ENDINGS },
    wildlife: SPECIES,
    greatBeasts,
    sites: { SITES, SALVAGE },
});

json(
    "structures.json",
    SPRITE_DEFS.filter((def) => def.footprint).map(
        ({ id, name, kind, era, footprint, sideFootprint, placement, open, door }) => ({
            id,
            name,
            kind,
            era,
            footprint,
            sideFootprint,
            placement,
            open,
            door,
        }),
    ),
);

// ───────────── numbers kept inside modules ─────────────

function sources(folder: string): string[] {
    return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory()
            ? sources(join(folder, entry.name))
            : entry.name.endsWith(".ts")
              ? [join(root, folder, entry.name)]
              : [],
    );
}

const constants: string[] = [
    "# Numbers kept inside modules",
    "",
    "Module-level constants of the rules and the world generator that are not in `rules.json`, copied from",
    "the source by `scripts/export-rewrite-data.ts`. Numbers written inline in a function body are not here:",
    "the specification names those.",
    "",
];

for (const folder of ["src/atmosphere", "src/chaos", "src/settlement", "src/world", "src/core"]) {
    for (const file of sources(folder).sort()) {
        const tree = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
        const found = tree.statements.filter(
            (statement) =>
                ts.isVariableStatement(statement) &&
                statement.declarationList.declarations.some((declaration) =>
                    /^[A-Z][A-Z0-9_]+$/.test(declaration.name.getText()),
                ),
        );

        if (!found.length || /showcase|postcard/.test(file)) {
            continue;
        }

        constants.push(`## ${relative(root, file)}`, "", "```ts");
        constants.push(...found.map((statement) => statement.getText()));
        constants.push("```", "");
    }
}

writeFileSync(join(out, "constants.md"), constants.join("\n"));

// ───────────── porting fixtures ─────────────

const SEEDS = ["civ", "27g0x", "stuck"];
const POINTS = Array.from({ length: 80 }, (_, index) => [
    ((index * 97) % 801) - 400 + 0.5,
    ((index * 61) % 701) - 350 + 0.5,
]);

const noise = createNoise2D(12345);

json("fixtures.json", {
    note: "Floats must match to 1e-9. Integers and names must match exactly.",
    hashSeed: Object.fromEntries(["", "civ", "27g0x", "civ:every-building"].map((s) => [s, hashSeed(s)])),
    hash3: [
        [0, 0, 0],
        [1, 2, 3],
        [-40, 77, hashSeed("civ") ^ 101],
        [1000, -1000, hashSeed("27g0x") ^ 505],
        [123456, 654321, 2147483647],
    ].map(([a, b, c]) => ({ a, b, c, result: hash3(a!, b!, c!) })),
    sfc32: [0, 1, 12345, 4294967295].map((seed) => {
        const rng = createRng(seed);

        return { seed, first: Array.from({ length: 8 }, () => rng.next()) };
    }),
    noise: {
        seed: 12345,
        samples: POINTS.slice(0, 20).map(([x, y]) => ({
            x: x! / 17,
            y: y! / 17,
            simplex: noise(x! / 17, y! / 17),
            fbm4: fbm(noise, x! / 17, y! / 17, 4),
            ridged3: ridged(noise, x! / 17, y! / 17, 3),
        })),
    },
    worlds: SEEDS.map((seed) => {
        const gen = new WorldGen(seed);

        return {
            seed,
            points: POINTS.map(([x, y]) => {
                const fields = gen.fields(x!, y!);

                return { x, y, ...fields, biome: gen.classify(fields) };
            }),
        };
    }),
});

// ───────────── ground chunks ─────────────

mkdirSync(join(out, "chunks"), { recursive: true });

const gen = new WorldGen("civ");

/** The first chunk, ring by ring from the origin, whose spots satisfy a test. */
function find(wanted: (biomes: string[]) => boolean): [number, number] {
    for (let reach = 0; reach < 60; reach++) {
        for (let cy = -reach; cy <= reach; cy++) {
            for (let cx = -reach; cx <= reach; cx++) {
                const biomes = Array.from({ length: 64 }, (_, i) =>
                    gen.biomeAt(cx * 32 + (i % 8) * 4 + 2, cy * 32 + Math.floor(i / 8) * 4 + 2),
                );

                if (wanted(biomes)) {
                    return [cx, cy];
                }
            }
        }
    }

    throw new Error("no such chunk");
}

const share = (biomes: string[], names: string[]) =>
    biomes.filter((biome) => names.includes(biome)).length / biomes.length;
const camp = findSite(gen);
const CHUNKS = [
    {
        name: "mountains",
        season: "winter" as const,
        at: find((b) => share(b, ["mountain"]) > 0.3),
        clearings: [],
    },
    {
        name: "coast",
        season: "summer" as const,
        at: find((b) => share(b, ["shallows", "ocean", "lake"]) > 0.35 && share(b, ["forest"]) > 0.15),
        clearings: [],
    },
    {
        name: "camp",
        season: "autumn" as const,
        at: [Math.floor(camp.tx / 32), Math.floor(camp.ty / 32)] as [number, number],
        clearings: [siteClearing(camp)],
    },
];

json(
    "chunks/index.json",
    CHUNKS.map(({ name, season, at: [cx, cy], clearings }) => {
        const chunk = generateChunk(gen, cx, cy, season, clearings);
        const maps = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);

        for (let i = 0; i < CHUNK_PX * CHUNK_PX; i++) {
            maps.set([chunk.rift[i]!, chunk.lift[i]!, 0, 255], i * 4);
        }

        writeFileSync(join(out, "chunks", `${name}.png`), encodePng(chunk.rgba, CHUNK_PX, CHUNK_PX));
        writeFileSync(join(out, "chunks", `${name}-maps.png`), encodePng(maps, CHUNK_PX, CHUNK_PX));

        return {
            name,
            seed: "civ",
            cx,
            cy,
            season,
            clearings,
            plants: chunk.plants.map(({ kind, variant, x, y, lift }) => [kind, variant, x, y, lift]),
            glints: Array.from(chunk.glints),
        };
    }),
);

// ───────────── who touches what ─────────────

const OWNERS = new Set([
    "World",
    "Settlement",
    "Chaos",
    "Finale",
    "FinaleData",
    "Villager",
    "Wildlife",
    "Beasts",
    "Outbreaks",
    "Creature",
    "Building",
    "Fog",
    "HeatMap",
    "Errand",
]);
const MUTATORS = new Set(["set", "add", "delete", "clear", "push", "splice", "shift", "pop", "unshift"]);

const config = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile).config;
const parsed = ts.parseJsonConfigFileContent(config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const uses = new Map<string, { read: Set<string>; write: Set<string> }>();

/** Whether this mention changes the thing, directly or through one of its members. */
function writes(node: ts.Node): boolean {
    let at = node;

    while (
        (ts.isPropertyAccessExpression(at.parent) ||
            ts.isElementAccessExpression(at.parent) ||
            ts.isNonNullExpression(at.parent)) &&
        at.parent.expression === at
    ) {
        if (
            ts.isPropertyAccessExpression(at.parent) &&
            MUTATORS.has(at.parent.name.text) &&
            ts.isCallExpression(at.parent.parent)
        ) {
            return true;
        }

        at = at.parent;
    }

    const { parent } = at;

    if (ts.isBinaryExpression(parent) && parent.left === at) {
        const { kind } = parent.operatorToken;

        return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
    }

    return (
        (ts.isPostfixUnaryExpression(parent) || ts.isPrefixUnaryExpression(parent)) &&
        (parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken)
    );
}

function visit(node: ts.Node, module: string) {
    if (ts.isPropertyAccessExpression(node)) {
        const declaration = checker.getSymbolAtLocation(node.name)?.declarations?.[0];

        if (
            declaration &&
            (ts.isPropertyDeclaration(declaration) ||
                ts.isPropertySignature(declaration) ||
                ts.isParameter(declaration))
        ) {
            const holder = ts.isParameter(declaration) ? declaration.parent.parent : declaration.parent;
            const owner = (holder as { name?: ts.Identifier }).name?.text;

            if (owner && OWNERS.has(owner)) {
                const key = `${owner}.${node.name.text}`;
                const entry = uses.get(key) ?? { read: new Set<string>(), write: new Set<string>() };

                entry[writes(node) ? "write" : "read"].add(module);
                uses.set(key, entry);
            }
        }
    }

    ts.forEachChild(node, (child) => visit(child, module));
}

for (const file of program.getSourceFiles()) {
    const path = relative(root, file.fileName);

    if (path.startsWith("src/")) {
        visit(file, path.replace(/^src\//, "").replace(/\.tsx?$/, ""));
    }
}

const SIMULATION = /^(settlement|chaos|game)\//;
const rows = [...uses]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { read, write }]) => {
        const only = [...read].filter((module) => !write.has(module));
        const rules = only.filter((module) => SIMULATION.test(module)).sort();
        const views = only.length - rules.length;

        return `| \`${key}\` | ${[...write].sort().join(", ") || "-"} | ${rules.join(", ") || "-"} | ${views || ""} |`;
    });

writeFileSync(
    join(out, "state-xref.md"),
    [
        "# Who touches what",
        "",
        "Generated from the TypeScript type checker. A **write** is an assignment, `++`, or a call such as",
        "`push` or `set` on the field or something inside it. A change made by calling a method on the owner",
        "(for example `villager.assign()`) shows under the owner's own module, not the caller's. The last",
        "column counts renderer and interface modules that read it.",
        "",
        "| State | Written by | Also read by (rules) | Views |",
        "|---|---|---|---|",
        ...rows,
        "",
    ].join("\n"),
);

console.log(`wrote ${out}: ${rows.length} pieces of state, ${SPRITE_DEFS.length} sprites seen`);
