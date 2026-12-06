import { useEffect, useRef, useState } from "react";
import { isKnown } from "../../game/codex";
import type { Showcase } from "../../settlement/showcase";
import { playSfx } from "../audioBridge";
import { settingsStore, useSettings } from "../settingsStore";

interface Props {
    showcase: Showcase;
    /** Where a spot of the world lies in the view, in CSS pixels. */
    project: (x: number, y: number) => { x: number; y: number } | null;
    onGo: (x: number, y: number) => void;
    onLeave: () => void;
}

/** The names that stand under the exhibits. They are moved by hand every frame, without React. */
export function ShowcaseLabels({ showcase, project }: Pick<Props, "showcase" | "project">) {
    const layer = useRef<HTMLDivElement>(null);
    const covers = useRef<HTMLDivElement>(null);
    // What has not been found yet is blacked out, and named only by a question mark.
    const hidden = showcase.covers.filter((cover) => !isKnown(cover.key));

    useEffect(() => {
        let frame = 0;

        const follow = () => {
            frame = requestAnimationFrame(follow);

            const node = layer.current!;

            hidden.forEach((cover, index) => {
                const child = covers.current!.children[index] as HTMLElement;
                const from = project(cover.x, cover.y);
                const to = project(cover.x + cover.width, cover.y + cover.height);
                const seen = from && to && to.x > -50 && to.y > -50 && from.x < node.clientWidth + 50;

                child.style.display = seen ? "" : "none";

                if (seen) {
                    child.style.transform = `translate(${Math.round(from.x)}px, ${Math.round(from.y)}px)`;
                    child.style.width = `${Math.round(to.x - from.x)}px`;
                    child.style.height = `${Math.round(to.y - from.y)}px`;
                }
            });

            showcase.labels.forEach((label, index) => {
                // The first child is the wrapper of the covers.
                const child = node.children[index + 1] as HTMLElement;
                const at = project(label.x, label.y);
                const seen =
                    at &&
                    at.x > -200 &&
                    at.y > -40 &&
                    at.x < node.clientWidth + 200 &&
                    at.y < node.clientHeight;

                child.style.display = seen ? "" : "none";

                if (seen) {
                    child.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -50%)`;
                }
            });
        };

        follow();

        return () => cancelAnimationFrame(frame);
    }, [showcase, project, hidden]);

    return (
        <div ref={layer} className="exhibit-labels">
            <div ref={covers}>
                {hidden.map((_, index) => (
                    <div key={index} className="exhibit-cover">
                        <span>?</span>
                    </div>
                ))}
            </div>
            {showcase.labels.map((label, index) => (
                <span key={index} className={label.heading ? "exhibit-label heading" : "exhibit-label"}>
                    {label.key && !isKnown(label.key) ? "???" : label.text}
                </span>
            ))}
        </div>
    );
}

/** Takes the place of the day panel in the gallery: its sections, the light and the way back. */
export function ShowcasePanel({ showcase, onGo, onLeave }: Omit<Props, "project">) {
    const time = useSettings((state) => state.time);
    const [current, setCurrent] = useState(showcase.sections[0]!.id);

    // The gallery is looked at by daylight, and the choice made before it is given back after.
    useEffect(() => {
        const before = settingsStore.getState().time;

        settingsStore.getState().set({ time: "noon" });

        return () => settingsStore.getState().set({ time: before });
    }, []);

    return (
        <div className="panel showcase">
            <b>The Codex</b>
            <span className="dim">Nothing here is saved, and no time passes.</span>
            <div className="showcase-sections">
                {showcase.sections.map((section) => (
                    <button
                        key={section.id}
                        className={`btn sm ${current === section.id ? "primary" : ""}`}
                        onClick={() => {
                            setCurrent(section.id);
                            onGo(section.x, section.y);
                            playSfx("ui-click");
                        }}
                    >
                        {section.name}
                    </button>
                ))}
            </div>
            <div className="row">
                {(["noon", "night"] as const).map((choice) => (
                    <button
                        key={choice}
                        className={`btn sm ${time === choice ? "primary" : ""}`}
                        onClick={() => {
                            settingsStore.getState().set({ time: choice });
                            playSfx("ui-click");
                        }}
                    >
                        {choice === "noon" ? "Day" : "Night"}
                    </button>
                ))}
            </div>
            <button className="btn" onClick={onLeave}>
                Leave the Codex
            </button>
        </div>
    );
}
