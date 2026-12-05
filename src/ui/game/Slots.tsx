import { useState } from "react";
import type { FieldInfo, StoreInfo } from "../../game/buildingInfo";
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
                <div className="picker">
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

/** What a field grows, and the crops known, heard of and unheard of. */
export function CropSlots({ world, id, field }: { world: World; id: number; field: FieldInfo }) {
    const [open, setOpen] = useState(false);
    const chosen = field.crops.find((crop) => crop.id === field.chosen)!;
    const unheard = field.crops.filter((crop) => crop.knowledge === "hidden").length;

    return (
        <>
            <span>{field.state}</span>
            <b>Sown with</b>
            <div className="slot-row">
                <button
                    className={`slot-box ${open ? "open" : ""}`}
                    aria-label={chosen.name}
                    onClick={() => {
                        setOpen(!open);
                        playSfx("ui-click");
                    }}
                >
                    <SpriteCanvas id={`good-${chosen.resource}`} scale={3} />
                    <span className="num">{Math.round(chosen.fit * 100)}%</span>
                </button>
                <Locked why="A second crop in the same field opens through research" />
                <span className="slot-note">
                    <b>{chosen.name}</b>
                    <span className="dim block">Food {chosen.value.toFixed(2)} a unit</span>
                </span>
            </div>

            {open ? (
                <div className="picker crops">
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
                                        className={`pick ${crop.id === field.chosen ? "chosen" : ""}`}
                                        onClick={() => {
                                            sound(world.sow(id, crop.id));
                                            setOpen(false);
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
