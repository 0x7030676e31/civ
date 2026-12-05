import type { FieldInfo, StoreInfo } from "../../game/buildingInfo";
import { eraOf } from "../../game/eras";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { costText } from "./BuildPanel";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

/** What a storehouse keeps, and the way to a bigger one. */
function StoreControls({ world, id, store }: { world: World; id: number; store: StoreInfo }) {
    return (
        <>
            <b>
                Keeps {store.slots === 1 ? "one kind" : `${store.slots} kinds`} of goods, {store.capacity} of
                each
            </b>
            <div className="choices">
                {store.goods.map((good) => (
                    <button
                        key={good.id}
                        className={`btn sm good ${good.kept ? "active" : "ghost"}`}
                        onClick={() => playSfx(world.chooseGoods(id, good.id) ? "ui-click" : "ui-error")}
                    >
                        <span>{good.id}</span>
                        <span className={`num ${good.amount > good.room ? "warn" : "dim"}`}>
                            {good.amount}/{good.room}
                        </span>
                    </button>
                ))}
            </div>
            {store.upgrade && !store.upgrading ? (
                <Tip
                    content={
                        <TipText title={store.upgrade.name}>
                            <span>
                                {store.upgrade.slots} kinds of goods, {store.upgrade.capacity} of each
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

/** What a field grows, and what else it could. */
function FieldControls({ world, id, field }: { world: World; id: number; field: FieldInfo }) {
    return (
        <>
            <span>{field.state}</span>
            <b>Sow</b>
            <div className="choices">
                {field.crops.map((crop) => (
                    <Tip
                        key={crop.id}
                        block
                        content={
                            <TipText title={crop.name}>
                                <span>{crop.about}</span>
                                <span>On this ground it yields {Math.round(crop.fit * 100)}%</span>
                                {crop.locked ? <span className="warn">{crop.locked}</span> : null}
                                {crop.chosen ? null : (
                                    <span className="dim">Sowing it loses what stands</span>
                                )}
                            </TipText>
                        }
                    >
                        <button
                            className={`btn sm good ${crop.chosen ? "active" : "ghost"}`}
                            disabled={!!crop.locked}
                            onClick={() => playSfx(world.sow(id, crop.id) ? "ui-click" : "ui-error")}
                        >
                            <span>{crop.name}</span>
                            <span className={`num ${crop.fit < 0.8 ? "warn" : "dim"}`}>
                                {Math.round(crop.fit * 100)}%
                            </span>
                        </button>
                    </Tip>
                ))}
            </div>
        </>
    );
}

/** Everything about the building that has been clicked, and what can be done with it. */
export function BuildingCard({ world }: { world: World }) {
    const info = useGame((state) => state.snapshot?.building);
    const selected = useGame((state) => state.building);
    const set = useGame((state) => state.set);

    // The snapshot may still describe the building looked at a moment ago.
    if (selected === null || info?.id !== selected) {
        return null;
    }

    const close = () => set({ building: null });
    const era = eraOf(info.era);

    return (
        <div className="panel hud-card">
            <div className="row spread">
                <div className="row" style={{ gap: 8 }}>
                    <SpriteCanvas id={info.type} scale={2} fit={56} />
                    <div>
                        <b>{info.name}</b>
                        <span className="era-title dim">
                            <SpriteCanvas id={era.icon} scale={1} />
                            {era.name}
                        </span>
                    </div>
                </div>
                <button className="btn sm ghost" onClick={close}>
                    Close
                </button>
            </div>

            <span className="dim">{info.use}</span>

            {info.status.map((line) => (
                <span
                    key={line.text}
                    className={line.tone === "bad" ? "warn" : line.tone === "good" ? "grace" : ""}
                >
                    {line.text}
                </span>
            ))}

            {info.site ? (
                <>
                    <div className="meter">
                        <i style={{ width: `${info.site.progress * 100}%` }} />
                    </div>
                    <span>
                        Delivered: wood {info.site.delivered.wood}/{info.site.need.wood}, stone{" "}
                        {info.site.delivered.stone}/{info.site.need.stone}
                    </span>
                </>
            ) : null}

            <dl className="kv">
                {info.beds ? (
                    <>
                        <dt>Beds</dt>
                        <dd>{info.beds}</dd>
                        <dt>Inside</dt>
                        <dd>{info.inside.join(", ") || "nobody"}</dd>
                    </>
                ) : null}
                {info.floor ? (
                    <>
                        <dt>Floor</dt>
                        <dd>
                            {info.floor.name}
                            <span className="dim block">{info.floor.use}</span>
                        </dd>
                    </>
                ) : null}
                {info.workers ? (
                    <>
                        <dt>Worked by</dt>
                        <dd className={info.workers.count ? "" : "warn"}>
                            {info.workers.count
                                ? `${info.workers.job} × ${info.workers.count}`
                                : `no ${info.workers.job.toLowerCase()} assigned`}
                        </dd>
                    </>
                ) : null}
                {info.facts.map(([label, value]) => (
                    <div key={label} style={{ display: "contents" }}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>

            {info.store ? <StoreControls world={world} id={info.id} store={info.store} /> : null}
            {info.field ? <FieldControls world={world} id={info.id} field={info.field} /> : null}

            <div className="row">
                {info.site ? (
                    <button
                        className={`btn sm ${info.site.urgent ? "active" : ""}`}
                        onClick={() => {
                            const site = world.settlement.buildings.get(info.id)?.site;

                            if (site) {
                                site.urgent = !site.urgent;
                                playSfx("ui-click");
                            }
                        }}
                    >
                        {info.site.urgent ? "Built first" : "Build first"}
                    </button>
                ) : null}
                {info.type === "campfire" ? (
                    <button className="btn sm" onClick={() => set({ panel: "era" })}>
                        Eras
                    </button>
                ) : null}
                <Tip
                    content={
                        <TipText title={info.razing ? "Keep it" : "Remove"}>
                            {info.razing
                                ? "Calls the removal off"
                                : "Builders take it down. Half of its materials come back"}
                        </TipText>
                    }
                >
                    <button
                        className={`btn sm ${info.razing ? "active" : "ghost"}`}
                        onClick={() => {
                            const building = world.settlement.buildings.get(info.id);

                            if (!building) {
                                return;
                            }

                            const done = info.razing
                                ? world.keep(building.tx, building.ty)
                                : world.demolish(building.tx, building.ty);

                            playSfx(done ? "ui-click" : "ui-error");
                        }}
                    >
                        {info.razing ? "Keep it" : "Remove"}
                    </button>
                </Tip>
            </div>
        </div>
    );
}
