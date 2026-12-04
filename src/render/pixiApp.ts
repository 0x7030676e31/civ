import { Application } from "pixi.js";

let application: Promise<Application> | null = null;

/**
 * One WebGL context for the life of the page. Browsers limit how many can exist,
 * so views borrow this one rather than creating their own.
 */
export function pixiApp(): Promise<Application> {
    application ??= (async () => {
        const app = new Application();

        await app.init({
            preference: "webgl",
            antialias: false,
            autoStart: false,
            backgroundColor: 0x2e1f2e,
            roundPixels: true,
            resolution: 1,
        });
        app.canvas.classList.add("world-canvas");

        return app;
    })();

    return application;
}
