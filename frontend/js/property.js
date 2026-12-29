// BetLink property details page

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("retry-property").addEventListener("click", loadPropertyDetails);
    loadPropertyDetails();
});

async function loadPropertyDetails() {
    const propertyId = new URLSearchParams(window.location.search).get("id");

    showPropertyLoading();

    if (!propertyId || !/^\d+$/.test(propertyId)) {
        showPropertyError("This property link is invalid.");
        return;
    }

    try {
        const response = await fetch(`/api/properties/${encodeURIComponent(propertyId)}`, {
            method: "GET",
            credentials: "same-origin"
        });

        const data = await response.json();

        if (!response.ok) {
            showPropertyError(data.message || "This listing is unavailable.");
            return;
        }

        const isOwner = await checkIfCurrentUserOwnsListing(Number(propertyId), data.property);
        renderPropertyDetails(data.property, data.images || [], isOwner);

    } catch (error) {
        console.error("Property details error:", error);
        showPropertyError("We couldn't load this property. Please try again.");
    }
}

async function checkIfCurrentUserOwnsListing(propertyId, property) {
    try {
        const meResponse = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!meResponse.ok) {
            return false;
        }

        const meData = await meResponse.json();
        const user = meData.user;

        if (!user) {
            return false;
        }

        if (user.phone && property.owner_phone && user.phone === property.owner_phone) {
            return true;
        }

        if (!user.email_verified) {
            return false;
        }

        const listingsResponse = await fetch("/api/properties/my-listings", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!listingsResponse.ok) {
            return false;
        }

        const listingsData = await listingsResponse.json();
        return (listingsData.properties || []).some(listing => listing.id === propertyId);

    } catch (error) {
        console.error("Ownership check error:", error);
        return false;
    }
}

function showPropertyLoading() {
    document.getElementById("property-loading").hidden = false;
    document.getElementById("property-error").hidden = true;
    document.getElementById("property-details").hidden = true;
}

function showPropertyError(message) {
    document.getElementById("property-loading").hidden = true;
    document.getElementById("property-details").hidden = true;
    document.getElementById("property-error").hidden = false;
    document.getElementById("property-error-message").textContent = message;
}

function renderPropertyDetails(property, images, isOwner) {
    document.getElementById("property-loading").hidden = true;
    document.getElementById("property-error").hidden = true;
    document.getElementById("property-details").hidden = false;

    document.title = `${property.title} | BetLink`;

    document.getElementById("property-title").textContent = property.title || "Rental property";
    document.getElementById("property-type").textContent = property.property_type || "Property";
    document.getElementById("property-location").textContent = property.location || "";
    document.getElementById("property-price").textContent =
        `ETB ${Number(property.monthly_price).toLocaleString("en-ET")} / month`;
    document.getElementById("property-bedrooms").textContent =
        Number(property.bedrooms) === 1 ? "1 bedroom" : `${property.bedrooms} bedrooms`;
    document.getElementById("property-date").textContent = formatPropertyDate(property.created_at);
    document.getElementById("property-description").textContent = property.description || "";
    document.getElementById("owner-name").textContent = property.owner_name || "Property owner";

    renderPropertyGallery(images, property.title);
    renderContactActions(property, isOwner);
}

function renderPropertyGallery(images, title) {
    const mainImage = document.getElementById("property-main-image");
    const thumbnails = document.getElementById("property-thumbnails");
    const galleryImages = images.filter(image => image.image_path);

    if (galleryImages.length === 0) {
        mainImage.removeAttribute("src");
        mainImage.alt = title || "Property image";
        thumbnails.innerHTML = "";
        return;
    }

    mainImage.src = galleryImages[0].image_path;
    mainImage.alt = title || "Property image";

    if (galleryImages.length === 1) {
        thumbnails.innerHTML = "";
        return;
    }

    thumbnails.innerHTML = galleryImages.map((image, index) => `
        <button type="button" class="${index === 0 ? "active" : ""}" data-index="${index}">
            <img src="${escapePropertyPageText(image.image_path)}" alt="">
        </button>
    `).join("");

    thumbnails.querySelectorAll("button").forEach(button => {
        button.addEventListener("click", () => {
            const index = Number(button.dataset.index);
            mainImage.src = galleryImages[index].image_path;
            thumbnails.querySelectorAll("button").forEach(item => item.classList.remove("active"));
            button.classList.add("active");
        });
    });
}

function renderContactActions(property, isOwner) {
    const publicActions = document.getElementById("public-contact-actions");
    const ownerNote = document.getElementById("owner-listing-note");
    const phoneLink = document.getElementById("owner-phone-link");
    const telegramLink = document.getElementById("owner-telegram-link");

    if (isOwner) {
        publicActions.hidden = true;
        ownerNote.hidden = false;
        return;
    }

    ownerNote.hidden = true;
    publicActions.hidden = false;

    if (property.owner_phone) {
        phoneLink.hidden = false;
        phoneLink.href = `tel:${property.owner_phone}`;
        phoneLink.textContent = `Call ${property.owner_phone}`;
    } else {
        phoneLink.hidden = true;
    }

    const telegramUsername = String(property.owner_telegram || "").replace(/^@/, "").trim();

    if (telegramUsername) {
        telegramLink.hidden = false;
        telegramLink.href = `https://t.me/${encodeURIComponent(telegramUsername)}`;
        telegramLink.textContent = `Telegram @${telegramUsername}`;
    } else {
        telegramLink.hidden = true;
    }
}

function formatPropertyDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Recently";
    }

    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function escapePropertyPageText(value) {
    if (typeof escapeHtml === "function") {
        return escapeHtml(value);
    }

    return String(value ?? "").replace(/[&<>"']/g, character => {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return characters[character];
    });
}
