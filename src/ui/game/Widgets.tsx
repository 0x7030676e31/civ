import { useState } from "react";
import { playSfx } from "../lab/audioBridge";

/*
 * The game's own list and tick box, in place of the browser's.
 */

export interface DropdownOption<T extends string> {
    value: T;
    label: string;
    disabled?: boolean;
}

/** A value that, clicked, unfolds the choices beneath it. */
export function Dropdown<T extends string>(props: {
    label: string;
    value: T;
    options: DropdownOption<T>[];
    onChange: (value: T) => void;
}) {
    const [open, setOpen] = useState(false);
    const chosen = props.options.find((option) => option.value === props.value);

    return (
        <div
            className={`dropdown ${open ? "open" : ""}`}
            // Leaving it, by pointer or keyboard, folds it away.
            onMouseLeave={() => setOpen(false)}
        >
            <button
                type="button"
                className="dropdown-face"
                aria-label={props.label}
                aria-expanded={open}
                onClick={() => {
                    setOpen(!open);
                    playSfx("ui-click");
                }}
            >
                <span>{chosen?.label ?? props.value}</span>
                <span className={`chevron ${open ? "up" : "down"}`} />
            </button>
            {open ? (
                <div className="dropdown-list scrolls">
                    {props.options.map((option) => (
                        <button
                            type="button"
                            key={option.value}
                            className={`dropdown-item ${option.value === props.value ? "chosen" : ""}`}
                            disabled={option.disabled}
                            onClick={() => {
                                props.onChange(option.value);
                                setOpen(false);
                                playSfx("ui-click");
                            }}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            ) : null}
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
