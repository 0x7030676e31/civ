import { BANDS, bandAt } from "../../chaos/bands";
import { FOODS, type Resource } from "../../game/resources";
import { Logo } from "../Logo";
import { SpriteCanvas } from "../SpriteCanvas";
import { playSfx } from "../lab/audioBridge";
import { ChaosBar } from "./ChaosPanel";
import { togglePanel, useGame, type PanelId } from "./gameStore";
import { Tip, TipText } from "./Tooltip";

const TABS: { id: PanelId; label: string; icon: string; key: string; hint: string }[] = [
    { id: "build", label: "Build", icon: "icon-build", key: "B", hint: "Buildings, roads and clearing" },
    { id: "people", label: "People", icon: "icon-people", key: "V", hint: "Jobs and each of your villagers" },
    {
        id: "chaos",
        label: "Chaos",
        icon: "icon-chaos",
        key: "K",
        hint: "What stirs chaos up, what calms it, and what you can do",
    },
    { id: "menu", label: "Menu", icon: "icon-menu", key: "M", hint: "Save, new game and settings" },
];

function Tabs() {
    const panel = useGame((state) => state.panel);

    return (
        <nav className="tabs">
            {TABS.map((tab) => (
                <Tip
                    key={tab.id}
                    content={
                        <TipText title={`${tab.label} (${tab.key})`}>
                            <span>{tab.hint}</span>
                        </TipText>
                    }
                >
                    <button
                        className={`btn tab ${panel === tab.id ? "active" : ""}`}
                        onClick={() => {
                            togglePanel(tab.id);
                            playSfx("ui-click");
                        }}
                    >
                        <SpriteCanvas id={tab.icon} scale={2} />
                        {tab.label}
                    </button>
                </Tip>
            ))}
        </nav>
    );
}

function Resources() {
    const snapshot = useGame((state) => state.snapshot);

    if (!snapshot) {
        return null;
    }

    const { stock, food, appetite, villagers, beds, free, insight } = snapshot;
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
                [
                    ...FOODS.map((name) => `${name}: ${Math.floor(stock[name])}`),
                    `Eaten: ${Math.round(appetite)} a day, so it lasts ${days.toFixed(1)} days`,
                ],
                days < 1,
            )}
            {item("icon-wood", amount("wood"), "Wood", [
                "From woodcutters",
                `${Math.floor(free.wood)} not promised to building sites`,
            ])}
            {item("icon-stone", amount("stone"), "Stone", [
                "From stonecutters",
                `${Math.floor(free.stone)} not promised to building sites`,
            ])}
            {item("icon-knowledge", amount("knowledge"), "Knowledge", [
                `People come upon ${insight.toFixed(1)} a day as things stand`,
                "Priests gather more. It is spent to enter new eras",
            ])}
            {item("icon-flux", amount("flux"), "Flux", [
                "Drawn at altars and from chaos itself",
                "Hoarding it stirs chaos",
            ])}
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
            <Logo sub="Chaos is Vital" />
            <Tabs />
            <Resources />
            <ChaosGauge />
        </header>
    );
}
