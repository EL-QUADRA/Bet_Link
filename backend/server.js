
const express = require("express");
const helmet = require("helmet");
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const pool = require("./config/database");
const authRoutes = require("./routes/auth");
const propertyRoutes = require("./routes/properties");
const adminRoutes = require("./routes/admin");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);

const app = express();
const sessionStore = new MySQLStore({}, pool);

app.use(session({
    key: "betlink_session",
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 24
    }
}));

// Security and request handling
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Authentication routes
app.use("/api/auth", authRoutes);
// Property routes
app.use("/api/properties", propertyRoutes);
app.use("/api/admin", adminRoutes);

// Serve frontend files
app.use(express.static(path.join(__dirname, "../frontend")));

// Serve uploaded property images
 app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
);


// Backend health check
app.get("/api/health", (req, res) => {
    res.json({ message: "BetLink API is running!" });
});

// Start server after checking database connection
const PORT = process.env.PORT || 3000;

async function startServer() {
    try {
        await pool.query("SELECT 1");
        console.log("MySQL connection successful!");

        app.listen(PORT, () => {
            console.log(`BetLink running at http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:");
        console.error(error);
        process.exit(1);
    }
}

startServer();
