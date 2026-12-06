import { useState } from "react";
import type { FieldInfo, Good, StoreInfo } from "../../game/buildingInfo";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { costText } from "./BuildPanel";
import { Tip, TipText } from "./Tooltip";

const sound = (done: boolean) => playSfx(done ? "ui-click" : "ui-error");

function Locked({ why }: { why: string }) {
    return (
        <Tip content={<TipText title="Locked">{why}</TipText>}>
            <span className="slot-box shut">
                <SpriteCanvas id="icon-shut" scale={3} />
            </span>
        </Tip>
    );
}

/** The places in a storehouse. Clicking one opens the list of what could go in it. */
export function StoreSlots({ world, id, store }: { world: World; id: number; store: StoreInfo }) {
    const [open, setOpen] = useState<number | null>(null);

    return (
        <>
            <b>Places · {store.capacity} in each</b>
            <div className="slot-row">
                {store.slots.map((resource, index) => {
                    const good = store.goods.find((entry) => entry.id === resource);

                    return (
                        <button
                            key={index}
                            className={`slot-box ${open === index ? "open" : ""} ${good && good.amount > good.room ? "over" : ""}`}
                            aria-label={good ? good.name : "Empty place"}
                            onClick={() => {
                                setOpen(open === index ? null : index);
                                playSfx("ui-click");
                            }}
                        >
                            {resource ? <SpriteCanvas id={`good-${resource}`} scale={3} /> : null}
                            <span className="num">
                                {good ? `${Math.min(good.amount, good.room)}/${good.room}` : "empty"}
                            </span>
                        </button>
                    );
                })}
                {store.locked.map((why, index) => (
                    <Locked key={index} why={why} />
                ))}
            </div>

            {open === null ? null : (
                <div className="picker scrolls">
                    {store.goods.map((good) => (
                        <button
                            key={good.id}
                            className={`pick ${store.slots[open] === good.id ? "chosen" : ""}`}
                            onClick={() => {
                                sound(world.setSlot(id, open, good.id));
                                setOpen(null);
                            }}
                        >
                            <SpriteCanvas id={`good-${good.id}`} scale={2} />
                            <span>{good.name}</span>
                            <span className={`num ${good.amount > good.room ? "warn" : "dim"}`}>
                                {good.amount}/{good.room}
                            </span>
                        </button>
                    ))}
                    <button
                        className="pick"
                        onClick={() => {
                            sound(world.setSlot(id, open, null));
                            setOpen(null);
                        }}
                    >
                        <span />
                        <span>Leave empty</span>
                    </button>
                </div>
            )}

            {store.upgrade && !store.upgrading ? (
                <Tip
                    content={
                        <TipText title={store.upgrade.name}>
                            <span>
                                {store.upgrade.slots} places, {store.upgrade.capacity} in each
                            </span>
                            <span>Costs {costText(store.upgrade.cost)}</span>
                            {store.upgrade.block ? <span className="warn">{store.upgrade.block}</span> : null}
                        </TipText>
                    }
                >
                    <button
                        className="btn sm"
                        disabled={!!store.upgrade.block}
                        onClick={() => playSfx(world.upgrade(id) ? "place-building" : "ui-error")}
                    >
                        Enlarge · {costText(store.upgrade.cost)}
                    </button>
                </Tip>
            ) : null}
        </>
    );
}

/** A woodpile's one place. It holds nothing but wood, so there is nothing to choose. */
export function PileSlot({ pile }: { pile: { adds: number; wood: Good } }) {
    const { amount, room } = pile.wood;

    return (
        <>
            <b>Place · adds room for {pile.adds}</b>
            <div className="slot-row">
                <span className={`slot-box fixed ${amount > room ? "over" : ""}`}>
                    <SpriteCanvas id="good-wood" scale={3} />
                    <span className="num">
                        {Math.min(amount, room)}/{room}
                    </span>
                </span>
                <span className="slot-note">
                    <b>Wood only</b>
                    <span className="dim block">Counted with all the wood in store</span>
                </span>
            </div>
        </>
    );
}

/** What a field grows, and the crops known, heard of and unheard of. */
export function CropSlots({ world, id, field }: { world: World; id: number; field: FieldInfo }) {
    const [open, setOpen] = useState<"first" | "second" | null>(null);
    const chosen = field.crops.find((crop) => crop.id === field.chosen)!;
    const second = field.crops.find((crop) => crop.id === field.second);

    const toggle = (slot: "first" | "second") => {
        setOpen(open === slot ? null : slot);
        playSfx("ui-click");
    };

    const unheard = field.crops.filter((crop) => crop.knowledge === "hidden").length;

    return (
        <>
            <span>{field.state}</span>
            <b>Sown with</b>
            <div className="slot-row">
                <button
                    className={`slot-box ${open === "first" ? "open" : ""}`}
                    aria-label={chosen.name}
                    onClick={() => toggle("first")}
                >
                    <SpriteCanvas id={`good-${chosen.resource}`} scale={3} />
                    <span className="num">{Math.round(chosen.fit * 100)}%</span>
                </button>
                {field.shared ? (
                    <button
                        className={`slot-box ${open === "second" ? "open" : ""}`}
                        aria-label="Second crop"
                        onClick={() => toggle("second")}
                    >
                        {second ? <SpriteCanvas id={`good-${second.resource}`} scale={3} /> : null}
                        <span className="num">{second ? `${Math.round(second.fit * 100)}%` : "empty"}</span>
                    </button>
                ) : (
                    <Locked why="A second crop in the same field opens with crop rotation, researched" />
                )}
                <span className="slot-note">
                    <b>{second ? `${chosen.name} and ${second.name.toLowerCase()}` : chosen.name}</b>
                    <span className="dim block">Food {chosen.value.toFixed(2)} a unit</span>
                </span>
            </div>

            {open ? (
                <div className="picker scrolls crops">
                    {field.crops
                        .filter((crop) => crop.knowledge !== "hidden")
                        .map((crop) =>
                            crop.knowledge === "known" ? (
                                <Tip
                                    key={crop.id}
                                    block
                                    content={
                                        <TipText title={crop.name}>
                                            <span>{crop.about}</span>
                                            <span>
                                                Yields {Math.round(crop.fit * 100)}% on this ground. Food{" "}
                                                {crop.value.toFixed(2)} a unit
                                            </span>
                                            <span className="dim">Sowing it loses what stands</span>
                                        </TipText>
                                    }
                                >
                                    <button
                                        className={`pick ${crop.id === (open === "second" ? field.second : field.chosen) ? "chosen" : ""}`}
                                        onClick={() => {
                                            sound(
                                                open === "second"
                                                    ? world.sowSecond(id, crop.id)
                                                    : world.sow(id, crop.id),
                                            );
                                            setOpen(null);
                                        }}
                                    >
                                        <SpriteCanvas id={`good-${crop.resource}`} scale={2} />
                                        <span>{crop.name}</span>
                                        <span className={`num ${crop.fit < 0.8 ? "warn" : "dim"}`}>
                                            {Math.round(crop.fit * 100)}%
                                        </span>
                                    </button>
                                </Tip>
                            ) : crop.knowledge === "revealed" ? (
                                <div className="pick heard" key={crop.id}>
                                    <span className="shade">
                                        <SpriteCanvas id={`good-${crop.resource}`} scale={2} />
                                    </span>
                                    <span>
                                        {crop.name}
                                        <span className="dim block">
                                            {crop.seeker
                                                ? `${crop.seeker} is after it`
                                                : crop.wild
                                                  ? `Grows wild ${crop.wild}`
                                                  : "Nobody knows where it grows"}
                                        </span>
                                    </span>
                                    <button
                                        className="btn sm"
                                        disabled={!crop.wild || !!crop.seeker}
                                        onClick={() => sound(world.fetchSeeds(crop.id))}
                                    >
                                        Fetch seed
                                    </button>
                                </div>
                            ) : null,
                        )}
                    {open === "second" && field.second ? (
                        <button
                            className="pick"
                            onClick={() => {
                                sound(world.sowSecond(id, null));
                                setOpen(null);
                            }}
                        >
                            <span />
                            <span>Leave empty</span>
                        </button>
                    ) : null}
                    {unheard ? (
                        <div className="pick unknown">
                            <span className="mystery">?</span>
                            <span className="dim">
                                {unheard} {unheard === 1 ? "crop" : "crops"} not yet heard of
                            </span>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </>
    );
}
