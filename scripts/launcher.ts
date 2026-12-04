/**
 * Entry point of the offline release. It serves the game, which is embedded in the
 * executable, on this computer only and opens it in the default browser.
 */

/** The port stays fixed where possible, so that browser saves survive new releases. */
const PREFERRED_PORT = 4104;
const PORT_ATTEMPTS = 10;

const CONTENT_TYPES: Record<string, string> = {
    html: "text/html; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    png: "image/png",
    wav: "audio/wav",
    woff: "font/woff",
    woff2: "font/woff2",
};

function startServer(files: Map<string, Uint8Array<ArrayBuffer>>) {
    const respond = (request: Request) => {
        const { pathname } = new URL(request.url);
        const path = pathname === "/" ? "/index.html" : pathname;
        const body = files.get(path);

        if (!body) {
            return new Response("Not found", { status: 404 });
        }

        const extension = path.slice(path.lastIndexOf(".") + 1);

        return new Response(body, {
            headers: { "Content-Type": CONTENT_TYPES[extension] ?? "application/octet-stream" },
        });
    };

    for (let attempt = 0; attempt < PORT_ATTEMPTS; attempt++) {
        try {
            return Bun.serve({ hostname: "127.0.0.1", port: PREFERRED_PORT + attempt, fetch: respond });
        } catch {
            // The port is taken, so try the next one.
        }
    }

    // Port 0 lets the system choose any free port.
    return Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: respond });
}

function openBrowser(url: string) {
    const commands: Partial<Record<NodeJS.Platform, string[]>> = {
        win32: ["cmd", "/c", "start", "", url],
        darwin: ["open", url],
    };
    const command = commands[process.platform] ?? ["xdg-open", url];

    try {
        Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
    } catch {
        console.log("Could not open a browser automatically. Open the address above yourself.");
    }
}

/** `encodedFiles` maps URL paths to base64 file contents. */
export function launch(version: string, encodedFiles: Record<string, string>) {
    const files = new Map(
        Object.entries(encodedFiles).map(([path, data]) => [
            path,
            new Uint8Array(Buffer.from(data, "base64")),
        ]),
    );
    const server = startServer(files);
    const url = `http://127.0.0.1:${server.port}/`;

    console.log(`CiV: Chaos is Vital ${version}`);
    console.log(`Running at ${url}`);
    console.log("Keep this window open while playing. Close it, or press Ctrl+C, to quit.");

    if (!process.argv.includes("--no-open")) {
        openBrowser(url);
    }
}
