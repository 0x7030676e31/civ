import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";

interface Shown {
    owner: string;
    content: ReactNode;
    anchor: DOMRect;
}

const store = createStore<{ shown: Shown | null }>(() => ({ shown: null }));

const GAP = 10;

/** Wraps something so that resting the pointer on it explains it. */
export function Tip({
    content,
    children,
    block,
}: {
    content: ReactNode;
    children: ReactNode;
    block?: boolean;
}) {
    const owner = useId();
    const anchor = useRef<HTMLSpanElement>(null);
    const [hovered, setHovered] = useState(false);

    // The explanation is kept up to date while it shows: figures change under the pointer.
    useEffect(() => {
        if (hovered) {
            store.setState({ shown: { owner, content, anchor: anchor.current!.getBoundingClientRect() } });
        }
    }, [hovered, content, owner]);

    useEffect(
        () => () => {
            if (store.getState().shown?.owner === owner) {
                store.setState({ shown: null });
            }
        },
        [owner],
    );

    return (
        <span
            ref={anchor}
            className={block ? "tip block" : "tip"}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => {
                setHovered(false);
                store.setState({ shown: null });
            }}
        >
            {children}
        </span>
    );
}

/** The one floating box that every tooltip is shown in. */
export function TooltipLayer() {
    const shown = useStore(store, (state) => state.shown);
    const box = useRef<HTMLDivElement>(null);

    // Placed below its anchor where there is room, otherwise above, and never off the screen.
    useLayoutEffect(() => {
        const element = box.current;

        if (!element || !shown) {
            return;
        }

        const { anchor } = shown;
        const { offsetWidth: width, offsetHeight: height } = element;
        const left = Math.max(
            8,
            Math.min(window.innerWidth - width - 8, anchor.left + anchor.width / 2 - width / 2),
        );
        const below = anchor.bottom + GAP;
        const top = below + height < window.innerHeight - 8 ? below : anchor.top - height - GAP;

        element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    }, [shown]);

    return shown ? (
        <div ref={box} className="panel tooltip" role="tooltip">
            {shown.content}
        </div>
    ) : null;
}

export function TipText({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <>
            <b>{title}</b>
            {children}
        </>
    );
}
