const express = require("express");
const fs = require("fs");
const path = require("path");
const pool = require("../config/database");
const requireAuth = require("../middleware/auth");

const router = express.Router();

function requireAdmin(req, res, next) {
    if (!req.session.user || !req.session.user.isAdmin) {
        return res.status(403).json({
            message: "Admin access is required."
        });
    }

    next();
}

router.use(requireAuth, requireAdmin);

router.get("/users", async (req, res) => {
    try {
        const [users] = await pool.execute(
            `SELECT
                id,
                full_name,
                email,
                phone,
                telegram_username,
                email_verified,
                created_at
             FROM users
             ORDER BY created_at DESC, id DESC`
        );

        res.json({ users });
    } catch (error) {
        console.error("Admin user list error:", error.message);
        res.status(500).json({
            message: "Could not load user accounts."
        });
    }
});

router.get("/properties", async (req, res) => {
    try {
        const [properties] = await pool.execute(
            `SELECT
                p.id,
                p.title,
                p.location,
                p.property_type,
                p.monthly_price,
                p.status,
                p.created_at,
                u.full_name AS owner_name,
                u.email AS owner_email
             FROM properties p
             INNER JOIN users u ON u.id = p.user_id
             ORDER BY p.created_at DESC, p.id DESC`
        );

        res.json({ properties });
    } catch (error) {
        console.error("Admin property list error:", error.message);
        res.status(500).json({
            message: "Could not load property listings."
        });
    }
});

router.delete("/properties/:id", async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const propertyId = Number(req.params.id);

        if (!Number.isInteger(propertyId) || propertyId <= 0) {
            return res.status(400).json({
                message: "Invalid property ID."
            });
        }

        await connection.beginTransaction();

        const [properties] = await connection.execute(
            "SELECT id FROM properties WHERE id = ? FOR UPDATE",
            [propertyId]
        );

        if (properties.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Property not found."
            });
        }

        const [images] = await connection.execute(
            "SELECT image_path FROM property_images WHERE property_id = ?",
            [propertyId]
        );

        await connection.execute(
            "DELETE FROM properties WHERE id = ?",
            [propertyId]
        );

        await connection.commit();

        for (const image of images) {
            const filename = path.basename(image.image_path);
            const imagePath = path.join(__dirname, "../uploads", filename);

            fs.unlink(imagePath, (error) => {
                if (error && error.code !== "ENOENT") {
                    console.error("Admin image deletion error:", error.message);
                }
            });
        }

        res.json({
            message: "Property and its images deleted successfully."
        });
    } catch (error) {
        await connection.rollback();
        console.error("Admin property deletion error:", error.message);
        res.status(500).json({
            message: "Could not delete the property."
        });
    } finally {
        connection.release();
    }
});

module.exports = router;
