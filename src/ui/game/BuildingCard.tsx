import { ReachSection } from "./Reach";
import { eraOf } from "../../game/eras";
import type { World } from "../../settlement/world";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { FluxSection } from "./FluxSection";
import { CropSlots, PileSlot, StoreSlots } from "./Slots";
import { useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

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
        <div className="panel hud-card scrolls">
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

            {info.store ? <StoreSlots key={info.id} world={world} id={info.id} store={info.store} /> : null}
            {info.pile ? <PileSlot pile={info.pile} /> : null}
            {info.field ? <CropSlots key={info.id} world={world} id={info.id} field={info.field} /> : null}
            {info.reach ? <ReachSection key={info.id} world={world} id={info.id} reach={info.reach} /> : null}
            {info.flux ? <FluxSection world={world} id={info.id} flux={info.flux} /> : null}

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
                    <>
                        <button className="btn sm" onClick={() => set({ panel: "era" })}>
                            Eras
                        </button>
                        <button className="btn sm" onClick={() => set({ panel: "stores" })}>
                            Stores
                        </button>
                    </>
                ) : null}
                {info.type === "campfire" ? null : (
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
                )}
            </div>
        </div>
    );
}
