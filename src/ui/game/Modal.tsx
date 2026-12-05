import type { ReactNode } from "react";
import { gameStore } from "./gameStore";

/** A box in the middle of the screen. Time stands still while it is open. */
export function Modal({
    title,
    className,
    children,
}: {
    title: string;
    className?: string;
    children: ReactNode;
}) {
    const close = () => gameStore.getState().set({ panel: null });

    return (
        <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && close()}>
            <div className={`panel modal scrolls ${className ?? ""}`}>
                <div className="row spread">
                    <h2 className="title">{title}</h2>
                    <button className="btn sm ghost" onClick={close}>
                        Close (Esc)
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
