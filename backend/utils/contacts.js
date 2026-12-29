function compactPhone(value) {
    return String(value || "").replace(/\s+/g, "");
}

function normalizePhone(value) {
    const compact = compactPhone(value);

    if (/^0[79]\d{8}$/.test(compact)) {
        return `+251${compact.slice(1)}`;
    }

    return compact;
}

function isValidPhone(value) {
    return /^\+251[79]\d{8}$/.test(compactPhone(value));
}

function normalizeTelegram(value) {
    if (typeof value !== "string") {
        return null;
    }

    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

function isValidTelegram(value) {
    return /^@[A-Za-z0-9_]{5,20}$/.test(value);
}

function telegramStorageValue(value) {
    return value ? value.replace(/^@/, "") : null;
}

function telegramLookupValue(value) {
    return String(value || "")
        .trim()
        .replace(/^@/, "")
        .toLowerCase();
}

module.exports = {
    compactPhone,
    normalizePhone,
    isValidPhone,
    normalizeTelegram,
    isValidTelegram,
    telegramStorageValue,
    telegramLookupValue
};
