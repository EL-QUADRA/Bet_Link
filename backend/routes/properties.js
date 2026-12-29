
const express = require("express");
const pool = require("../config/database");
const requireAuth = require("../middleware/auth");
const requireVerifiedEmail = requireAuth.requireVerifiedEmail;
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();

// ==========================================
// IMAGE UPLOAD CONFIGURATION
// ==========================================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, "../uploads"));
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + "-" +
            Math.round(Math.random() * 1E9);

        cb(
            null,
            uniqueName + path.extname(file.originalname).toLowerCase()
        );
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|webp/;

        const extension = allowedTypes.test(
            path.extname(file.originalname).toLowerCase()
        );

        const mimeType = allowedTypes.test(file.mimetype);

        if (extension && mimeType) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, PNG, and WebP images are allowed."));
        }
    }
});

// Delete uploaded files when a request fails
function deleteUploadedFiles(files) {
    if (!files) return;

    for (const file of files) {
        fs.unlink(file.path, () => {});
    }
}

// ==========================================
// TEST ROUTE
// ==========================================

router.get("/test", (req, res) => {
    res.json({
        message: "BetLink property routes are working!"
    });
});

// ==========================================
// CREATE A NEW PROPERTY
// ==========================================

function rejectAdminOwnerAction(req, res, next) {
    if (req.session.user && req.session.user.isAdmin) {
        return res.status(403).json({
            message: "Use the admin dashboard to manage listings."
        });
    }

    next();
}

router.post("/", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, (req, res, next) => {
    upload.array("images", 10)(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            return res.status(400).json({
                message: error.code === "LIMIT_FILE_SIZE"
                    ? "Each image must be 5 MB or smaller."
                    : "There was a problem uploading your images."
            });
        }

        if (error) {
            return res.status(400).json({
                message: error.message
            });
        }

        next();
    });
}, async (req, res) => {

    const {
        title,
        description,
        location,
        property_type,
        monthly_price,
        bedrooms
    } = req.body;

    const files = req.files || [];

    if (!title || !description || !location ||
        !property_type || !monthly_price || bedrooms === undefined) {

        deleteUploadedFiles(files);

        return res.status(400).json({
            message: "Please provide all required property details."
        });
    }

    const price = Number(monthly_price);
    const bedroomCount = Number(bedrooms);

    if (!Number.isFinite(price) || price <= 0) {
        deleteUploadedFiles(files);

        return res.status(400).json({
            message: "Monthly rent must be greater than zero."
        });
    }

    if (!Number.isInteger(bedroomCount) ||
        bedroomCount < 0 || bedroomCount > 255) {

        deleteUploadedFiles(files);

        return res.status(400).json({
            message: "Please provide a valid bedroom count."
        });
    }

    if (files.length === 0) {
        return res.status(400).json({
            message: "At least one property image is required."
        });
    }

    let connection;
    let transactionStarted = false;

    try {
        connection = await pool.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [propertyResult] = await connection.execute(
            `INSERT INTO properties
            (user_id, title, description, location, property_type,
            monthly_price, bedrooms)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                req.session.user.id,
                title.trim(),
                description.trim(),
                location.trim(),
                property_type,
                price,
                bedroomCount
            ]
        );

        const propertyId = propertyResult.insertId;

        for (const file of files) {
            await connection.execute(
                `INSERT INTO property_images
                (property_id, image_path)
                VALUES (?, ?)`,
                [propertyId, `/uploads/${file.filename}`]
            );
        }

        await connection.commit();
        transactionStarted = false;

        res.status(201).json({
            message: "Property published successfully.",
            propertyId: propertyId
        });

    } catch (error) {
        if (transactionStarted) {
            await connection.rollback();
        }

        deleteUploadedFiles(files);

        console.error("Property creation error:", error.message);

        res.status(500).json({
            message: "Could not publish the property."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// ==========================================
// UPDATE AN EXISTING PROPERTY
// ==========================================

router.put("/:id", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res) => {
    try {
        const propertyId = Number(req.params.id);

        if (!Number.isInteger(propertyId) || propertyId < 1) {
            return res.status(400).json({
                message: "Invalid property ID."
            });
        }

        const {
            title,
            description,
            location,
            property_type,
            monthly_price,
            bedrooms
        } = req.body;

        if (!title || !description || !location ||
            !property_type || monthly_price === undefined ||
            bedrooms === undefined) {

            return res.status(400).json({
                message: "Please provide all required property details."
            });
        }

        const price = Number(monthly_price);
        const bedroomCount = Number(bedrooms);

        if (!Number.isFinite(price) || price <= 0) {
            return res.status(400).json({
                message: "Invalid monthly rent."
            });
        }

        if (!Number.isInteger(bedroomCount) ||
            bedroomCount < 0 || bedroomCount > 255) {

            return res.status(400).json({
                message: "Invalid bedroom count."
            });
        }

        const [result] = await pool.execute(
            `UPDATE properties
             SET title = ?,
                 description = ?,
                 location = ?,
                 property_type = ?,
                 monthly_price = ?,
                 bedrooms = ?
             WHERE id = ? AND user_id = ?`,
            [
                title.trim(),
                description.trim(),
                location.trim(),
                property_type,
                price,
                bedroomCount,
                propertyId,
                req.session.user.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Property not found or you do not own it."
            });
        }

        res.json({
            message: "Property updated successfully."
        });

    } catch (error) {
        console.error("Property update error:", error.message);

        res.status(500).json({
            message: "Could not update the property."
        });
    }
});

// ==========================================
// GET PUBLIC PROPERTY LISTINGS
// ==========================================

router.get("/", async (req, res) => {
    try {
        const {
            location,
            property_type,
            min_price,
            max_price,
            bedrooms,
            page = 1
        } = req.query;

        const currentPage = Number(page);
        const limit = 9;
        const offset = (currentPage - 1) * limit;

        if (!Number.isInteger(currentPage) || currentPage < 1) {
            return res.status(400).json({
                message: "Invalid page number."
            });
        }

        const conditions = ["p.status = 'available'"];
        const values = [];

        if (req.session.user) {
            conditions.push("p.user_id != ?");
            values.push(req.session.user.id);
        }

        if (location && location.trim()) {
            conditions.push("p.location LIKE ?");
            values.push(`%${location.trim()}%`);
        }

        if (property_type) {
            conditions.push("p.property_type = ?");
            values.push(property_type);
        }

        if (min_price !== undefined) {
            const minPrice = Number(min_price);

            if (!Number.isFinite(minPrice) || minPrice < 0) {
                return res.status(400).json({
                    message: "Invalid minimum price."
                });
            }

            conditions.push("p.monthly_price >= ?");
            values.push(minPrice);
        }

        if (max_price !== undefined) {
            const maxPrice = Number(max_price);

            if (!Number.isFinite(maxPrice) || maxPrice < 0) {
                return res.status(400).json({
                    message: "Invalid maximum price."
                });
            }

            conditions.push("p.monthly_price <= ?");
            values.push(maxPrice);
        }

        if (bedrooms !== undefined) {
            const bedroomCount = Number(bedrooms);

            if (!Number.isInteger(bedroomCount) ||
                bedroomCount < 0 || bedroomCount > 255) {

                return res.status(400).json({
                    message: "Invalid bedroom count."
                });
            }

            // The public 5+ filter is sent as bedrooms=5 and means five or more.
            if (bedroomCount >= 5) {
                conditions.push("p.bedrooms >= ?");
            } else {
                conditions.push("p.bedrooms = ?");
            }

            values.push(bedroomCount);
        }

        const whereClause = conditions.join(" AND ");

        const [countResult] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM properties p
             WHERE ${whereClause}`,
            values
        );

        const [properties] = await pool.execute(
            `SELECT
                p.id,
                p.title,
                p.location,
                p.property_type,
                p.monthly_price,
                p.bedrooms,
                (
                    SELECT pi.image_path
                    FROM property_images pi
                    WHERE pi.property_id = p.id
                    LIMIT 1
                ) AS cover_image,
                p.created_at
             FROM properties p
             WHERE ${whereClause}
             ORDER BY p.created_at DESC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        const total = countResult[0].total;

        res.json({
            properties: properties,
            pagination: {
                currentPage: currentPage,
                totalPages: Math.ceil(total / limit),
                totalProperties: total,
                limit: limit
            }
        });

    } catch (error) {
        console.error("Property retrieval error:", error.message);

        res.status(500).json({
            message: "Could not retrieve properties."
        });
    }
});

// ==========================================
// GET MY LISTINGS
// ==========================================

router.get("/my-listings", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res) => {
    try {
        const userId = req.session.user.id;

        const [properties] = await pool.execute(
            `SELECT
                p.id,
                p.title,
                p.location,
                p.property_type,
                p.monthly_price,
                p.bedrooms,
                p.status,
                p.created_at,
                (
                    SELECT pi.image_path
                    FROM property_images pi
                    WHERE pi.property_id = p.id
                    LIMIT 1
                ) AS cover_image
             FROM properties p
             WHERE p.user_id = ?
             ORDER BY p.created_at DESC`,
            [userId]
        );

        res.json({
            properties: properties,
            totalProperties: properties.length
        });

    } catch (error) {
        console.error("My listings error:", error.message);

        res.status(500).json({
            message: "Could not retrieve your listings."
        });
    }
});

// ==========================================
// ADD IMAGES TO AN EXISTING PROPERTY
// ==========================================

router.post("/:id/images", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res, next) => {
    const propertyId = Number(req.params.id);

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [properties] = await pool.execute(
            "SELECT id FROM properties WHERE id = ? AND user_id = ?",
            [propertyId, req.session.user.id]
        );

        if (properties.length === 0) {
            return res.status(404).json({
                message: "Property not found or you do not own it."
            });
        }

        next();

    } catch (error) {
        console.error("Image ownership check error:", error.message);

        res.status(500).json({
            message: "Could not verify property ownership."
        });
    }
}, (req, res, next) => {
    upload.array("images", 10)(req, res, (error) => {
        if (error) {
            deleteUploadedFiles(req.files);

            return res.status(400).json({
                message: error.message
            });
        }

        next();
    });
}, async (req, res) => {
    const propertyId = Number(req.params.id);
    const userId = req.session.user.id;
    const files = req.files;

    if (!files || files.length === 0) {
        return res.status(400).json({
            message: "Please select at least one image."
        });
    }

    let connection;

    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [properties] = await connection.execute(
            "SELECT id FROM properties WHERE id = ? AND user_id = ? FOR UPDATE",
            [propertyId, userId]
        );

        if (properties.length === 0) {
            await connection.rollback();
            deleteUploadedFiles(files);

            return res.status(404).json({
                message: "Property not found or you do not own it."
            });
        }

        const [countResult] = await connection.execute(
            "SELECT COUNT(*) AS total FROM property_images WHERE property_id = ?",
            [propertyId]
        );

        const currentCount = countResult[0].total;

        if (currentCount + files.length > 10) {
            await connection.rollback();
            deleteUploadedFiles(files);

            return res.status(400).json({
                message: "A property cannot have more than 10 images."
            });
        }

        for (const file of files) {
            await connection.execute(
                "INSERT INTO property_images (property_id, image_path) VALUES (?, ?)",
                [propertyId, "/uploads/" + file.filename]
            );
        }

        await connection.commit();

        res.json({
            message: "Property images added successfully.",
            imagesAdded: files.length
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        deleteUploadedFiles(files);

        console.error("Add property images error:", error.message);

        res.status(500).json({
            message: "Could not add property images."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// ==========================================
// DELETE ONE IMAGE FROM A PROPERTY
// ==========================================

router.delete("/:id/images/:imageId", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res) => {
    const propertyId = Number(req.params.id);
    const imageId = Number(req.params.imageId);
    const userId = req.session.user.id;

    if (!Number.isInteger(propertyId) || propertyId < 1 ||
        !Number.isInteger(imageId) || imageId < 1) {
        return res.status(400).json({
            message: "Invalid property or image ID."
        });
    }

    let connection;
    let imagePath;

    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [properties] = await connection.execute(
            "SELECT id FROM properties WHERE id = ? AND user_id = ? FOR UPDATE",
            [propertyId, userId]
        );

        if (properties.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Property not found or you do not own it."
            });
        }

        const [images] = await connection.execute(
            "SELECT id, image_path FROM property_images WHERE id = ? AND property_id = ?",
            [imageId, propertyId]
        );

        if (images.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Image not found for this property."
            });
        }

        const [countResult] = await connection.execute(
            "SELECT COUNT(*) AS total FROM property_images WHERE property_id = ?",
            [propertyId]
        );

        if (countResult[0].total <= 1) {
            await connection.rollback();

            return res.status(400).json({
                message: "A property must have at least one image."
            });
        }

        imagePath = images[0].image_path;

        await connection.execute(
            "DELETE FROM property_images WHERE id = ? AND property_id = ?",
            [imageId, propertyId]
        );

        await connection.commit();

        const fullImagePath = path.join(
            __dirname,
            "../",
            imagePath.replace(/^\/uploads\//, "uploads/")
        );

        fs.unlink(fullImagePath, (error) => {
            if (error && error.code !== "ENOENT") {
                console.error("Could not delete image file:", error.message);
            }
        });

        res.json({
            message: "Property image deleted successfully."
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Delete property image error:", error.message);

        res.status(500).json({
            message: "Could not delete property image."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// ==========================================
// DELETE AN ENTIRE PROPERTY LISTING
// ==========================================

router.delete("/:id", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const propertyId = Number(req.params.id);
        const userId = req.session.user.id;

        if (!Number.isInteger(propertyId) || propertyId <= 0) {
            return res.status(400).json({
                message: "Invalid property ID."
            });
        }

        await connection.beginTransaction();

        // Confirm ownership and lock the property during deletion
        const [properties] = await connection.execute(
            `SELECT id
             FROM properties
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [propertyId, userId]
        );

        if (properties.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Property not found."
            });
        }

        // Collect all image paths before deleting the property
        const [images] = await connection.execute(
            `SELECT image_path
             FROM property_images
             WHERE property_id = ?`,
            [propertyId]
        );

        // Delete the property (image records are cascade-deleted)
        await connection.execute(
            `DELETE FROM properties
             WHERE id = ? AND user_id = ?`,
            [propertyId, userId]
        );

        await connection.commit();

        // Remove the physical image files after the database commit
        for (const image of images) {
            const filename = path.basename(image.image_path);
            const imagePath = path.join(
                __dirname,
                "../uploads",
                filename
            );

            fs.unlink(imagePath, (error) => {
                if (error && error.code !== "ENOENT") {
                    console.error("Image deletion error:", error.message);
                }
            });
        }

        res.json({
            message: "Property and its images deleted successfully."
        });

    } catch (error) {
        await connection.rollback();

        console.error("Property deletion error:", error.message);

        res.status(500).json({
            message: "Could not delete the property."
        });

    } finally {
        connection.release();
    }
});

// ==========================================
// CHANGE PROPERTY AVAILABILITY STATUS
// ==========================================

router.patch("/:id/status", requireAuth, requireVerifiedEmail, rejectAdminOwnerAction, async (req, res) => {
    try {
        const propertyId = Number(req.params.id);
        const userId = req.session.user.id;
        const { status } = req.body;

        if (!Number.isInteger(propertyId) || propertyId <= 0) {
            return res.status(400).json({
                message: "Invalid property ID."
            });
        }

        if (!["available", "rented"].includes(status)) {
            return res.status(400).json({
                message: "Status must be available or rented."
            });
        }

        const [result] = await pool.execute(
            `UPDATE properties
             SET status = ?
             WHERE id = ? AND user_id = ?`,
            [status, propertyId, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Property not found."
            });
        }

        res.json({
            message: `Property status changed to ${status} successfully.`,
            status: status
        });

    } catch (error) {
        console.error("Status update error:", error.message);

        res.status(500).json({
            message: "Could not update property status."
        });
    }
});

// ==========================================
// GET INDIVIDUAL PROPERTY DETAILS
// ==========================================

router.get("/:id", async (req, res) => {
    try {
        const propertyId = Number(req.params.id);

        if (!Number.isInteger(propertyId) || propertyId < 1) {
            return res.status(400).json({
                message: "Invalid property ID."
            });
        }

        const [properties] = await pool.execute(
            `SELECT
                p.id,
                p.title,
                p.description,
                p.location,
                p.property_type,
                p.monthly_price,
                p.bedrooms,
                p.created_at,
                u.full_name AS owner_name,
                u.phone AS owner_phone,
                u.telegram_username AS owner_telegram
             FROM properties p
             JOIN users u ON p.user_id = u.id
             WHERE p.id = ?
             AND p.status = 'available'`,
            [propertyId]
        );

        if (properties.length === 0) {
            return res.status(404).json({
                message: "Property not found or unavailable."
            });
        }

        // Retrieve both image IDs and image paths
        const [images] = await pool.execute(
            `SELECT id, image_path
             FROM property_images
             WHERE property_id = ?`,
            [propertyId]
        );

        res.json({
            property: properties[0],
            images: images
        });

    } catch (error) {
        console.error("Property details error:", error.message);

        res.status(500).json({
            message: "Could not retrieve property details."
        });
    }
});

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
