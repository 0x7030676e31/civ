import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { playSfx } from "../audioBridge";
import { useSettings } from "../settingsStore";

/*
 * The game's own list and tick box, in place of the browser's.
 */

export interface DropdownOption<T extends string> {
    value: T;
    label: string;
    disabled?: boolean;
}

/** The tallest an unfolded list may be, before it scrolls. */
const LIST_HEIGHT = 220;
const ITEM_HEIGHT = 32;

interface Place {
    left: number;
    width: number;
    top?: number;
    bottom?: number;
}

/**
 * A value that, clicked, unfolds the choices. The list floats over the page, so that
 * nothing beneath it moves, and opens upwards where there is no room below.
 */
export function Dropdown<T extends string>(props: {
    label: string;
    value: T;
    options: DropdownOption<T>[];
    onChange: (value: T) => void;
}) {
    const [place, setPlace] = useState<Place | null>(null);
    const face = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const scale = useSettings((state) => state.uiScale);
    const chosen = props.options.find((option) => option.value === props.value);
    const open = place !== null;

    useEffect(() => {
        if (!open) {
            return;
        }

        const close = () => setPlace(null);

        const outside = (event: Event) => {
            const target = event.target as Node;

            if (!list.current?.contains(target) && !face.current?.contains(target)) {
                close();
            }
        };

        // Escape folds the list away without also closing whatever holds it.
        const escape = (event: KeyboardEvent) => {
            if (event.code === "Escape") {
                event.stopPropagation();
                close();
            }
        };

        window.addEventListener("pointerdown", outside, true);
        // A list left floating while the page scrolls under it would point at nothing.
        window.addEventListener("wheel", outside, true);
        window.addEventListener("resize", close);
        window.addEventListener("keydown", escape, true);

        return () => {
            window.removeEventListener("pointerdown", outside, true);
            window.removeEventListener("wheel", outside, true);
            window.removeEventListener("resize", close);
            window.removeEventListener("keydown", escape, true);
        };
    }, [open]);

    const unfold = () => {
        const at = face.current!.getBoundingClientRect();
        const height = Math.min(LIST_HEIGHT, props.options.length * ITEM_HEIGHT + 8) * scale;
        const below = window.innerHeight - at.bottom > height + 8;

        setPlace({
            left: at.left,
            width: at.width,
            ...(below ? { top: at.bottom + 4 } : { bottom: window.innerHeight - at.top + 4 }),
        });
    };

    return (
        <div className={`dropdown ${open ? "open" : ""}`}>
            <button
                ref={face}
                type="button"
                className="dropdown-face"
                aria-label={props.label}
                aria-expanded={open}
                onClick={() => {
                    if (open) {
                        setPlace(null);
                    } else {
                        unfold();
                    }

                    playSfx("ui-click");
                }}
            >
                <span>{chosen?.label ?? props.value}</span>
                <span className={`chevron ${open ? "up" : "down"}`} />
            </button>
            {place
                ? createPortal(
                      <div
                          ref={list}
                          className="dropdown-list scrolls"
                          style={{ ...place, maxHeight: LIST_HEIGHT * scale, fontSize: 15 * scale }}
                      >
                          {props.options.map((option) => (
                              <button
                                  type="button"
                                  key={option.value}
                                  className={`dropdown-item ${option.value === props.value ? "chosen" : ""}`}
                                  disabled={option.disabled}
                                  onClick={() => {
                                      props.onChange(option.value);
                                      setPlace(null);
                                      playSfx("ui-click");
                                  }}
                              >
                                  {option.label}
                              </button>
                          ))}
                      </div>,
                      document.body,
                  )
                : null}
        </div>
    );
}

/** A switch that slides between off and on. */
export function Switch(props: { label: string; value: boolean; onChange: (value: boolean) => void }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={props.value}
            className="switch-row"
            onClick={() => {
                props.onChange(!props.value);
                playSfx("ui-click");
            }}
        >
            <span>{props.label}</span>
            <span className={`switch ${props.value ? "on" : ""}`}>
                <i />
            </span>
        </button>
    );
}

export const plainOptions = <T extends string>(values: T[]): DropdownOption<T>[] =>
    values.map((value) => ({
        value,
        label: value.charAt(0).toUpperCase() + value.slice(1).replace("-", " "),
    }));
