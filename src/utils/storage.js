export function getFromStorage(key, fallback) {
    try {
        const storedValue = window.localStorage.getItem(key);
        return storedValue === null ? fallback : JSON.parse(storedValue);
    }
    catch (error) {
        throw new Error(`Could not load saved data for "${key}".`, { cause: error });
    }
}
export function saveToStorage(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    }
    catch (error) {
        throw new Error(`Could not save data for "${key}".`, { cause: error });
    }
}
