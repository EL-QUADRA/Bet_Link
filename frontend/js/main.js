// BetLink shared frontend logic

document.addEventListener("DOMContentLoaded", () => {
    const currentPage = window.location.pathname.split("/").pop() || "index.html";

    if (currentPage !== "index.html" && currentPage !== "") {
        document.body.classList.add("page-inner");
    }

    // The authentication page has its own layout.
    if (currentPage === "account.html") {
        return;
    }

    createNavbar();
    createFooter();
});

async function createNavbar() {
    const header = document.createElement("header");
    header.className = "site-header";
    header.innerHTML = `
        <nav class="navbar container">
            <a href="index.html" class="navbar-brand">
                <span class="brand-mark">B</span>
                <span>BetLink</span>
            </a>

            <div class="navbar-links" id="navbarLinks">
                <a href="index.html" class="navbar-link">Home</a>
                <a href="explore.html" class="navbar-link">Explore</a>
                <a href="index.html#about" class="navbar-link">About</a>
                <a href="post-property.html" class="navbar-link navbar-link-post" hidden>
                    Post Property
                </a>
            </div>

            <div class="navbar-actions" id="navbarActions">
                <a href="account.html" class="btn btn-outline navbar-login">
                    Login
                </a>
            </div>

            <button class="navbar-menu-toggle" id="navbarMenuToggle"
                type="button" aria-label="Toggle navigation" aria-expanded="false">
                <span></span>
                <span></span>
                <span></span>
            </button>
        </nav>
    `;

    document.body.prepend(header);

    updateNavbarActiveState();
    window.addEventListener("hashchange", updateNavbarActiveState);

    await updateNavbarAuthentication();
    setupMobileNavbar();
}

function updateNavbarActiveState() {
    const currentPage = window.location.pathname.split("/").pop() || "index.html";
    const isHomePage = currentPage === "index.html" || currentPage === "";
    const aboutSelected = isHomePage && window.location.hash === "#about";

    document.querySelectorAll(".navbar-link").forEach(link => {
        const href = link.getAttribute("href") || "";
        const linkPage = href.split("#")[0];
        const linkHash = href.includes("#") ? `#${href.split("#")[1]}` : "";
        let isActive = false;

        if (isHomePage) {
            if (aboutSelected) {
                isActive = linkHash === "#about";
            } else {
                isActive = linkPage === "index.html" && !linkHash;
            }
        } else {
            isActive = linkPage === currentPage;
        }

        link.classList.toggle("active", isActive);
    });
}

function createFooter() {
    const footer = document.getElementById("site-footer");

    if (!footer) {
        return;
    }

    footer.className = "site-footer";
    footer.innerHTML = `
        <div class="container footer-main">
            <div class="footer-brand">
                <a href="index.html" class="footer-logo">
                    <span class="footer-brand-mark">B</span>
                    BetLink
                </a>
                <p>
                    A simpler way to find rental homes and connect directly
                    with property owners.
                </p>
            </div>

            <div class="footer-column">
                <h3>Explore</h3>
                <a href="index.html">Home</a>
                <a href="explore.html">Properties</a>
                <a href="index.html#about">About BetLink</a>
            </div>

            <div class="footer-column">
                <h3>Get started</h3>
                <a href="account.html">Login / Sign Up</a>
                <a href="post-property.html">Post a Property</a>
            </div>

            <div class="footer-column">
                <h3>Contact</h3>
                <p>Find your next home with BetLink.</p>
                <a href="mailto:betlink.contact@gmail.com">Contact us</a>
            </div>
        </div>

        <div class="container footer-bottom">
            <p>© 2026 BetLink. All rights reserved.</p>
            <p>Designed to bring people and properties together.</p>
        </div>
    `;
}

async function updateNavbarAuthentication() {
    const actions = document.getElementById("navbarActions");

    try {
        const response = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {
            showLoggedOutNavbar(actions);
            return;
        }

        const data = await response.json();
        const user = data.user;

        if (!user) {
            showLoggedOutNavbar(actions);
            return;
        }

        showLoggedInNavbar(actions, user);

    } catch (error) {
        console.error("Could not check login status:", error);
        showLoggedOutNavbar(actions);
    }
}

function showLoggedOutNavbar(actions) {
    const postLink = document.querySelector(".navbar-link-post");

    if (postLink) {
        postLink.hidden = true;
    }

    actions.innerHTML = `
        <a href="account.html" class="btn btn-outline navbar-login">
            Login
        </a>
    `;
}

function showLoggedInNavbar(actions, user) {
    const postLink = document.querySelector(".navbar-link-post");

    if (postLink) {
        postLink.hidden = Boolean(user.isAdmin);
    }

    const accountHref = user.isAdmin ? "admin.html" : "account.html";
    const postButton = user.isAdmin
        ? `<a href="admin.html" class="btn btn-primary navbar-post">
            <span class="navbar-post-full">Admin</span>
            <span class="navbar-post-short">Admin</span>
        </a>`
        : `<a href="post-property.html" class="btn btn-primary navbar-post">
            <span class="navbar-post-full">Post Property</span>
            <span class="navbar-post-short">Post</span>
        </a>`;

    actions.innerHTML = `
        ${postButton}

        <div class="account-dropdown">
            <button class="account-dropdown-toggle" id="accountDropdownToggle"
                type="button" aria-expanded="false">
                <span class="account-avatar">U</span>
                <span class="account-name">Account</span>
                <span class="dropdown-arrow">▾</span>
            </button>

            <div class="account-dropdown-menu" id="accountDropdownMenu">
                <p class="dropdown-user-name"></p>
                <a href="${accountHref}">${user.isAdmin ? "Admin Dashboard" : "My Account"}</a>
                ${user.isAdmin ? "" : `<a href="account.html#listings">My Listings</a>`}
                <button type="button" id="logoutButton">Log Out</button>
            </div>
        </div>
    `;

    const name = user.full_name || "User";
    const firstLetter = name.charAt(0).toUpperCase();

    actions.querySelector(".dropdown-user-name").textContent = name;
    actions.querySelector(".account-avatar").textContent = firstLetter;
    actions.querySelector(".account-name").textContent = user.isAdmin
        ? "Admin"
        : name.split(" ")[0];

    const dropdownToggle = document.getElementById("accountDropdownToggle");
    const dropdownMenu = document.getElementById("accountDropdownMenu");

    dropdownToggle.addEventListener("click", () => {
        const isOpen = dropdownMenu.classList.toggle("show");
        dropdownToggle.setAttribute("aria-expanded", isOpen);
    });

    document.addEventListener("click", event => {
        if (!event.target.closest(".account-dropdown")) {
            dropdownMenu.classList.remove("show");
            dropdownToggle.setAttribute("aria-expanded", "false");
        }
    });

    document.getElementById("logoutButton").addEventListener("click", logoutUser);
}

async function logoutUser() {
    const logoutButton = document.getElementById("logoutButton");
    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
        const response = await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin"
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not log out.");
        }

        window.location.href = "index.html";

    } catch (error) {
        alert(error.message);
        logoutButton.disabled = false;
        logoutButton.textContent = "Log Out";
    }
}

function setupMobileNavbar() {
    const toggle = document.getElementById("navbarMenuToggle");
    const links = document.getElementById("navbarLinks");

    toggle.addEventListener("click", () => {
        const isOpen = links.classList.toggle("show");
        toggle.classList.toggle("active", isOpen);
        toggle.setAttribute("aria-expanded", isOpen);
    });

    links.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            links.classList.remove("show");
            toggle.classList.remove("active");
            toggle.setAttribute("aria-expanded", "false");
        });
    });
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
