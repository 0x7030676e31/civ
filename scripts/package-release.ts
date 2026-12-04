/**
 * Packs the built game into self-contained executables that run without a network
 * or any installed tooling (only a web browser).
 *
 * Usage: bun run build && bun run package [platform...]
 * Platforms: linux, windows, macos-arm64, macos-x64 (default: all)
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { $ } from "bun";
import { version } from "../package.json";

interface Platform {
    target: string;
    executable: string;
    archive: "tar.gz" | "zip";
    instructions: string[];
}

// The "baseline" targets also run on older processors without AVX2.
const PLATFORMS: Record<string, Platform> = {
    linux: {
        target: "bun-linux-x64-baseline",
        executable: "civ",
        archive: "tar.gz",
        instructions: ["Extract the archive, then run ./civ in a terminal."],
    },
    windows: {
        target: "bun-windows-x64-baseline",
        executable: "civ.exe",
        archive: "zip",
        instructions: [
            "Extract the zip, then double-click civ.exe.",
            'If SmartScreen warns you, choose "More info" and then "Run anyway".',
        ],
    },
    "macos-arm64": {
        target: "bun-darwin-arm64",
        executable: "civ",
        archive: "tar.gz",
        instructions: [
            "Extract the archive, then run ./civ in Terminal.",
            "If macOS blocks it, first run: xattr -d com.apple.quarantine civ",
        ],
    },
    "macos-x64": {
        target: "bun-darwin-x64",
        executable: "civ",
        archive: "tar.gz",
        instructions: [
            "Extract the archive, then run ./civ in Terminal.",
            "If macOS blocks it, first run: xattr -d com.apple.quarantine civ",
        ],
    },
};

const root = join(import.meta.dir, "..");
const distDir = join(root, "dist");
const workDir = join(root, ".release");
const outputDir = join(root, "release");

/** Writes an entry file that carries every built file inside it. */
function writeEntry(): string {
    const files: Record<string, string> = {};

    for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
        if (entry.isFile()) {
            const path = join(entry.parentPath, entry.name);

            files[`/${relative(distDir, path).replaceAll("\\", "/")}`] =
                readFileSync(path).toString("base64");
        }
    }

    if (!files["/index.html"]) {
        throw new Error("dist/index.html is missing. Run `bun run build` first.");
    }

    const entryPath = join(workDir, "entry.ts");

    writeFileSync(
        entryPath,
        [
            'import { launch } from "../scripts/launcher";',
            `launch(${JSON.stringify(`v${version}`)}, ${JSON.stringify(files)});`,
        ].join("\n"),
    );

    return entryPath;
}

async function packagePlatform(name: string, entryPath: string) {
    const platform = PLATFORMS[name];

    if (!platform) {
        throw new Error(`Unknown platform "${name}". Choose from: ${Object.keys(PLATFORMS).join(", ")}`);
    }

    const folder = `civ-v${version}-${name}`;
    const folderPath = join(workDir, folder);
    const archivePath = join(outputDir, `${folder}.${platform.archive}`);

    mkdirSync(folderPath, { recursive: true });
    await $`bun build --compile --minify --target=${platform.target} ${entryPath} --outfile ${join(folderPath, platform.executable)}`;

    writeFileSync(
        join(folderPath, "HOW-TO-RUN.txt"),
        [
            `CiV: Chaos is Vital v${version}`,
            "",
            ...platform.instructions,
            "",
            "The game opens in your web browser. No internet connection is needed.",
            "Your game is saved by that browser, so use the same one to carry on.",
            "",
        ].join("\n"),
    );

    if (platform.archive === "zip") {
        await $`zip -qr ${archivePath} ${folder}`.cwd(workDir);
    } else {
        await $`tar -czf ${archivePath} ${folder}`.cwd(workDir);
    }

    console.log(`packaged ${relative(root, archivePath)}`);
}

const requested = process.argv.slice(2);

for (const directory of [workDir, outputDir]) {
    rmSync(directory, { recursive: true, force: true });
    mkdirSync(directory, { recursive: true });
}

const entryPath = writeEntry();

for (const name of requested.length ? requested : Object.keys(PLATFORMS)) {
    await packagePlatform(name, entryPath);
}
