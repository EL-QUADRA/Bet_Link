
/* ========================================
   BETLINK - AUTHENTICATION & ACCOUNT
======================================== */

const AUTH_API = "/api/auth";

let currentEmail = "";
let pendingPassword = "";

const authenticationView = document.getElementById("authentication-view");
const accountDashboard = document.getElementById("account-dashboard");

const loginSection = document.getElementById("login-section");
const signupSection = document.getElementById("signup-section");
const verificationSection = document.getElementById("verification-section");
const forgotPasswordSection = document.getElementById("forgot-password-section");
const resetPasswordSection = document.getElementById("reset-password-section");

const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");

const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const verificationForm = document.getElementById("verification-form");
const forgotPasswordForm = document.getElementById("forgot-password-form");
const resetPasswordForm = document.getElementById("reset-password-form");

const profileForm = document.getElementById("profile-form");
const passwordForm = document.getElementById("password-form");
const resendCodeButton = document.getElementById("resend-code");
const resendResetCodeButton = document.getElementById("resend-reset-code");


// ========================================
// GENERAL HELPERS
// ========================================

function showMessage(elementId, message, type = "error") {
    const element = document.getElementById(elementId);

    element.textContent = message;
    element.className = `auth-message alert alert-${type}`;
    element.hidden = false;
}

function hideMessage(elementId) {
    const element = document.getElementById(elementId);

    element.textContent = "";
    element.hidden = true;
}

function setButtonLoading(button, loading, originalText) {
    button.disabled = loading;
    button.textContent = loading ? "Please wait..." : originalText;
}

function getSignupPhone() {
    let digits = document.getElementById("signup-phone").value.replace(/\D/g, "");

    if (digits.startsWith("251")) {
        digits = digits.slice(3);
    }

    if (digits.startsWith("0")) {
        digits = digits.slice(1);
    }

    return `+251${digits}`;
}

async function sendAuthRequest(endpoint, data, method = "POST") {
    const options = {
        method,
        credentials: "same-origin",
        headers: {}
    };

    if (data !== undefined) {
        options.headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(data);
    }

    const response = await fetch(`${AUTH_API}/${endpoint}`, options);

    const result = await response.json();

    return {
        success: response.ok,
        status: response.status,
        data: result
    };
}


// ========================================
// AUTHENTICATION VIEW CONTROL
// ========================================

function showAuthForm(formName) {
    loginSection.hidden = formName !== "login";
    signupSection.hidden = formName !== "signup";
    verificationSection.hidden = true;
    forgotPasswordSection.hidden = formName !== "forgot";
    resetPasswordSection.hidden = formName !== "reset";

    loginTab.classList.toggle("active", formName === "login");
    signupTab.classList.toggle("active", formName === "signup");

    loginTab.setAttribute("aria-selected", formName === "login");
    signupTab.setAttribute("aria-selected", formName === "signup");

    hideMessage("login-message");
    hideMessage("signup-message");
    hideMessage("verification-message");
    hideMessage("forgot-password-message");
    hideMessage("reset-password-message");
}

async function ensureAuthenticatedSession() {
    try {
        const sessionResult = await sendAuthRequest("me", undefined, "GET");

        if (sessionResult.success && sessionResult.data.user) {
            return true;
        }

        if (!currentEmail || !pendingPassword) {
            return false;
        }

        const loginResult = await sendAuthRequest("login", {
            email: currentEmail,
            password: pendingPassword
        });

        return Boolean(loginResult.success && loginResult.data.emailVerified);

    } catch (error) {
        console.error("Session confirmation error:", error);
        return false;
    }
}

function showVerification(email, message, type = "info") {
    currentEmail = email;

    loginSection.hidden = true;
    signupSection.hidden = true;
    verificationSection.hidden = false;
    forgotPasswordSection.hidden = true;
    resetPasswordSection.hidden = true;

    hideMessage("login-message");
    hideMessage("signup-message");

    showMessage("verification-message", message, type);

    document.getElementById("verification-code").value = "";
}


// ========================================
// INITIAL SESSION CHECK
// ========================================

async function checkExistingSession() {
    try {
        const result = await sendAuthRequest("me", undefined, "GET");

        if (!result.success || !result.data.user) {
            authenticationView.hidden = false;
            accountDashboard.hidden = true;
            document.querySelector(".auth-card").classList.remove("dashboard-mode");
            return;
        }

        const user = result.data.user;

        if (user.isAdmin) {
            window.location.href = "admin.html";
            return;
        }

        if (!user.email_verified) {
            authenticationView.hidden = false;
            accountDashboard.hidden = true;

            showVerification(
                user.email,
                "Please verify your email address before managing your account.",
                "info"
            );

            return;
        }

        authenticationView.hidden = true;
        accountDashboard.hidden = false;
        document.querySelector(".auth-card").classList.add("dashboard-mode");

        displayUserProfile(user);
        setupAccountTabs();

        if (window.location.hash === "#listings") {
            showAccountTab("listings");
        } else {
            showAccountTab("profile");
        }

    } catch (error) {
        console.error("Session check error:", error);

        authenticationView.hidden = false;
        accountDashboard.hidden = true;
    }
}


// ========================================
// DISPLAY USER PROFILE
// ========================================

function displayUserProfile(user) {
    const name = user.full_name || "User";

    document.getElementById("profile-display-name").textContent = name;
    document.getElementById("profile-display-email").textContent = user.email;

    document.getElementById("profile-avatar").textContent =
        name.charAt(0).toUpperCase();

    document.getElementById("profile-name").value = user.full_name || "";
    document.getElementById("profile-email").value = user.email || "";
    document.getElementById("profile-phone").value = user.phone || "";
    document.getElementById("profile-telegram").value =
        user.telegram_username
            ? `@${String(user.telegram_username).replace(/^@/, "")}`
            : "";

    const verificationStatus = document.getElementById(
        "account-verification-status"
    );

    verificationStatus.innerHTML = `
        <span class="status-dot"></span>
        <span>Email verified</span>
    `;
}


// ========================================
// LOGIN AND SIGNUP NAVIGATION
// ========================================

loginTab.addEventListener("click", () => showAuthForm("login"));
signupTab.addEventListener("click", () => showAuthForm("signup"));

document.getElementById("show-signup").addEventListener("click", () => {
    showAuthForm("signup");
});

document.getElementById("show-login").addEventListener("click", () => {
    showAuthForm("login");
});

document.getElementById("show-forgot-password").addEventListener("click", () => {
    const loginEmail = document.getElementById("login-email").value.trim();
    document.getElementById("forgot-email").value = loginEmail;
    showAuthForm("forgot");
});

document.getElementById("forgot-back-login").addEventListener("click", () => {
    showAuthForm("login");
});

document.getElementById("reset-back-login").addEventListener("click", () => {
    showAuthForm("login");
});


// ========================================
// PASSWORD VISIBILITY
// ========================================

document.querySelectorAll("[data-password-toggle]").forEach(button => {
    button.addEventListener("click", () => {
        const inputId = button.dataset.passwordToggle;
        const passwordInput = document.getElementById(inputId);

        if (passwordInput.type === "password") {
            passwordInput.type = "text";
            button.textContent = "Hide";
            button.setAttribute("aria-label", "Hide password");
        } else {
            passwordInput.type = "password";
            button.textContent = "Show";
            button.setAttribute("aria-label", "Show password");
        }
    });
});


// ========================================
// USER REGISTRATION
// ========================================

signupForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = signupForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;

    const fullName = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const phone = getSignupPhone();
    const telegram = document.getElementById("signup-telegram").value.trim();

    const password = document.getElementById("signup-password").value;
    const confirmPassword = document.getElementById("signup-confirm-password").value;

    hideMessage("signup-message");

    if (password !== confirmPassword) {
        showMessage("signup-message", "Your passwords do not match.");
        return;
    }

    if (password.length < 8) {
        showMessage("signup-message", "Your password must contain at least 8 characters.");
        return;
    }

    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("register", {
            full_name: fullName,
            email,
            phone,
            telegram_username: telegram,
            password
        });

        if (!result.success) {
            showMessage("signup-message", result.data.message || "Registration failed.");
            return;
        }

        currentEmail = email;
        pendingPassword = password;

        // Registration does not create a session. Log in now so verification
        // can finish with an authenticated session, without leaving this page.
        try {
            await sendAuthRequest("login", {
                email,
                password
            });
        } catch (loginError) {
            console.error("Post-registration login error:", loginError);
        }

        showVerification(
            email,
            result.data.message || "Your account has been created. Please verify your email.",
            "success"
        );

        if (result.data.emailSent === false) {
            showMessage(
                "verification-message",
                "Your account was created, but the email could not be sent. Please use Resend Code.",
                "info"
            );
        }

        signupForm.reset();

    } catch (error) {
        console.error("Registration error:", error);
        showMessage("signup-message", "Unable to connect to the server. Please try again.");

    } finally {
        setButtonLoading(button, false, originalText);
    }
});


// ========================================
// USER LOGIN
// ========================================

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = loginForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    hideMessage("login-message");

    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("login", {
            email,
            password
        });

        if (!result.success) {
            showMessage("login-message", result.data.message || "Login failed.");
            return;
        }

        currentEmail = email;
        pendingPassword = password;

        if (result.data.isAdmin) {
            window.location.href = "admin.html";
            return;
        }

        if (!result.data.emailVerified) {
            showVerification(
                email,
                "Your email address has not been verified yet. Please enter your verification code or request a new one.",
                "info"
            );
            return;
        }

        window.location.href = "index.html";

    } catch (error) {
        console.error("Login error:", error);
        showMessage("login-message", "Unable to connect to the server. Please try again.");

    } finally {
        setButtonLoading(button, false, originalText);
    }
});


// ========================================
// EMAIL VERIFICATION
// ========================================

verificationForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = verificationForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;

    const otp = document.getElementById("verification-code").value.trim();

    if (!/^\d{6}$/.test(otp)) {
        showMessage("verification-message", "Please enter a valid six-digit verification code.");
        return;
    }

    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("verify-email", {
            email: currentEmail,
            otp
        });

        if (!result.success) {
            const attemptsRemaining = result.data.attemptsRemaining;
            const message = result.data.message || "Email verification failed.";

            showMessage(
                "verification-message",
                Number.isInteger(attemptsRemaining)
                    ? `${message} ${attemptsRemaining} attempt${attemptsRemaining === 1 ? "" : "s"} remaining.`
                    : message
            );
            return;
        }

        const sessionReady = await ensureAuthenticatedSession();

        if (!sessionReady) {
            showMessage(
                "verification-message",
                "Your email was verified, but we could not start your session. Please log in.",
                "info"
            );
            showAuthForm("login");
            document.getElementById("login-email").value = currentEmail;
            return;
        }

        pendingPassword = "";
        window.location.href = "index.html";

    } catch (error) {
        console.error("Email verification error:", error);
        showMessage("verification-message", "Unable to connect to the server. Please try again.");

    } finally {
        setButtonLoading(button, false, originalText);
    }
});


// ========================================
// RESEND VERIFICATION CODE
// ========================================

resendCodeButton.addEventListener("click", async () => {
    const originalText = resendCodeButton.textContent;

    resendCodeButton.disabled = true;
    resendCodeButton.textContent = "Sending...";

    try {
        const result = await sendAuthRequest("resend-verification", {
            email: currentEmail
        });

        if (!result.success) {
            const retrySeconds = result.data.retryAfterSeconds;

            let message = result.data.message || "Could not resend the code.";

            if (retrySeconds) {
                message += ` Please wait ${retrySeconds} seconds.`;
            }

            showMessage("verification-message", message);
            return;
        }

        showMessage("verification-message", result.data.message, "success");

    } catch (error) {
        console.error("Resend verification error:", error);
        showMessage("verification-message", "Unable to connect to the server. Please try again.");

    } finally {
        resendCodeButton.disabled = false;
        resendCodeButton.textContent = originalText;
    }
});


// ========================================
// FORGOT PASSWORD
// ========================================

forgotPasswordForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = forgotPasswordForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;
    const email = document.getElementById("forgot-email").value.trim();

    hideMessage("forgot-password-message");
    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("forgot-password", { email });

        if (!result.success) {
            const retrySeconds = result.data.retryAfterSeconds;
            let message = result.data.message || "Could not send a reset code.";

            if (retrySeconds) {
                message += ` Please wait ${retrySeconds} seconds.`;
            }

            showMessage("forgot-password-message", message);
            return;
        }

        currentEmail = email;
        showAuthForm("reset");
        showMessage(
            "reset-password-message",
            result.data.message || "If an account exists for that email, a reset code has been sent.",
            "success"
        );
        document.getElementById("reset-code").value = "";
        document.getElementById("reset-password").value = "";
        document.getElementById("reset-confirm-password").value = "";
    } catch (error) {
        console.error("Forgot password error:", error);
        showMessage("forgot-password-message", "Unable to connect to the server. Please try again.");
    } finally {
        setButtonLoading(button, false, originalText);
    }
});

resetPasswordForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = resetPasswordForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;
    const otp = document.getElementById("reset-code").value.trim();
    const newPassword = document.getElementById("reset-password").value;
    const confirmPassword = document.getElementById("reset-confirm-password").value;

    hideMessage("reset-password-message");

    if (!/^\d{6}$/.test(otp)) {
        showMessage("reset-password-message", "Please enter a valid six-digit reset code.");
        return;
    }

    if (newPassword.length < 8) {
        showMessage("reset-password-message", "Your password must contain at least 8 characters.");
        return;
    }

    if (newPassword !== confirmPassword) {
        showMessage("reset-password-message", "Your passwords do not match.");
        return;
    }

    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("reset-password", {
            email: currentEmail,
            otp,
            new_password: newPassword,
            confirm_password: confirmPassword
        });

        if (!result.success) {
            const attemptsRemaining = result.data.attemptsRemaining;
            const message = result.data.message || "Password reset failed.";

            showMessage(
                "reset-password-message",
                Number.isInteger(attemptsRemaining)
                    ? `${message} ${attemptsRemaining} attempt${attemptsRemaining === 1 ? "" : "s"} remaining.`
                    : message
            );
            return;
        }

        showAuthForm("login");
        document.getElementById("login-email").value = currentEmail;
        showMessage(
            "login-message",
            result.data.message || "Your password has been reset successfully. Please log in.",
            "success"
        );
    } catch (error) {
        console.error("Reset password error:", error);
        showMessage("reset-password-message", "Unable to connect to the server. Please try again.");
    } finally {
        setButtonLoading(button, false, originalText);
    }
});

resendResetCodeButton.addEventListener("click", async () => {
    const originalText = resendResetCodeButton.textContent;

    resendResetCodeButton.disabled = true;
    resendResetCodeButton.textContent = "Sending...";

    try {
        const result = await sendAuthRequest("resend-reset-code", {
            email: currentEmail
        });

        if (!result.success) {
            const retrySeconds = result.data.retryAfterSeconds;
            let message = result.data.message || "Could not resend the reset code.";

            if (retrySeconds) {
                message += ` Please wait ${retrySeconds} seconds.`;
            }

            showMessage("reset-password-message", message);
            return;
        }

        showMessage("reset-password-message", result.data.message, "success");
    } catch (error) {
        console.error("Resend reset code error:", error);
        showMessage("reset-password-message", "Unable to connect to the server. Please try again.");
    } finally {
        resendResetCodeButton.disabled = false;
        resendResetCodeButton.textContent = originalText;
    }
});


// ========================================
// UPDATE PROFILE
// ========================================

profileForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = profileForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;

    const fullName = document.getElementById("profile-name").value.trim();
    const phone = document.getElementById("profile-phone").value.trim();
    const telegram = document.getElementById("profile-telegram").value.trim();

    setButtonLoading(button, true, originalText);
    hideMessage("account-message");

    try {
        const result = await sendAuthRequest("profile", {
            full_name: fullName,
            phone,
            telegram_username: telegram
        }, "PUT");

        if (!result.success) {
            showMessage("account-message", result.data.message || "Could not update your profile.");
            return;
        }

        showMessage("account-message", result.data.message || "Profile updated successfully.", "success");

        await checkExistingSession();

    } catch (error) {
        console.error("Profile update error:", error);
        showMessage("account-message", "Unable to connect to the server. Please try again.");

    } finally {
        setButtonLoading(button, false, originalText);
    }
});


// ========================================
// CHANGE PASSWORD
// ========================================

passwordForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = passwordForm.querySelector('button[type="submit"]');
    const originalText = button.textContent;

    const currentPassword = document.getElementById("current-password").value;
    const newPassword = document.getElementById("new-password").value;
    const confirmPassword = document.getElementById("confirm-new-password").value;

    hideMessage("account-message");

    if (newPassword.length < 8) {
        showMessage("account-message", "Your new password must contain at least 8 characters.");
        return;
    }

    if (newPassword !== confirmPassword) {
        showMessage("account-message", "Your new passwords do not match.");
        return;
    }

    setButtonLoading(button, true, originalText);

    try {
        const result = await sendAuthRequest("change-password", {
            current_password: currentPassword,
            new_password: newPassword,
            confirm_password: confirmPassword
        }, "PUT");

        if (!result.success) {
            showMessage("account-message", result.data.message || "Could not change your password.");
            return;
        }

        window.location.href = "index.html";

    } catch (error) {
        console.error("Password change error:", error);
        showMessage("account-message", "Unable to connect to the server. Please try again.");

    } finally {
        setButtonLoading(button, false, originalText);
    }
});


// ========================================
// DELETE ACCOUNT
// ========================================

const deleteAccountModal = document.getElementById("delete-account-modal");
const deleteAccountForm = document.getElementById("delete-account-form");
const openDeleteAccountButton = document.getElementById("open-delete-account");
const cancelDeleteAccountButton = document.getElementById("cancel-delete-account");
const confirmDeleteAccountButton = document.getElementById("confirm-delete-account");
const deleteAccountPasswordInput = document.getElementById("delete-account-password");

let deleteAccountInProgress = false;
let deleteAccountSucceeded = false;

function openDeleteAccountModal() {
    hideMessage("delete-account-message");
    hideMessage("account-message");
    deleteAccountForm.reset();
    deleteAccountPasswordInput.type = "password";
    deleteAccountModal.hidden = false;
    document.body.classList.add("delete-account-modal-open");
    deleteAccountPasswordInput.focus();
}

function closeDeleteAccountModal() {
    if (deleteAccountInProgress) {
        return;
    }

    deleteAccountModal.hidden = true;
    document.body.classList.remove("delete-account-modal-open");
    deleteAccountForm.reset();
    hideMessage("delete-account-message");
    openDeleteAccountButton.focus();
}

openDeleteAccountButton.addEventListener("click", openDeleteAccountModal);
cancelDeleteAccountButton.addEventListener("click", closeDeleteAccountModal);

deleteAccountModal.addEventListener("click", event => {
    if (event.target === deleteAccountModal) {
        closeDeleteAccountModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !deleteAccountModal.hidden) {
        closeDeleteAccountModal();
    }
});

deleteAccountForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (deleteAccountInProgress) {
        return;
    }

    const currentPassword = deleteAccountPasswordInput.value;

    hideMessage("delete-account-message");

    if (!currentPassword) {
        showMessage("delete-account-message", "Please enter your current password to delete your account.");
        return;
    }

    deleteAccountInProgress = true;
    confirmDeleteAccountButton.disabled = true;
    cancelDeleteAccountButton.disabled = true;
    openDeleteAccountButton.disabled = true;
    confirmDeleteAccountButton.textContent = "Deleting...";

    try {
        const result = await sendAuthRequest("account", {
            current_password: currentPassword
        }, "DELETE");

        if (!result.success) {
            const fallbackMessage = result.status === 401
                ? "Your session has expired. Please log in again."
                : "Could not delete your account.";

            showMessage(
                "delete-account-message",
                result.data.message || fallbackMessage
            );
            return;
        }

        currentEmail = "";
        pendingPassword = "";
        deleteAccountSucceeded = true;
        window.location.replace("index.html");
        return;

    } catch (error) {
        console.error("Account deletion error:", error);
        showMessage("delete-account-message", "Unable to connect to the server. Please try again.");

    } finally {
        if (!deleteAccountSucceeded) {
            deleteAccountInProgress = false;
            confirmDeleteAccountButton.disabled = false;
            cancelDeleteAccountButton.disabled = false;
            openDeleteAccountButton.disabled = false;
            confirmDeleteAccountButton.textContent = "Permanently Delete Account";
        }
    }
});


// ========================================
// LOG OUT
// ========================================

document.getElementById("account-logout").addEventListener("click", async () => {
    const button = document.getElementById("account-logout");

    button.disabled = true;
    button.textContent = "Logging out...";

    try {
        const result = await sendAuthRequest("logout");

        if (!result.success) {
            throw new Error(result.data.message || "Could not log out.");
        }

        window.location.href = "index.html";

    } catch (error) {
        console.error("Logout error:", error);
        showMessage("account-message", error.message);

        button.disabled = false;
        button.textContent = "Log Out";
    }
});


// ========================================
// START THE PAGE
// ========================================

function setupAccountTabs() {
    const profileTab = document.getElementById("profile-tab");
    const listingsTab = document.getElementById("listings-tab");

    if (!profileTab || profileTab.dataset.bound === "true") {
        return;
    }

    profileTab.dataset.bound = "true";
    listingsTab.dataset.bound = "true";

    profileTab.addEventListener("click", () => showAccountTab("profile"));
    listingsTab.addEventListener("click", () => showAccountTab("listings"));
    document.getElementById("retry-listings").addEventListener("click", loadMyListings);
}

function showAccountTab(tabName) {
    const profileView = document.getElementById("profile-view");
    const listingsView = document.getElementById("listings-view");
    const profileTab = document.getElementById("profile-tab");
    const listingsTab = document.getElementById("listings-tab");

    const showingListings = tabName === "listings";

    profileView.hidden = showingListings;
    listingsView.hidden = !showingListings;
    profileTab.classList.toggle("active", !showingListings);
    listingsTab.classList.toggle("active", showingListings);

    if (showingListings) {
        window.history.replaceState({}, "", "account.html#listings");
        loadMyListings();
    } else {
        window.history.replaceState({}, "", "account.html");
    }
}

async function loadMyListings() {
    const loading = document.getElementById("listings-loading");
    const empty = document.getElementById("listings-empty");
    const errorState = document.getElementById("listings-error");
    const grid = document.getElementById("listings-grid");

    loading.hidden = false;
    empty.hidden = true;
    errorState.hidden = true;
    grid.innerHTML = "";

    try {
        const response = await fetch("/api/properties/my-listings", {
            method: "GET",
            credentials: "same-origin"
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not load your listings.");
        }

        const properties = data.properties || [];
        loading.hidden = true;

        document.getElementById("listings-count").textContent =
            properties.length === 1
                ? "1 property in your account"
                : `${properties.length} properties in your account`;

        if (properties.length === 0) {
            empty.hidden = false;
            return;
        }

        grid.innerHTML = properties.map(createListingCard).join("");
        bindListingActions();

    } catch (error) {
        console.error("My listings error:", error);
        loading.hidden = true;
        errorState.hidden = false;
        showMessage("account-message", error.message);
    }
}

function createListingCard(property) {
    const price = Number(property.monthly_price).toLocaleString("en-ET");
    const title = escapeAccountText(property.title);
    const location = escapeAccountText(property.location);
    const propertyType = escapeAccountText(property.property_type);
    const status = property.status === "rented" ? "rented" : "available";
    const image = property.cover_image
        ? `<img src="${escapeAccountText(property.cover_image)}" alt="${title}">`
        : "";

    const viewLink = status === "available"
        ? `<a class="btn btn-outline" href="property.html?id=${encodeURIComponent(property.id)}">View</a>`
        : "";

    const statusButton = status === "available"
        ? `<button type="button" class="btn btn-outline" data-status-id="${property.id}" data-next-status="rented">Mark as rented</button>`
        : `<button type="button" class="btn btn-outline" data-status-id="${property.id}" data-next-status="available">Mark as available</button>`;

    return `
        <article class="listing-card">
            <div class="listing-card-image">${image}</div>
            <div>
                <h4>${title}</h4>
                <p class="listing-meta">
                    ETB ${price} / month · ${location} · ${propertyType}
                    · <span class="listing-status-${status}">${status}</span>
                </p>
                <div class="listing-actions">
                    ${viewLink}
                    <a class="btn btn-outline" href="post-property.html?id=${encodeURIComponent(property.id)}">Edit</a>
                    ${statusButton}
                    <button type="button" class="btn btn-outline" data-delete-id="${property.id}">Delete</button>
                </div>
            </div>
        </article>
    `;
}

function bindListingActions() {
    document.querySelectorAll("[data-status-id]").forEach(button => {
        button.addEventListener("click", () => {
            updateListingStatus(Number(button.dataset.statusId), button.dataset.nextStatus);
        });
    });

    document.querySelectorAll("[data-delete-id]").forEach(button => {
        button.addEventListener("click", () => {
            deleteListing(Number(button.dataset.deleteId));
        });
    });
}

async function updateListingStatus(propertyId, status) {
    try {
        const response = await fetch(`/api/properties/${propertyId}/status`, {
            method: "PATCH",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ status })
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not update listing status.");
        }

        showMessage("account-message", data.message, "success");
        await loadMyListings();

    } catch (error) {
        showMessage("account-message", error.message);
    }
}

async function deleteListing(propertyId) {
    if (!window.confirm("Delete this property and all of its images? This cannot be undone.")) {
        return;
    }

    try {
        const response = await fetch(`/api/properties/${propertyId}`, {
            method: "DELETE",
            credentials: "same-origin"
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not delete the property.");
        }

        showMessage("account-message", data.message, "success");
        await loadMyListings();

    } catch (error) {
        showMessage("account-message", error.message);
    }
}

function escapeAccountText(value) {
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

document.addEventListener("DOMContentLoaded", () => {
    checkExistingSession();
});
