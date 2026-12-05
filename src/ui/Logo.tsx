/** "CiV": order on both sides, the unstable ı in the middle — its dot is a living spark. */
export function Logo({ sub = "Chaos is Vital" }: { sub?: string }) {
    return (
        <div className="logo" aria-label="CiV — Chaos is Vital" title="Chaos is Vital">
            <span className="logo-mark">
                C
                <span className="i">
                    ı<span className="logo-spark" />
                </span>
                V
            </span>
            {sub ? <span className="logo-sub">{sub}</span> : null}
        </div>
    );
}
