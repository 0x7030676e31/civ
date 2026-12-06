import { BANDS, bandAt } from "../../chaos/bands";
import { FOODS, type Resource } from "../../game/resources";
import { Logo } from "../Logo";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../audioBridge";
import { ChaosBar } from "./ChaosPanel";
import { keyFor, keyName } from "./keys";
import { useSettings } from "../settingsStore";
import { togglePanel, useGame } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

const TABS: {
    id: "build" | "people" | "stores" | "research" | "chaos" | "menu";
    label: string;
    icon: string;
}[] = [
    { id: "build", label: "Build", icon: "icon-build" },
    { id: "people", label: "People", icon: "icon-people" },
    { id: "stores", label: "Stores", icon: "icon-stores" },
    { id: "research", label: "Research", icon: "icon-research" },
    {
        id: "chaos",
        label: "Chaos",
        icon: "icon-chaos",
    },
    { id: "menu", label: "Menu", icon: "icon-menu" },
];

function Tabs() {
    const panel = useGame((state) => state.panel);
    const bindings = useSettings((state) => state.bindings);

    return (
        <nav className="tabs">
            {TABS.map((tab) => (
                <button
                    key={tab.id}
                    className={`btn tab ${panel === tab.id ? "active" : ""}`}
                    onClick={() => {
                        togglePanel(tab.id);
                        playSfx("ui-click");
                    }}
                >
                    <SpriteCanvas id={tab.icon} scale={2} />
                    <span>{tab.label}</span>
                    <kbd>{keyName(keyFor(bindings, tab.id))}</kbd>
                </button>
            ))}
        </nav>
    );
}

function Resources() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { stock, food, appetite, villagers, beds, free, insight, room, goods } = snapshot;
    const spilling = (name: Resource) => stock[name] > room[name] + 1;
    // Only the foods actually held are worth listing.
    const larder = goods
        .filter((good) => good.value && good.amount)
        .map((good) => `${good.name}: ${good.amount}, ${good.value!.toFixed(2)} food each`);
    const days = appetite ? food / appetite : 0;

    const item = (icon: string, value: string, title: string, lines: string[], warn = false) => (
        <Tip
            key={icon}
            content={
                <TipText title={title}>
                    {lines.map((line) => (
                        <span key={line}>{line}</span>
                    ))}
                </TipText>
            }
        >
            <div className="res">
                <SpriteCanvas id={icon} scale={2} />
                <span className={`num ${warn ? "warn" : ""}`}>{value}</span>
            </div>
        </Tip>
    );
    const amount = (name: Resource) => String(Math.floor(stock[name]));
    const loose = Math.floor(Math.max(0, stock.flux - snapshot.fluxRoom));

    return (
        <div className="bar-resources">
            {item(
                "icon-people",
                `${villagers.length}/${beds}`,
                "People and beds",
                [
                    `${villagers.length} people, ${beds} beds`,
                    villagers.length > beds ? "Crowding stirs up chaos: build homes" : "Everyone has a bed",
                ],
                villagers.length > beds,
            )}
            {item(
                "icon-food",
                `${Math.floor(food)} · ${days.toFixed(1)}d`,
                "Food",
                [...larder, `Eaten: ${Math.round(appetite)} a day, so it lasts ${days.toFixed(1)} days`],
                days < 1 || FOODS.some(spilling),
            )}
            {item(
                "icon-wood",
                `${amount("wood")}/${room.wood}`,
                "Wood",
                [
                    "From woodcutters",
                    `${Math.floor(free.wood)} not promised to building sites`,
                    spilling("wood") ? "Some lies outside, spoiling" : "All of it has room",
                ],
                spilling("wood"),
            )}
            {item(
                "icon-stone",
                `${amount("stone")}/${room.stone}`,
                "Stone",
                [
                    "From stonecutters",
                    `${Math.floor(free.stone)} not promised to building sites`,
                    spilling("stone") ? "Some lies outside, spoiling" : "All of it has room",
                ],
                spilling("stone"),
            )}
            {item("icon-knowledge", amount("knowledge"), "Knowledge", [
                `People come upon ${insight.toFixed(1)} a day as things stand`,
                "Priests gather more. It buys research and new eras",
            ])}
            {item("icon-explore", String(snapshot.artifacts), "Artifacts", [
                "Brought back from old places in the wild",
                "Later ages ask for them. They are kept, not spent",
            ])}
            {item(
                "icon-flux",
                snapshot.fluxRoom ? `${amount("flux")}/${snapshot.fluxRoom}` : amount("flux"),
                "Flux",
                [
                    "Drawn at altars and from chaos itself",
                    "Jars and vaults keep it quiet; whatever has no room stirs chaos",
                    loose > 0 ? `${loose} is loose` : "None is loose",
                ],
                loose > 0,
            )}
        </div>
    );
}

function ChaosGauge() {
    const chaos = useGame((state) => state.snapshot?.chaos);

    if (!chaos) {
        return null;
    }

    const band = bandAt(chaos.level);
    const trend = chaos.target - chaos.level;

    return (
        <Tip
            content={
                <TipText title={`Chaos ${Math.round(chaos.level)}%: ${band.name}`}>
                    <span>{band.summary}</span>
                    <span>Drifting towards {Math.round(chaos.target)}%</span>
                    {BANDS.map((entry) => (
                        <span key={entry.id} className="dim">
                            {entry.name} from {entry.from}%
                        </span>
                    ))}
                </TipText>
            }
        >
            <button className="bar-chaos" onClick={() => togglePanel("chaos")}>
                <span className="row spread">
                    <span className={chaos.level >= 85 ? "glitch" : ""}>{band.name}</span>
                    <span className="num">
                        {Math.round(chaos.level)}% {Math.abs(trend) < 1.5 ? "" : trend > 0 ? "▲" : "▼"}
                    </span>
                </span>
                <ChaosBar level={chaos.level} target={chaos.target} />
            </button>
        </Tip>
    );
}

export function TopBar() {
    return (
        <header className="top-bar">
            <Logo sub="" />
            <Tabs />
            <Resources />
            <ChaosGauge />
        </header>
    );
}
