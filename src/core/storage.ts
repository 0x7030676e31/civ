/** Browser storage, which may be missing or refuse to be used: every failure is quietly a miss. */

export function readText(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** What was stored, or the fallback when nothing readable is there. */
export function readJson<T>(key: string, fallback: T): T {
    const text = readText(key);

    if (text === null) {
        return fallback;
    }

    try {
        return JSON.parse(text) as T;
    } catch {
        return fallback;
    }
}

/** Whether the value could be kept. */
export function writeJson(key: string, value: unknown): boolean {
    try {
        localStorage.setItem(key, JSON.stringify(value));

        return true;
    } catch {
        return false;
    }
}

export function removeKey(key: string) {
    try {
        localStorage.removeItem(key);
    } catch {
        // It cannot be reached, so there is nothing to clear.
    }
}
