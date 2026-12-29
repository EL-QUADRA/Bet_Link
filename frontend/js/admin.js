const adminMessage = document.getElementById("admin-message");
const usersBody = document.getElementById("admin-users-body");
const propertiesBody = document.getElementById("admin-properties-body");

function showAdminMessage(message, type = "error") {
    adminMessage.textContent = message;
    adminMessage.className = `auth-message alert alert-${type}`;
    adminMessage.hidden = false;
}

function escapeHtml(value) {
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

async function requireAdminSession() {
    const response = await fetch("/api/auth/me", {
        credentials: "same-origin"
    });

    if (!response.ok) {
        window.location.href = "account.html";
        return null;
    }

    const data = await response.json();

    if (!data.user || !data.user.isAdmin) {
        window.location.href = "account.html";
        return null;
    }

    return data.user;
}

async function loadUsers() {
    const response = await fetch("/api/admin/users", {
        credentials: "same-origin"
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Could not load user accounts.");
    }

    document.getElementById("admin-user-count").textContent =
        `${data.users.length} account${data.users.length === 1 ? "" : "s"}`;

    usersBody.innerHTML = data.users.map(user => `
        <tr>
            <td>${escapeHtml(user.full_name)}</td>
            <td>${escapeHtml(user.email)}</td>
            <td>${escapeHtml(user.phone)}</td>
            <td>${user.telegram_username ? `@${escapeHtml(String(user.telegram_username).replace(/^@/, ""))}` : "—"}</td>
            <td>${user.email_verified ? "Yes" : "No"}</td>
        </tr>
    `).join("");
}

async function loadProperties() {
    const response = await fetch("/api/admin/properties", {
        credentials: "same-origin"
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Could not load property listings.");
    }

    document.getElementById("admin-property-count").textContent =
        `${data.properties.length} listing${data.properties.length === 1 ? "" : "s"}`;

    propertiesBody.innerHTML = data.properties.map(property => `
        <tr>
            <td>
                <a href="property.html?id=${property.id}">${escapeHtml(property.title)}</a>
            </td>
            <td>${escapeHtml(property.owner_name)}<br>${escapeHtml(property.owner_email)}</td>
            <td>${escapeHtml(property.location)}</td>
            <td>${escapeHtml(property.status)}</td>
            <td>
                <button type="button" class="btn btn-outline admin-delete"
                    data-property-id="${property.id}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");
}

propertiesBody.addEventListener("click", async event => {
    const button = event.target.closest("[data-property-id]");

    if (!button) {
        return;
    }

    const propertyId = button.getAttribute("data-property-id");

    if (!window.confirm("Delete this listing and its images?")) {
        return;
    }

    button.disabled = true;

    try {
        const response = await fetch(`/api/admin/properties/${propertyId}`, {
            method: "DELETE",
            credentials: "same-origin"
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not delete the listing.");
        }

        showAdminMessage(data.message, "success");
        await loadProperties();
    } catch (error) {
        showAdminMessage(error.message);
        button.disabled = false;
    }
});

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const admin = await requireAdminSession();

        if (!admin) {
            return;
        }

        await Promise.all([loadUsers(), loadProperties()]);
    } catch (error) {
        showAdminMessage(error.message || "Could not load the admin dashboard.");
    }
});
