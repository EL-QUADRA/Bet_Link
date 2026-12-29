// BetLink Explore page

const PAGE_SIZE = 9;

const exploreState = {
    page: 1,
    sort: "newest",
    requestId: 0,
    filters: {
        location: "",
        property_type: "",
        min_price: "",
        max_price: "",
        bedrooms: ""
    }
};

document.addEventListener("DOMContentLoaded", async () => {
    readFiltersFromUrl();
    await loadLocationOptions();
    fillFilterForm();
    setupRentRangeValidation(
        document.getElementById("filter-min-price"),
        document.getElementById("filter-max-price"),
        document.getElementById("filterRentError")
    );
    validateRentRange(
        document.getElementById("filter-min-price"),
        document.getElementById("filter-max-price"),
        document.getElementById("filterRentError")
    );
    bindExploreEvents();
    loadExploreProperties();
});

function bindExploreEvents() {
    document.getElementById("property-filter-form").addEventListener("submit", event => {
        event.preventDefault();

        if (!validateRentRange(
            document.getElementById("filter-min-price"),
            document.getElementById("filter-max-price"),
            document.getElementById("filterRentError")
        )) {
            document.getElementById("filter-max-price").focus();
            return;
        }

        collectFiltersFromForm();
        exploreState.page = 1;
        updateExploreUrl();
        closeMobileFilters();
        loadExploreProperties();
    });

    document.getElementById("sort-properties").addEventListener("change", event => {
        exploreState.sort = event.target.value;
        exploreState.page = 1;
        loadExploreProperties();
    });

    document.getElementById("clear-filters").addEventListener("click", clearExploreFilters);
    document.getElementById("empty-clear-filters").addEventListener("click", clearExploreFilters);
    document.getElementById("retry-properties").addEventListener("click", loadExploreProperties);

    document.getElementById("mobile-filter-button").addEventListener("click", () => {
        const sidebar = document.getElementById("filter-sidebar");
        const button = document.getElementById("mobile-filter-button");
        const isOpen = sidebar.classList.toggle("show");
        button.setAttribute("aria-expanded", String(isOpen));
        button.textContent = isOpen ? "Hide filters" : "Filters";
    });
}

function readFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);

    exploreState.filters.location = (params.get("location") || "").trim();
    exploreState.filters.property_type = (params.get("property_type") || "").trim();
    exploreState.filters.min_price = (params.get("min_price") || "").trim();
    exploreState.filters.max_price = (params.get("max_price") || "").trim();
    exploreState.filters.bedrooms = (params.get("bedrooms") || "").trim();

    const page = Number(params.get("page"));
    if (Number.isInteger(page) && page > 0) {
        exploreState.page = page;
    }
}

async function loadLocationOptions() {
    const select = document.getElementById("filter-location");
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
        console.error("Location options error:", error);
    }

    if (exploreState.filters.location) {
        locations.add(exploreState.filters.location);
    }

    const sortedLocations = [...locations].sort((a, b) => a.localeCompare(b));

    select.innerHTML = `<option value="">All Locations</option>` +
        sortedLocations.map(location => {
            const safeLocation = escapeExploreText(location);
            return `<option value="${safeLocation}">${safeLocation}</option>`;
        }).join("");
}

function fillFilterForm() {
    document.getElementById("filter-location").value = exploreState.filters.location;
    document.getElementById("filter-property-type").value = exploreState.filters.property_type;
    document.getElementById("filter-min-price").value = exploreState.filters.min_price;
    document.getElementById("filter-max-price").value = exploreState.filters.max_price;
    document.getElementById("filter-bedrooms").value = exploreState.filters.bedrooms;
    document.getElementById("sort-properties").value = exploreState.sort;
    validateRentRange(
        document.getElementById("filter-min-price"),
        document.getElementById("filter-max-price"),
        document.getElementById("filterRentError")
    );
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

function collectFiltersFromForm() {
    exploreState.filters.location = document.getElementById("filter-location").value.trim();
    exploreState.filters.property_type = document.getElementById("filter-property-type").value;
    exploreState.filters.min_price = document.getElementById("filter-min-price").value.trim();
    exploreState.filters.max_price = document.getElementById("filter-max-price").value.trim();
    exploreState.filters.bedrooms = document.getElementById("filter-bedrooms").value;
}

function updateExploreUrl() {
    const params = new URLSearchParams();

    Object.entries(exploreState.filters).forEach(([key, value]) => {
        if (value) {
            params.set(key, value);
        }
    });

    if (exploreState.page > 1) {
        params.set("page", String(exploreState.page));
    }

    const query = params.toString();
    const nextUrl = query ? `explore.html?${query}` : "explore.html";
    window.history.replaceState({}, "", nextUrl);
}

function clearExploreFilters() {
    exploreState.filters = {
        location: "",
        property_type: "",
        min_price: "",
        max_price: "",
        bedrooms: ""
    };
    exploreState.page = 1;
    fillFilterForm();
    updateExploreUrl();
    closeMobileFilters();
    loadExploreProperties();
}

function closeMobileFilters() {
    const sidebar = document.getElementById("filter-sidebar");
    const button = document.getElementById("mobile-filter-button");
    sidebar.classList.remove("show");
    button.setAttribute("aria-expanded", "false");
    button.textContent = "Filters";
}

function buildFilterQuery(page) {
    const params = new URLSearchParams();
    params.set("page", String(page));

    Object.entries(exploreState.filters).forEach(([key, value]) => {
        if (value !== "") {
            params.set(key, value);
        }
    });

    return params.toString();
}

async function fetchPropertyPage(page) {
    const response = await fetch(`/api/properties?${buildFilterQuery(page)}`, {
        method: "GET",
        credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Could not load properties.");
    }

    return data;
}

async function fetchAllMatchingProperties() {
    const firstPage = await fetchPropertyPage(1);
    const properties = [...(firstPage.properties || [])];
    const totalPages = firstPage.pagination?.totalPages || 1;

    for (let page = 2; page <= totalPages; page += 1) {
        const nextPage = await fetchPropertyPage(page);
        properties.push(...(nextPage.properties || []));
    }

    return properties;
}

function sortProperties(properties) {
    const sorted = [...properties];

    if (exploreState.sort === "oldest") {
        sorted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else if (exploreState.sort === "price-asc") {
        sorted.sort((a, b) => Number(a.monthly_price) - Number(b.monthly_price));
    } else if (exploreState.sort === "price-desc") {
        sorted.sort((a, b) => Number(b.monthly_price) - Number(a.monthly_price));
    } else {
        sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    return sorted;
}

async function loadExploreProperties() {
    const requestId = ++exploreState.requestId;
    showExploreLoading();

    try {
        let properties = [];
        let totalProperties = 0;
        let totalPages = 1;

        if (exploreState.sort === "newest") {
            const data = await fetchPropertyPage(exploreState.page);

            if (requestId !== exploreState.requestId) {
                return;
            }

            properties = data.properties || [];
            totalProperties = data.pagination?.totalProperties || 0;
            totalPages = data.pagination?.totalPages || 1;

            if (exploreState.page > totalPages && totalPages > 0) {
                exploreState.page = totalPages;
                return loadExploreProperties();
            }
        } else {
            const allProperties = sortProperties(await fetchAllMatchingProperties());

            if (requestId !== exploreState.requestId) {
                return;
            }

            totalProperties = allProperties.length;
            totalPages = Math.max(1, Math.ceil(totalProperties / PAGE_SIZE));

            if (exploreState.page > totalPages) {
                exploreState.page = totalPages;
            }

            const start = (exploreState.page - 1) * PAGE_SIZE;
            properties = allProperties.slice(start, start + PAGE_SIZE);
        }

        updateExploreUrl();
        renderExploreResults(properties, totalProperties, totalPages);

    } catch (error) {
        if (requestId !== exploreState.requestId) {
            return;
        }

        console.error("Explore loading error:", error);
        showExploreError();
    }
}

function showExploreLoading() {
    document.getElementById("property-grid").hidden = false;
    document.getElementById("property-grid").innerHTML = `
        <div class="loading-message">Loading properties...</div>
    `;
    document.getElementById("empty-state").hidden = true;
    document.getElementById("error-state").hidden = true;
    document.getElementById("pagination").innerHTML = "";
    document.getElementById("results-count").textContent = "Loading listings...";
}

function showExploreError() {
    document.getElementById("property-grid").hidden = true;
    document.getElementById("empty-state").hidden = true;
    document.getElementById("error-state").hidden = false;
    document.getElementById("pagination").innerHTML = "";
    document.getElementById("results-count").textContent = "Unable to load listings";
    document.getElementById("results-description").textContent = "Please try again.";
}

function renderExploreResults(properties, totalProperties, totalPages) {
    const grid = document.getElementById("property-grid");
    const emptyState = document.getElementById("empty-state");
    const errorState = document.getElementById("error-state");

    errorState.hidden = true;

    document.getElementById("results-count").textContent =
        totalProperties === 1
            ? "1 property found"
            : `${totalProperties} properties found`;

    document.getElementById("results-description").textContent =
        getSortDescription();

    if (totalProperties === 0) {
        grid.hidden = true;
        grid.innerHTML = "";
        emptyState.hidden = false;
        document.getElementById("pagination").innerHTML = "";
        return;
    }

    emptyState.hidden = true;
    grid.hidden = false;
    grid.innerHTML = properties.map(createPropertyCard).join("");

    grid.querySelectorAll(".property-card-image img").forEach(image => {
        image.addEventListener("error", () => {
            image.style.display = "none";
        });
    });

    renderPagination(totalPages);
}

function getSortDescription() {
    const labels = {
        newest: "Newest available listings",
        oldest: "Oldest available listings",
        "price-asc": "Lowest monthly rent first",
        "price-desc": "Highest monthly rent first"
    };

    return labels[exploreState.sort] || labels.newest;
}

function createPropertyCard(property) {
    const price = Number(property.monthly_price).toLocaleString("en-ET");
    const image = property.cover_image || "";
    const title = escapeExploreText(property.title);
    const location = escapeExploreText(property.location);
    const propertyType = escapeExploreText(property.property_type);
    const bedroomLabel = formatExploreBedroomLabel(property.bedrooms);

    return `
        <article class="property-card">
            <a
                href="property.html?id=${encodeURIComponent(property.id)}"
                class="property-card-link"
            >
                <div class="property-card-image">
                    ${
                        image
                            ? `<img src="${escapeExploreText(image)}" alt="${title}" loading="lazy">`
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
}

function renderPagination(totalPages) {
    const pagination = document.getElementById("pagination");

    if (totalPages <= 1) {
        pagination.innerHTML = "";
        return;
    }

    const buttons = [];

    buttons.push(`
        <button type="button" data-page="${exploreState.page - 1}" ${exploreState.page === 1 ? "disabled" : ""}>
            Previous
        </button>
    `);

    for (let page = 1; page <= totalPages; page += 1) {
        buttons.push(`
            <button
                type="button"
                data-page="${page}"
                class="${page === exploreState.page ? "active" : ""}"
            >
                ${page}
            </button>
        `);
    }

    buttons.push(`
        <button type="button" data-page="${exploreState.page + 1}" ${exploreState.page === totalPages ? "disabled" : ""}>
            Next
        </button>
    `);

    pagination.innerHTML = buttons.join("");

    pagination.querySelectorAll("button").forEach(button => {
        button.addEventListener("click", () => {
            const nextPage = Number(button.dataset.page);

            if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > totalPages) {
                return;
            }

            exploreState.page = nextPage;
            loadExploreProperties();
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    });
}

function formatExploreBedroomLabel(bedrooms) {
    const count = Number(bedrooms);

    if (!Number.isFinite(count)) {
        return "";
    }

    return count === 1 ? "1 Bedroom" : `${count} Bedrooms`;
}

function escapeExploreText(value) {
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
