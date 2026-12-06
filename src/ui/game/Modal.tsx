import { useEffect, type ReactNode } from "react";
import { gameStore } from "./gameStore";

/** A dimmed screen with something in the middle, that goes away when the outside or Escape is pressed. */
export function Scrim({ onClose, children }: { onClose: () => void; children: ReactNode }) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
            {children}
        </div>
    );
}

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
        <Scrim onClose={close}>
            <div className={`panel modal scrolls ${className ?? ""}`}>
                <div className="row spread">
                    <h2 className="title">{title}</h2>
                    <button className="btn sm ghost" onClick={close}>
                        Close (Esc)
                    </button>
                </div>
                {children}
            </div>
        </Scrim>
    );
}
