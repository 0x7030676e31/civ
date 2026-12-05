import { useEffect, useRef, useState } from "react";
import type { Showcase } from "../../settlement/showcase";
import { playSfx } from "../lab/audioBridge";
import { labStore, useLab } from "../lab/labStore";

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

    useEffect(() => {
        let frame = 0;

        const follow = () => {
            frame = requestAnimationFrame(follow);

            const node = layer.current!;

            showcase.labels.forEach((label, index) => {
                const child = node.children[index] as HTMLElement;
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
    }, [showcase, project]);

    return (
        <div ref={layer} className="exhibit-labels">
            {showcase.labels.map((label, index) => (
                <span key={index} className={label.heading ? "exhibit-label heading" : "exhibit-label"}>
                    {label.text}
                </span>
            ))}
        </div>
    );
}

/** Takes the place of the day panel in the gallery: its sections, the light and the way back. */
export function ShowcasePanel({ showcase, onGo, onLeave }: Omit<Props, "project">) {
    const time = useLab((state) => state.time);
    const [current, setCurrent] = useState(showcase.sections[0]!.id);

    // The gallery is looked at by daylight, and the choice made before it is given back after.
    useEffect(() => {
        const before = labStore.getState().time;

        labStore.getState().set({ time: "noon" });

        return () => labStore.getState().set({ time: before });
    }, []);

    return (
        <div className="panel showcase">
            <b>Every building</b>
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
                            labStore.getState().set({ time: choice });
                            playSfx("ui-click");
                        }}
                    >
                        {choice === "noon" ? "Day" : "Night"}
                    </button>
                ))}
            </div>
            <button className="btn" onClick={onLeave}>
                Back to my settlement
            </button>
        </div>
    );
}
