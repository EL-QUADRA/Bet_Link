
const pool = require("../config/database");

// Check whether the user is logged in
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "You must be logged in to perform this action."
        });
    }

    next();
}

// Check whether the user's email is verified
async function requireVerifiedEmail(req, res, next) {
    try {
        if (!req.session.user) {
            return res.status(401).json({
                message: "You must be logged in to perform this action."
            });
        }

        if (req.session.user.isAdmin) {
            return next();
        }

        const [users] = await pool.execute(
            "SELECT email_verified FROM users WHERE id = ?",
            [req.session.user.id]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "User account not found. Please log in again."
            });
        }

        if (!users[0].email_verified) {
            return res.status(403).json({
                message: "Please verify your email address before performing this action.",
                emailVerificationRequired: true
            });
        }

        next();

    } catch (error) {
        console.error("Email verification middleware error:", error.message);

        res.status(500).json({
            message: "Could not check your email verification status."
        });
    }
}

requireAuth.requireVerifiedEmail = requireVerifiedEmail;

module.exports = requireAuth;
