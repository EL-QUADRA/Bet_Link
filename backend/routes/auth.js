
const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pool = require("../config/database");
const { sendEmail } = require("../config/email");

const requireAuth = require("../middleware/auth");
const requireVerifiedEmail = requireAuth.requireVerifiedEmail;
const {
    isValidPhone,
    normalizePhone,
    normalizeTelegram,
    isValidTelegram,
    telegramStorageValue,
    telegramLookupValue
} = require("../utils/contacts");

function isAdminLogin(email, password) {
    const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    return Boolean(
        adminEmail &&
        adminPasswordHash &&
        email === adminEmail &&
        password
    );
}

async function findPhoneOwner(phone, excludeUserId = null) {
    const normalizedPhone = normalizePhone(phone);
    const localPhone = normalizedPhone.startsWith("+251")
        ? `0${normalizedPhone.slice(4)}`
        : normalizedPhone;

    const [rows] = await pool.execute(
        `SELECT id
         FROM users
         WHERE (phone = ? OR phone = ? OR REPLACE(phone, ' ', '') = ?)
           AND (? IS NULL OR id <> ?)
         LIMIT 1`,
        [normalizedPhone, localPhone, normalizedPhone, excludeUserId, excludeUserId]
    );

    return rows[0] || null;
}

async function findTelegramOwner(telegram, excludeUserId = null) {
    const lookup = telegramLookupValue(telegram);

    if (!lookup) {
        return null;
    }

    const [rows] = await pool.execute(
        `SELECT id
         FROM users
         WHERE telegram_username IS NOT NULL
           AND LOWER(REPLACE(telegram_username, '@', '')) = ?
           AND (? IS NULL OR id <> ?)
         LIMIT 1`,
        [lookup, excludeUserId, excludeUserId]
    );

    return rows[0] || null;
}

const router = express.Router();

// ==========================================
// GENERATE AND SEND EMAIL VERIFICATION CODE
// ==========================================

async function createAndSendVerificationCode(userId, email) {
    const otp = crypto.randomInt(100000, 1000000).toString();

    // Hash the code before storing it in the database
    const otpHash = crypto
        .createHmac("sha256", process.env.SESSION_SECRET)
        .update(otp)
        .digest("hex");

    // Store the hashed code with a five-minute expiry
    await pool.execute(
        `INSERT INTO email_verification_otps
            (user_id, otp_hash, expires_at, attempts, created_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE), 0, NOW())
         ON DUPLICATE KEY UPDATE
            otp_hash = VALUES(otp_hash),
            expires_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE),
            attempts = 0,
            created_at = NOW()`,
        [userId, otpHash]
    );

    // Send the actual code to the user's email
    const subject = "Verify your BetLink email";

    const text = `Welcome to BetLink!

Your email verification code is: ${otp}

This code expires in 5 minutes.

If you did not create a BetLink account, you can ignore this email.`;

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
            <h2 style="color: #173F35;">Welcome to BetLink!</h2>
            <p>Use the verification code below to verify your email address.</p>
            <h1 style="letter-spacing: 8px; color: #173F35;">${otp}</h1>
            <p>This code expires in <strong>5 minutes</strong>.</p>
            <p>If you did not create a BetLink account, you can ignore this email.</p>
        </div>
    `;

    return await sendEmail(email, subject, text, html);
}

function hashOtp(otp) {
    return crypto
        .createHmac("sha256", process.env.SESSION_SECRET)
        .update(otp)
        .digest("hex");
}

async function createAndSendPasswordResetCode(userId, email) {
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(otp);

    await pool.execute(
        `INSERT INTO password_reset_otps
            (user_id, otp_hash, expires_at, attempts, created_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE), 0, NOW())
         ON DUPLICATE KEY UPDATE
            otp_hash = VALUES(otp_hash),
            expires_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE),
            attempts = 0,
            created_at = NOW()`,
        [userId, otpHash]
    );

    const subject = "Reset your BetLink password";

    const text = `You requested a BetLink password reset.

Your password reset code is: ${otp}

This code expires in 5 minutes.

If you did not request a password reset, you can ignore this email.`;

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
            <h2 style="color: #173F35;">Reset your BetLink password</h2>
            <p>Use the code below to reset your password.</p>
            <h1 style="letter-spacing: 8px; color: #173F35;">${otp}</h1>
            <p>This code expires in <strong>5 minutes</strong>.</p>
            <p>If you did not request a password reset, you can ignore this email.</p>
        </div>
    `;

    return await sendEmail(email, subject, text, html);
}

async function getPasswordResetCooldown(userId) {
    const [previousCodes] = await pool.execute(
        `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS seconds_since_created
         FROM password_reset_otps
         WHERE user_id = ?`,
        [userId]
    );

    if (previousCodes.length === 0) {
        return 0;
    }

    const secondsPassed = Number(previousCodes[0].seconds_since_created);
    return secondsPassed < 60 ? 60 - secondsPassed : 0;
}

// ==========================================
// USER REGISTRATION
// ==========================================

router.post("/register", async (req, res) => {
    try {
        const {
            full_name,
            email,
            phone,
            telegram_username,
            password
        } = req.body;

        if (!full_name || !email || !phone || !password) {
            return res.status(400).json({
                message: "Please fill in all required fields."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const normalizedPhone = normalizePhone(phone);
        const cleanedTelegram = normalizeTelegram(telegram_username);

        if (normalizedEmail === String(process.env.ADMIN_EMAIL || "").trim().toLowerCase()) {
            return res.status(409).json({
                message: "An account with this email already exists."
            });
        }

        if (!isValidPhone(phone)) {
            return res.status(400).json({
                message: "Phone number must start with +251, followed by 9 or 7, then 8 digits."
            });
        }

        if (cleanedTelegram && !isValidTelegram(cleanedTelegram)) {
            return res.status(400).json({
                message: "Telegram username must start with @ and contain 5 to 20 letters, numbers, or underscores."
            });
        }

        const [existingUsers] = await pool.execute(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                message: "An account with this email already exists."
            });
        }

        if (await findPhoneOwner(normalizedPhone)) {
            return res.status(409).json({
                message: "An account exists with this number."
            });
        }

        if (cleanedTelegram && await findTelegramOwner(cleanedTelegram)) {
            return res.status(409).json({
                message: "An account exists with this telegram username."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await pool.execute(
            `INSERT INTO users
                (full_name, email, phone, telegram_username, password_hash)
             VALUES (?, ?, ?, ?, ?)`,
            [
                full_name.trim(),
                normalizedEmail,
                normalizedPhone,
                telegramStorageValue(cleanedTelegram),
                passwordHash
            ]
        );

        const userId = result.insertId;

        // Send verification code after successfully creating the account
        try {
            await createAndSendVerificationCode(userId, normalizedEmail);

            return res.status(201).json({
                message: "Account created. A verification code has been sent to your email.",
                userId: userId,
                emailVerificationRequired: true
            });

        } catch (emailError) {
            console.error("Verification email error:", emailError.message);

            return res.status(201).json({
                message: "Account created, but the verification email could not be sent. You can request another code.",
                userId: userId,
                emailVerificationRequired: true,
                emailSent: false
            });
        }

    } catch (error) {
        console.error("Registration error:", error.message);

        res.status(500).json({
            message: "Something went wrong during registration."
        });
    }
});

// ==========================================
// VERIFY EMAIL ADDRESS
// ==========================================

router.post("/verify-email", async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                message: "Email and verification code are required."
            });
        }

        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                message: "Please enter a valid six-digit code."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find the account
        const [users] = await pool.execute(
            "SELECT id, email_verified FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "Account not found."
            });
        }

        const user = users[0];

        if (user.email_verified) {
            return res.json({
                message: "Your email is already verified."
            });
        }

        // Retrieve the stored verification code
        const [codes] = await pool.execute(
            `SELECT otp_hash, expires_at, attempts,
                    (expires_at > NOW()) AS is_valid
             FROM email_verification_otps
             WHERE user_id = ?`,
            [user.id]
        );

        if (codes.length === 0) {
            return res.status(400).json({
                message: "No active verification code. Please request a new one."
            });
        }

        const codeRecord = codes[0];

        // Check expiration
        if (!codeRecord.is_valid) {
            await pool.execute(
                "DELETE FROM email_verification_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(400).json({
                message: "Your verification code has expired. Please request a new one."
            });
        }

        // Check maximum incorrect attempts
        if (codeRecord.attempts >= 5) {
            await pool.execute(
                "DELETE FROM email_verification_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(429).json({
                message: "Too many incorrect attempts. Please request a new code."
            });
        }

        // Hash the submitted code for comparison
        const submittedHash = crypto
            .createHmac("sha256", process.env.SESSION_SECRET)
            .update(otp)
            .digest("hex");

        const storedBuffer = Buffer.from(codeRecord.otp_hash, "hex");
        const submittedBuffer = Buffer.from(submittedHash, "hex");

        const codeMatches =
            storedBuffer.length === submittedBuffer.length &&
            crypto.timingSafeEqual(storedBuffer, submittedBuffer);

        if (!codeMatches) {
            const newAttempts = codeRecord.attempts + 1;

            await pool.execute(
                "UPDATE email_verification_otps SET attempts = ? WHERE user_id = ?",
                [newAttempts, user.id]
            );

            if (newAttempts >= 5) {
                await pool.execute(
                    "DELETE FROM email_verification_otps WHERE user_id = ?",
                    [user.id]
                );

                return res.status(429).json({
                    message: "Too many incorrect attempts. Please request a new code."
                });
            }

            return res.status(400).json({
                message: "Incorrect verification code.",
                attemptsRemaining: 5 - newAttempts
            });
        }

        // Mark the email as verified
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            await connection.execute(
                "UPDATE users SET email_verified = 1 WHERE id = ?",
                [user.id]
            );

            // Delete the code so it cannot be reused
            await connection.execute(
                "DELETE FROM email_verification_otps WHERE user_id = ?",
                [user.id]
            );

            await connection.commit();

        } catch (transactionError) {
            await connection.rollback();
            throw transactionError;

        } finally {
            connection.release();
        }

        res.json({
            message: "Your email has been verified successfully!",
            emailVerified: true
        });

    } catch (error) {
        console.error("Email verification error:", error.message);

        res.status(500).json({
            message: "Something went wrong during email verification."
        });
    }
});

// ==========================================
// RESEND VERIFICATION CODE
// ==========================================

router.post("/resend-verification", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email address is required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find the account
        const [users] = await pool.execute(
            "SELECT id, email_verified FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "Account not found."
            });
        }

        const user = users[0];

        if (user.email_verified) {
            return res.status(400).json({
                message: "Your email is already verified."
            });
        }

        // Check when the previous code was sent
        const [previousCodes] = await pool.execute(
            `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS seconds_since_created
             FROM email_verification_otps
             WHERE user_id = ?`,
            [user.id]
        );

        if (previousCodes.length > 0) {
            const secondsPassed = Number(
                previousCodes[0].seconds_since_created
            );

            if (secondsPassed < 60) {
                return res.status(429).json({
                    message: "Please wait before requesting another code.",
                    retryAfterSeconds: 60 - secondsPassed
                });
            }
        }

        // Generate and send a fresh code
        try {
            await createAndSendVerificationCode(
                user.id,
                normalizedEmail
            );

            return res.json({
                message: "A new verification code has been sent to your email."
            });

        } catch (emailError) {
            console.error("Resend email error:", emailError.message);

            // Remove the unsent code so the user can try again
            await pool.execute(
                "DELETE FROM email_verification_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(500).json({
                message: "Could not send the verification email. Please try again."
            });
        }

    } catch (error) {
        console.error("Resend verification error:", error.message);

        res.status(500).json({
            message: "Something went wrong while requesting a new code."
        });
    }
});

// ==========================================
// FORGOT PASSWORD
// ==========================================

router.post("/forgot-password", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email address is required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const genericMessage = "If an account exists for that email, a reset code has been sent.";

        if (normalizedEmail === String(process.env.ADMIN_EMAIL || "").trim().toLowerCase()) {
            return res.json({ message: genericMessage });
        }

        const [users] = await pool.execute(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.json({ message: genericMessage });
        }

        const user = users[0];
        const retryAfterSeconds = await getPasswordResetCooldown(user.id);

        if (retryAfterSeconds > 0) {
            return res.status(429).json({
                message: "Please wait before requesting another code.",
                retryAfterSeconds
            });
        }

        try {
            await createAndSendPasswordResetCode(user.id, normalizedEmail);
            return res.json({ message: genericMessage });
        } catch (emailError) {
            console.error("Password reset email error:", emailError.message);

            await pool.execute(
                "DELETE FROM password_reset_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(500).json({
                message: "Could not send the password reset email. Please try again."
            });
        }
    } catch (error) {
        console.error("Forgot password error:", error.message);
        res.status(500).json({
            message: "Something went wrong while requesting a password reset."
        });
    }
});

// ==========================================
// RESEND PASSWORD RESET CODE
// ==========================================

router.post("/resend-reset-code", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email address is required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const genericMessage = "If an account exists for that email, a new reset code has been sent.";

        if (normalizedEmail === String(process.env.ADMIN_EMAIL || "").trim().toLowerCase()) {
            return res.json({ message: genericMessage });
        }

        const [users] = await pool.execute(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.json({ message: genericMessage });
        }

        const user = users[0];
        const retryAfterSeconds = await getPasswordResetCooldown(user.id);

        if (retryAfterSeconds > 0) {
            return res.status(429).json({
                message: "Please wait before requesting another code.",
                retryAfterSeconds
            });
        }

        try {
            await createAndSendPasswordResetCode(user.id, normalizedEmail);
            return res.json({
                message: "A new password reset code has been sent to your email."
            });
        } catch (emailError) {
            console.error("Resend password reset email error:", emailError.message);

            await pool.execute(
                "DELETE FROM password_reset_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(500).json({
                message: "Could not send the password reset email. Please try again."
            });
        }
    } catch (error) {
        console.error("Resend password reset error:", error.message);
        res.status(500).json({
            message: "Something went wrong while requesting a new reset code."
        });
    }
});

// ==========================================
// RESET PASSWORD
// ==========================================

router.post("/reset-password", async (req, res) => {
    try {
        const { email, otp, new_password: newPassword, confirm_password: confirmPassword } = req.body;

        if (!email || !otp || !newPassword || !confirmPassword) {
            return res.status(400).json({
                message: "Email, reset code, and new password are required."
            });
        }

        if (!/^\d{6}$/.test(String(otp).trim())) {
            return res.status(400).json({
                message: "Please enter a valid six-digit reset code."
            });
        }

        if (String(newPassword).length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                message: "The new password and confirmation do not match."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const [users] = await pool.execute(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(400).json({
                message: "Invalid reset code."
            });
        }

        const user = users[0];
        const [codes] = await pool.execute(
            `SELECT
                otp_hash,
                attempts,
                expires_at > NOW() AS is_valid
             FROM password_reset_otps
             WHERE user_id = ?`,
            [user.id]
        );

        if (codes.length === 0) {
            return res.status(400).json({
                message: "No active reset code. Please request a new one."
            });
        }

        const codeRecord = codes[0];

        if (!codeRecord.is_valid) {
            await pool.execute(
                "DELETE FROM password_reset_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(400).json({
                message: "Your reset code has expired. Please request a new one."
            });
        }

        if (codeRecord.attempts >= 5) {
            await pool.execute(
                "DELETE FROM password_reset_otps WHERE user_id = ?",
                [user.id]
            );

            return res.status(429).json({
                message: "Too many incorrect attempts. Please request a new code."
            });
        }

        const submittedHash = hashOtp(String(otp).trim());
        const storedBuffer = Buffer.from(codeRecord.otp_hash, "hex");
        const submittedBuffer = Buffer.from(submittedHash, "hex");
        const codeMatches =
            storedBuffer.length === submittedBuffer.length &&
            crypto.timingSafeEqual(storedBuffer, submittedBuffer);

        if (!codeMatches) {
            const newAttempts = codeRecord.attempts + 1;

            await pool.execute(
                "UPDATE password_reset_otps SET attempts = ? WHERE user_id = ?",
                [newAttempts, user.id]
            );

            if (newAttempts >= 5) {
                await pool.execute(
                    "DELETE FROM password_reset_otps WHERE user_id = ?",
                    [user.id]
                );

                return res.status(429).json({
                    message: "Too many incorrect attempts. Please request a new code."
                });
            }

            return res.status(400).json({
                message: "Incorrect reset code.",
                attemptsRemaining: 5 - newAttempts
            });
        }

        const passwordHash = await bcrypt.hash(String(newPassword), 12);

        await pool.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            [passwordHash, user.id]
        );

        await pool.execute(
            "DELETE FROM password_reset_otps WHERE user_id = ?",
            [user.id]
        );

        res.json({
            message: "Your password has been reset successfully. Please log in."
        });
    } catch (error) {
        console.error("Reset password error:", error.message);
        res.status(500).json({
            message: "Something went wrong while resetting your password."
        });
    }
});

// ==========================================
// USER LOGIN
// ==========================================


router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (isAdminLogin(normalizedEmail, password)) {
            const passwordMatch = await bcrypt.compare(
                password,
                process.env.ADMIN_PASSWORD_HASH
            );

            if (!passwordMatch) {
                return res.status(401).json({
                    message: "Invalid email or password."
                });
            }

            req.session.user = {
                id: null,
                full_name: "BetLink Admin",
                email: normalizedEmail,
                isAdmin: true
            };

            return res.json({
                message: "Login successful.",
                user: req.session.user,
                emailVerified: true,
                isAdmin: true
            });
        }

        const [users] = await pool.execute(
            "SELECT * FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        req.session.user = {
            id: user.id,
            full_name: user.full_name,
            email: user.email
        };

        res.json({
            message: "Login successful.",
            user: req.session.user,
            emailVerified: Boolean(user.email_verified)
        });

    } catch (error) {
        console.error("Login error:", error.message);

        res.status(500).json({
            message: "Something went wrong during login."
        });
    }
});

// ==========================================
// UPDATE USER PROFILE
// ==========================================

router.put("/profile", requireAuth, requireVerifiedEmail, async (req, res) => {
    try {
        if (req.session.user.isAdmin) {
            return res.status(403).json({
                message: "The admin account is managed from environment settings."
            });
        }

        const {
            full_name,
            phone,
            telegram_username
        } = req.body;

        // Validate required fields
        if (
            typeof full_name !== "string" ||
            typeof phone !== "string" ||
            !full_name.trim() ||
            !phone.trim()
        ) {
            return res.status(400).json({
                message: "Full name and phone number are required."
            });
        }

        // Validate Telegram username if provided
        if (
            telegram_username !== undefined &&
            telegram_username !== null &&
            typeof telegram_username !== "string"
        ) {
            return res.status(400).json({
                message: "Invalid Telegram username."
            });
        }

        const cleanedName = full_name.trim();
        const cleanedPhone = normalizePhone(phone);
        const cleanedTelegram = normalizeTelegram(telegram_username);

        if (cleanedName.length < 2) {
            return res.status(400).json({
                message: "Full name must contain at least 2 characters."
            });
        }

        if (!isValidPhone(phone)) {
            return res.status(400).json({
                message: "Phone number must start with +251, followed by 9 or 7, then 8 digits."
            });
        }

        if (cleanedTelegram && !isValidTelegram(cleanedTelegram)) {
            return res.status(400).json({
                message: "Telegram username must start with @ and contain 5 to 20 letters, numbers, or underscores."
            });
        }

        if (await findPhoneOwner(cleanedPhone, req.session.user.id)) {
            return res.status(409).json({
                message: "An account exists with this number."
            });
        }

        if (cleanedTelegram && await findTelegramOwner(cleanedTelegram, req.session.user.id)) {
            return res.status(409).json({
                message: "An account exists with this telegram username."
            });
        }

        // Update the user's profile
        await pool.execute(
            `UPDATE users
             SET full_name = ?,
                 phone = ?,
                 telegram_username = ?
             WHERE id = ?`,
            [
                cleanedName,
                cleanedPhone,
                telegramStorageValue(cleanedTelegram),
                req.session.user.id
            ]
        );

        // Keep the session's name up to date
        req.session.user.full_name = cleanedName;

        // Retrieve the updated profile
        const [updatedUsers] = await pool.execute(
            `SELECT
                id,
                full_name,
                email,
                phone,
                telegram_username,
                email_verified
             FROM users
             WHERE id = ?`,
            [req.session.user.id]
        );

        res.json({
            message: "Your profile has been updated successfully.",
            user: updatedUsers[0]
        });

    } catch (error) {
        console.error("Profile update error:", error.message);

        res.status(500).json({
            message: "Could not update your profile."
        });
    }
});


// Change the logged-in user's password
router.put("/change-password", requireAuth, requireVerifiedEmail, async (req, res) => {
    try {
        if (req.session.user.isAdmin) {
            return res.status(403).json({
                message: "The admin password is managed from environment settings."
            });
        }

        const { current_password, new_password, confirm_password } = req.body;

        // Check that all fields are provided
        if (!current_password || !new_password || !confirm_password) {
            return res.status(400).json({
                message: "Please provide your current password, new password, and password confirmation."
            });
        }

        // Make sure all password fields are strings
        if (
            typeof current_password !== "string" ||
            typeof new_password !== "string" ||
            typeof confirm_password !== "string"
        ) {
            return res.status(400).json({
                message: "Invalid password format."
            });
        }

        // Check minimum password length
        if (new_password.length < 8) {
            return res.status(400).json({
                message: "Your new password must contain at least 8 characters."
            });
        }

        // Check password confirmation
        if (new_password !== confirm_password) {
            return res.status(400).json({
                message: "The new password and confirmation do not match."
            });
        }

        // Prevent changing to the same password
        if (current_password === new_password) {
            return res.status(400).json({
                message: "Your new password must be different from your current password."
            });
        }

        // Retrieve the user's current password hash
        const [users] = await pool.execute(
            "SELECT password_hash FROM users WHERE id = ?",
            [req.session.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "User account not found."
            });
        }

        // Verify the current password
        const passwordMatches = await bcrypt.compare(
            current_password,
            users[0].password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Your current password is incorrect."
            });
        }

        // Hash the new password before saving it
        const newPasswordHash = await bcrypt.hash(new_password, 12);

        // Update the password in the database
        await pool.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            [newPasswordHash, req.session.user.id]
        );

        return res.json({
            message: "Your password has been changed successfully."
        });

    } catch (error) {
        console.error("Change password error:", error.message);

        return res.status(500).json({
            message: "Something went wrong while changing your password."
        });
    }
});
// ==========================================
// GET LOGGED-IN USER PROFILE
// ==========================================

router.get("/me", async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({
                message: "You must be logged in."
            });
        }

        if (req.session.user.isAdmin) {
            return res.json({
                user: {
                    id: null,
                    full_name: "BetLink Admin",
                    email: req.session.user.email,
                    phone: null,
                    telegram_username: null,
                    email_verified: 1,
                    isAdmin: true
                }
            });
        }

        const userId = req.session.user.id;

        const [users] = await pool.execute(
            `SELECT
                id,
                full_name,
                email,
                phone,
                telegram_username,
                email_verified
             FROM users
             WHERE id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "User account not found."
            });
        }

        res.json({
            user: users[0]
        });

    } catch (error) {
        console.error("Profile retrieval error:", error.message);

        res.status(500).json({
            message: "Could not retrieve your profile."
        });
    }
});

// ==========================================
// USER LOGOUT
// ==========================================

router.post("/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                message: "Could not log out."
            });
        }

        res.clearCookie("betlink_session", {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production"
        });

        res.json({
            message: "Logged out successfully."
        });
    });
});

// ==========================================
// DELETE THE LOGGED-IN USER ACCOUNT
// ==========================================

function resolveOwnedUploadPath(imagePath) {
    const filename = path.basename(String(imagePath || ""));

    if (!filename || filename === "." || filename === "..") {
        return null;
    }

    const uploadsDirectory = path.resolve(__dirname, "../uploads");
    const fullPath = path.resolve(uploadsDirectory, filename);

    if (!fullPath.startsWith(uploadsDirectory + path.sep)) {
        return null;
    }

    return fullPath;
}

async function deleteUploadedImageFiles(imagePaths) {
    const failures = [];

    for (const imagePath of imagePaths) {
        const fullPath = resolveOwnedUploadPath(imagePath);

        if (!fullPath) {
            failures.push(imagePath);
            continue;
        }

        try {
            await fs.promises.unlink(fullPath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                failures.push(imagePath);
                console.error("Account image cleanup error:", error.message);
            }
        }
    }

    return failures;
}

function clearDeletedAccountSession(req, res, payload) {
    req.session.destroy((sessionError) => {
        res.clearCookie("betlink_session", {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production"
        });

        if (sessionError) {
            console.error("Account deletion session cleanup error:", sessionError.message);
        }

        res.json(payload);
    });
}

router.delete("/account", requireAuth, requireVerifiedEmail, async (req, res) => {
    if (req.session.user.isAdmin) {
        return res.status(403).json({
            message: "The admin account cannot be deleted from the user dashboard."
        });
    }

    const { current_password: currentPassword } = req.body || {};
    const userId = req.session.user.id;

    if (!currentPassword || typeof currentPassword !== "string") {
        return res.status(400).json({
            message: "Please enter your current password to delete your account."
        });
    }

    let connection;
    let imagePaths = [];

    try {
        const [users] = await pool.execute(
            "SELECT password_hash FROM users WHERE id = ?",
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "User account not found."
            });
        }

        const passwordMatches = await bcrypt.compare(
            currentPassword,
            users[0].password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Your current password is incorrect."
            });
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [lockedUsers] = await connection.execute(
            "SELECT id FROM users WHERE id = ? FOR UPDATE",
            [userId]
        );

        if (lockedUsers.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "User account not found."
            });
        }

        const [images] = await connection.execute(
            `SELECT pi.image_path
             FROM property_images pi
             INNER JOIN properties p ON p.id = pi.property_id
             WHERE p.user_id = ?`,
            [userId]
        );

        imagePaths = images.map(image => image.image_path);

        await connection.execute(
            "DELETE FROM email_verification_otps WHERE user_id = ?",
            [userId]
        );

        await connection.execute(
            "DELETE FROM properties WHERE user_id = ?",
            [userId]
        );

        await connection.execute(
            "DELETE FROM users WHERE id = ?",
            [userId]
        );

        await connection.commit();

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Account deletion error:", error.message);

        return res.status(500).json({
            message: "Could not delete your account."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }

    const cleanupFailures = await deleteUploadedImageFiles(imagePaths);

    if (cleanupFailures.length > 0) {
        console.error(
            "Account deleted, but some image files could not be removed:",
            cleanupFailures.length
        );

        return clearDeletedAccountSession(req, res, {
            message: "Your account has been deleted, but some image files could not be removed.",
            cleanupComplete: false
        });
    }

    return clearDeletedAccountSession(req, res, {
        message: "Your account has been deleted successfully.",
        cleanupComplete: true
    });
});

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
