// BetLink post and edit property page

const MAX_IMAGE_COUNT = 10;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

let currentUser = null;
let editingPropertyId = null;
let existingImages = [];

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("property-form").addEventListener("submit", handlePropertySubmit);
    document.getElementById("property-images").addEventListener("change", previewSelectedImages);
    initializePostPropertyPage();
});

async function initializePostPropertyPage() {
    editingPropertyId = getEditPropertyId();

    try {
        const response = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {
            showAccessState(
                "Please log in",
                "You need a BetLink account before you can publish a rental listing.",
                "account.html",
                "Log in"
            );
            return;
        }

        const data = await response.json();
        currentUser = data.user;

        if (!currentUser) {
            showAccessState(
                "Please log in",
                "You need a BetLink account before you can publish a rental listing.",
                "account.html",
                "Log in"
            );
            return;
        }

        if (!currentUser.email_verified) {
            showAccessState(
                "Verify your email",
                "Please verify your email address before posting or managing properties.",
                "account.html",
                "Verify email"
            );
            return;
        }

        renderContactSummary();

        if (editingPropertyId) {
            await loadPropertyForEditing(editingPropertyId);
        } else {
            showPropertyForm();
        }

    } catch (error) {
        console.error("Post property access error:", error);
        showAccessState(
            "Unable to continue",
            "We couldn't confirm your account. Please try again.",
            "account.html",
            "Go to account"
        );
    }
}

function getEditPropertyId() {
    const id = new URLSearchParams(window.location.search).get("id");
    return id && /^\d+$/.test(id) ? Number(id) : null;
}

function showAccessState(title, message, href, linkText) {
    document.getElementById("property-form").hidden = true;
    document.getElementById("post-success-state").hidden = true;
    document.getElementById("post-access-state").hidden = false;
    document.getElementById("post-access-title").textContent = title;
    document.getElementById("post-access-message").textContent = message;
    document.getElementById("post-access-link").href = href;
    document.getElementById("post-access-link").textContent = linkText;
}

function showPropertyForm() {
    document.getElementById("post-access-state").hidden = true;
    document.getElementById("post-success-state").hidden = true;
    document.getElementById("property-form").hidden = false;
}

function renderContactSummary() {
    const telegram = currentUser.telegram_username
        ? `@${String(currentUser.telegram_username).replace(/^@/, "")}`
        : "Not added yet";

    document.getElementById("contact-summary-text").textContent =
        `${currentUser.full_name} · ${currentUser.phone} · Telegram: ${telegram}`;
}

async function loadPropertyForEditing(propertyId) {
    document.getElementById("post-page-title").textContent = "Edit your listing";
    document.getElementById("post-page-copy").textContent =
        "Update the rental details, then manage the listing images.";
    document.getElementById("property-submit").textContent = "Save changes";
    document.getElementById("create-image-group").hidden = true;
    document.getElementById("existing-images-panel").hidden = false;

    try {
        const listingsResponse = await fetch("/api/properties/my-listings", {
            method: "GET",
            credentials: "same-origin"
        });
        const listingsData = await listingsResponse.json();

        if (!listingsResponse.ok) {
            throw new Error(listingsData.message || "Could not confirm listing ownership.");
        }

        const ownedListing = (listingsData.properties || []).find(listing => listing.id === propertyId);

        if (!ownedListing) {
            showAccessState(
                "Listing unavailable",
                "You can only edit properties that belong to your account.",
                "account.html#listings",
                "Back to My Listings"
            );
            return;
        }

        const detailsResponse = await fetch(`/api/properties/${propertyId}`, {
            method: "GET",
            credentials: "same-origin"
        });
        const detailsData = await detailsResponse.json();

        if (!detailsResponse.ok) {
            showAccessState(
                "Editing unavailable",
                "This listing is currently marked as rented, so its full details cannot be loaded. Mark it as available from My Listings, then edit it.",
                "account.html#listings",
                "Back to My Listings"
            );
            return;
        }

        fillPropertyForm(detailsData.property);
        existingImages = detailsData.images || [];
        renderExistingImages();
        showPropertyForm();

    } catch (error) {
        console.error("Edit property load error:", error);
        showAccessState(
            "Unable to load listing",
            error.message || "We couldn't load this property for editing.",
            "account.html#listings",
            "Back to My Listings"
        );
    }
}

function fillPropertyForm(property) {
    document.getElementById("property-title").value = property.title || "";
    document.getElementById("property-description").value = property.description || "";
    document.getElementById("property-location").value = property.location || "";
    document.getElementById("property-type").value = property.property_type || "";
    document.getElementById("property-price").value = property.monthly_price || "";
    document.getElementById("property-bedrooms").value = property.bedrooms ?? "";
}

function renderExistingImages() {
    const list = document.getElementById("existing-image-list");

    list.innerHTML = existingImages.map(image => `
        <div class="existing-image-item">
            <img src="${escapePostText(image.image_path)}" alt="">
            <button type="button" data-image-id="${image.id}">Remove</button>
        </div>
    `).join("");

    list.querySelectorAll("button").forEach(button => {
        button.addEventListener("click", () => deleteExistingImage(Number(button.dataset.imageId)));
    });
}

async function deleteExistingImage(imageId) {
    if (existingImages.length <= 1) {
        showPostMessage("A property must keep at least one image.", "error");
        return;
    }

    if (!window.confirm("Remove this image from the listing?")) {
        return;
    }

    try {
        const response = await fetch(`/api/properties/${editingPropertyId}/images/${imageId}`, {
            method: "DELETE",
            credentials: "same-origin"
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not remove the image.");
        }

        existingImages = existingImages.filter(image => image.id !== imageId);
        renderExistingImages();
        showPostMessage("Image removed.", "success");

    } catch (error) {
        showPostMessage(error.message, "error");
    }
}

function previewSelectedImages() {
    const files = Array.from(document.getElementById("property-images").files || []);
    const preview = document.getElementById("image-preview-list");
    preview.innerHTML = "";

    files.forEach(file => {
        const figure = document.createElement("figure");
        const image = document.createElement("img");
        const reader = new FileReader();

        reader.addEventListener("load", () => {
            image.src = reader.result;
        });

        reader.readAsDataURL(file);
        image.alt = file.name;
        figure.appendChild(image);
        preview.appendChild(figure);
    });
}

function validateImageFiles(files, existingCount = 0) {
    if (existingCount + files.length > MAX_IMAGE_COUNT) {
        return "A property cannot have more than 10 images.";
    }

    for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            return "Only JPG, PNG, and WebP images are allowed.";
        }

        if (file.size > MAX_IMAGE_SIZE) {
            return "Each image must be 5 MB or smaller.";
        }
    }

    return "";
}

async function handlePropertySubmit(event) {
    event.preventDefault();

    const submitButton = document.getElementById("property-submit");
    const originalText = submitButton.textContent;
    hidePostMessage();

    const payload = {
        title: document.getElementById("property-title").value.trim(),
        description: document.getElementById("property-description").value.trim(),
        location: document.getElementById("property-location").value.trim(),
        property_type: document.getElementById("property-type").value,
        monthly_price: document.getElementById("property-price").value,
        bedrooms: document.getElementById("property-bedrooms").value
    };

    if (!payload.title || !payload.description || !payload.location || !payload.property_type) {
        showPostMessage("Please complete all required property details.", "error");
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";

    try {
        if (editingPropertyId) {
            await updateExistingProperty(payload);
        } else {
            await createNewProperty(payload);
        }
    } catch (error) {
        showPostMessage(error.message || "Could not save the property.", "error");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = originalText;
    }
}

async function createNewProperty(payload) {
    const files = Array.from(document.getElementById("property-images").files || []);

    if (files.length === 0) {
        throw new Error("Please upload at least one property image.");
    }

    const imageError = validateImageFiles(files);
    if (imageError) {
        throw new Error(imageError);
    }

    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => formData.append(key, value));
    files.forEach(file => formData.append("images", file));

    const response = await fetch("/api/properties", {
        method: "POST",
        credentials: "same-origin",
        body: formData
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Could not publish the property.");
    }

    showSuccessState(data.propertyId, "Your listing has been published and is now available to rental seekers.");
}

async function updateExistingProperty(payload) {
    const response = await fetch(`/api/properties/${editingPropertyId}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Could not update the property.");
    }

    const additionalFiles = Array.from(document.getElementById("additional-images").files || []);

    if (additionalFiles.length > 0) {
        const imageError = validateImageFiles(additionalFiles, existingImages.length);
        if (imageError) {
            throw new Error(imageError);
        }

        const formData = new FormData();
        additionalFiles.forEach(file => formData.append("images", file));

        const imageResponse = await fetch(`/api/properties/${editingPropertyId}/images`, {
            method: "POST",
            credentials: "same-origin",
            body: formData
        });
        const imageData = await imageResponse.json();

        if (!imageResponse.ok) {
            throw new Error(imageData.message || "The details were saved, but the new images could not be uploaded.");
        }
    }

    showSuccessState(editingPropertyId, "Your listing has been updated successfully.");
}

function showSuccessState(propertyId, message) {
    document.getElementById("property-form").hidden = true;
    document.getElementById("post-access-state").hidden = true;
    document.getElementById("post-success-state").hidden = false;
    document.getElementById("post-success-message").textContent = message;
    document.getElementById("view-published-listing").href = `property.html?id=${encodeURIComponent(propertyId)}`;
}

function showPostMessage(message, type) {
    const element = document.getElementById("post-message");
    element.hidden = false;
    element.className = `alert alert-${type}`;
    element.textContent = message;
}

function hidePostMessage() {
    const element = document.getElementById("post-message");
    element.hidden = true;
    element.textContent = "";
}

function escapePostText(value) {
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
