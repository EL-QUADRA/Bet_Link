// BetLink homepage functionality

document.addEventListener("DOMContentLoaded", () => {
    loadLatestProperties();
    loadHomeLocationOptions();
    setupHomeSearch();
    setupRentRangeValidation(
        document.getElementById("searchMinPrice"),
        document.getElementById("searchMaxPrice"),
        document.getElementById("searchRentError")
    );
    setupMobileSearchPill();
    updateOwnerCallToAction();
});

// Load the latest available rental properties
async function loadLatestProperties() {
    const propertyContainer = document.getElementById("latestProperties");

    try {
        const response = await fetch("/api/properties?page=1", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Could not load rental properties.");
        }

        const data = await response.json();
        const properties = (data.properties || []).slice(0, 3);

        if (properties.length === 0) {
            propertyContainer.innerHTML = `
                <div class="properties-empty">
                    <h3>No properties available yet</h3>
                    <p>New rental properties will appear here when they are published.</p>
                </div>
            `;
            return;
        }

        displayLatestProperties(properties);

    } catch (error) {
        console.error("Homepage property loading error:", error);

        propertyContainer.innerHTML = `
            <div class="properties-error">
                <h3>We couldn't load the properties.</h3>
                <p>Please refresh the page or try again later.</p>
                <button class="btn btn-outline" id="retryProperties">
                    Try again
                </button>
            </div>
        `;

        document.getElementById("retryProperties").addEventListener(
            "click",
            loadLatestProperties
        );
    }
}

// Display property cards
function displayLatestProperties(properties) {
    const propertyContainer = document.getElementById("latestProperties");

    propertyContainer.innerHTML = properties.map(property => {
        const price = Number(property.monthly_price).toLocaleString("en-ET");
        const image = property.cover_image || "";
        const title = escapePropertyText(property.title);
        const location = escapePropertyText(property.location);
        const propertyType = escapePropertyText(property.property_type);
        const bedroomLabel = formatBedroomLabel(property.bedrooms);

        return `
            <article class="property-card">
                <a
                    href="property.html?id=${encodeURIComponent(property.id)}"
                    class="property-card-link"
                >
                    <div class="property-card-image">
                        ${
                            image
                                ? `<img src="${escapePropertyText(image)}" alt="${title}" loading="lazy">`
                                : ""
                        }

                        <span class="property-card-type">${propertyType}</span>
                    </div>

                    <div class="property-card-content">
                        <h3 class="property-card-title">${title}</h3>

                        <p class="property-card-price">
                            ETB ${price}
                            <span>/ month</span>
                        </p>

                        <p class="property-card-location">
                            <span>⌖</span>
                            ${location}
                        </p>

                        <p class="property-card-bedrooms">${bedroomLabel}</p>
                    </div>
                </a>
            </article>
        `;
    }).join("");

    // Hide broken images instead of showing broken-image icons
    propertyContainer.querySelectorAll(".property-card-image img").forEach(image => {
        image.addEventListener("error", () => {
            image.style.display = "none";
        });
    });
}

function formatBedroomLabel(bedrooms) {
    const count = Number(bedrooms);

    if (!Number.isFinite(count)) {
        return "";
    }

    return count === 1 ? "1 Bedroom" : `${count} Bedrooms`;
}

// Prevent property information from being interpreted as HTML
function escapePropertyText(value) {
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

function setupMobileSearchPill() {
    const pill = document.getElementById("mobileSearchPill");
    const panel = document.getElementById("heroSearchPanel");

    if (!pill || !panel) {
        return;
    }

    pill.addEventListener("click", () => {
        const isOpen = panel.classList.toggle("is-open");
        pill.setAttribute("aria-expanded", String(isOpen));
        pill.classList.toggle("is-open", isOpen);

        if (isOpen) {
            document.getElementById("searchLocation").focus();
        }
    });
}

async function loadHomeLocationOptions() {
    const select = document.getElementById("searchLocation");
    const locations = new Set();

    try {
        let page = 1;
        let totalPages = 1;

        do {
            const response = await fetch(`/api/properties?page=${page}`, {
                method: "GET",
                credentials: "same-origin"
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not load locations.");
            }

            (data.properties || []).forEach(property => {
                if (property.location && property.location.trim()) {
                    locations.add(property.location.trim());
                }
            });

            totalPages = data.pagination?.totalPages || 1;
            page += 1;
        } while (page <= totalPages);
    } catch (error) {
        console.error("Homepage location options error:", error);
    }

    const sortedLocations = [...locations].sort((a, b) => a.localeCompare(b));

    select.innerHTML = `<option value="">Any location</option>` +
        sortedLocations.map(location => {
            const safeLocation = escapePropertyText(location);
            return `<option value="${safeLocation}">${safeLocation}</option>`;
        }).join("");
}

function parseRentValue(rawValue) {
    const value = String(rawValue ?? "").trim();

    if (value === "") {
        return { empty: true, number: null, negative: false, invalid: false };
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return { empty: false, number: null, negative: false, invalid: true };
    }

    return {
        empty: false,
        number,
        negative: number < 0,
        invalid: number < 0
    };
}

function validateRentRange(minInput, maxInput, errorElement) {
    const minRent = parseRentValue(minInput.value);
    const maxRent = parseRentValue(maxInput.value);
    let message = "";

    minInput.classList.remove("is-invalid");
    maxInput.classList.remove("is-invalid");
    minInput.removeAttribute("aria-invalid");
    maxInput.removeAttribute("aria-invalid");

    if (minRent.negative || maxRent.negative) {
        message = "Rent values cannot be negative.";
        if (minRent.negative) {
            minInput.classList.add("is-invalid");
            minInput.setAttribute("aria-invalid", "true");
        }
        if (maxRent.negative) {
            maxInput.classList.add("is-invalid");
            maxInput.setAttribute("aria-invalid", "true");
        }
    } else if (
        !minRent.empty &&
        !maxRent.empty &&
        !minRent.invalid &&
        !maxRent.invalid &&
        maxRent.number < minRent.number
    ) {
        message = "Maximum rent must be at least the minimum rent.";
        maxInput.classList.add("is-invalid");
        maxInput.setAttribute("aria-invalid", "true");
    }

    if (message) {
        errorElement.textContent = message;
        errorElement.hidden = false;
        return false;
    }

    errorElement.textContent = "";
    errorElement.hidden = true;
    return true;
}

function setupRentRangeValidation(minInput, maxInput, errorElement) {
    const validate = () => validateRentRange(minInput, maxInput, errorElement);

    ["input", "change", "paste"].forEach(eventName => {
        minInput.addEventListener(eventName, () => {
            if (eventName === "paste") {
                window.setTimeout(validate, 0);
                return;
            }
            validate();
        });
        maxInput.addEventListener(eventName, () => {
            if (eventName === "paste") {
                window.setTimeout(validate, 0);
                return;
            }
            validate();
        });
    });
}

// Send homepage search values to the Explore page
function setupHomeSearch() {
    const searchForm = document.getElementById("homeSearchForm");
    const minInput = document.getElementById("searchMinPrice");
    const maxInput = document.getElementById("searchMaxPrice");
    const errorElement = document.getElementById("searchRentError");

    searchForm.addEventListener("submit", event => {
        event.preventDefault();

        if (!validateRentRange(minInput, maxInput, errorElement)) {
            maxInput.focus();
            return;
        }

        const formData = new FormData(searchForm);
        const searchParams = new URLSearchParams();

        for (const [key, value] of formData.entries()) {
            if (value.trim() !== "") {
                searchParams.set(key, value.trim());
            }
        }

        const queryString = searchParams.toString();

        window.location.href = queryString
            ? `explore.html?${queryString}`
            : "explore.html";
    });
}

// Change the owner CTA depending on login status
async function updateOwnerCallToAction() {
    const button = document.getElementById("ownerCtaButton");

    try {
        const response = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {
            return;
        }

        const data = await response.json();

        if (data.user) {
            button.href = "post-property.html";
            button.innerHTML = `Post a property <span>→</span>`;
        }

    } catch (error) {
        console.error("Could not check owner CTA login status:", error);
    }
}