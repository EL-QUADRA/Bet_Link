# BetLink

BetLink is a rental listing web application for connecting people looking for a home with property owners directly.

## Purpose

BetLink lets visitors browse available rental properties, open a listing, and contact the owner. Registered owners can publish listings, manage their own properties, and keep their contact details on their profile.

The project is a local-first full-stack app: a static frontend served by an Express backend, with MySQL/MariaDB for data and local disk storage for listing images.

## Main features

- Homepage with the latest available listings and a search form
- Explore page with location, property type, rent range, bedroom filters, sorting, and pagination
- Property details page with image gallery and owner contact actions
- Account registration, login, and logout
- Email verification with a six-digit code and code resend
- Forgot password with an emailed six-digit reset code and code resend
- Account dashboard for profile editing, password change, and account deletion
- Property posting for verified users
- My Listings for editing, deleting, adding or removing images, and marking a listing available or rented

## Technology stack

- Frontend: HTML, CSS, and vanilla JavaScript
- Backend: Node.js and Express
- Database: MySQL or MariaDB
- Sessions: `express-session` with `express-mysql-session`
- Authentication: bcrypt password hashing and server-side sessions
- Email: Nodemailer over SMTP
- Image uploads: Multer, stored in `backend/uploads`

## Project structure

```text
BetLink/
├── README.md
├── database/
│   └── betlink.sql          Canonical schema for a fresh database
├── frontend/
│   ├── index.html           Homepage
│   ├── explore.html         Listing search and filters
│   ├── property.html        Property details
│   ├── account.html         Login, registration, and dashboard
│   ├── post-property.html   Create or edit a listing
│   ├── css/
│   ├── js/
│   └── assets/
└── backend/
    ├── server.js            Express app entry point
    ├── package.json
    ├── .env.example         Safe environment variable template
    ├── config/              Database and email configuration
    ├── middleware/          Authentication checks
    ├── routes/              Auth and property APIs
    └── uploads/             Local listing images
```

## Prerequisites

Install these before starting:

- [Node.js](https://nodejs.org/) 18 or later, with npm
- [XAMPP](https://www.apachefriends.org/) or another local MySQL/MariaDB server
- A code editor
- An email account that can send SMTP mail, if you want registration verification emails to arrive

The backend currently reads database host, user, password, and database name. It does not read `DB_PORT`. Use the default MySQL/MariaDB port `3306`.

## Installation

1. Clone or copy the project onto your machine.
2. Start MySQL from the XAMPP Control Panel.
3. Initialize the database.
4. Install backend dependencies.
5. Create your own `backend/.env` file.
6. Start the backend.

The frontend does not need a separate install step. Express serves the files in `frontend/`.

## XAMPP and MySQL setup

1. Install XAMPP.
2. Open the XAMPP Control Panel.
3. Start **MySQL**. Apache is not required, because BetLink is served by Node.js.
4. Confirm MySQL is running on port `3306`.

Default XAMPP MySQL credentials are commonly:

- Host: `localhost`
- User: `root`
- Password: empty
- Port: `3306`

Use your own local credentials in `backend/.env` if they differ.

## Database initialization

Import the canonical schema. This creates the `betlink` database and all required tables:

- `users`
- `email_verification_otps`
- `password_reset_otps`
- `properties`
- `property_images`
- `sessions`

### phpMyAdmin

1. Open [http://localhost/phpmyadmin](http://localhost/phpmyadmin).
2. Open the **Import** tab.
3. Choose `database/betlink.sql`.
4. Run the import.

### MySQL command line

From the project root, using the XAMPP MySQL client:

```bat
C:\xampp\mysql\bin\mysql.exe -u root < database\betlink.sql
```

If your MySQL `root` account has a password:

```bat
C:\xampp\mysql\bin\mysql.exe -u root -p < database\betlink.sql
```

On macOS or Linux, use your local `mysql` client with the same SQL file.

`database/betlink.sql` creates an empty schema only. It does not include sample users, listings, or uploaded images. After a fresh import, the homepage and Explore page will load with no properties until someone registers and publishes a listing.

The backend session store can also create the `sessions` table if it is missing. Importing `betlink.sql` still creates that table up front so a fresh database is complete before the first server start.

Do not import personal database dumps that contain real user data.

## Backend dependency installation

From the project root:

```bat
cd backend
npm install
```

This installs the packages listed in `backend/package.json`.

## Environment variable configuration

Copy the example file and edit your local copy:

```bat
cd backend
copy .env.example .env
```

On macOS or Linux:

```bash
cd backend
cp .env.example .env
```

Then edit `backend/.env`. Never commit this file.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Use `development` for local work. Production cookies stay insecure unless this is `production`. |
| `PORT` | Local server port. Default in code is `3000`. |
| `DB_HOST` | Database host, usually `localhost`. |
| `DB_USER` | Database user, usually `root` on XAMPP. |
| `DB_PASSWORD` | Database password. Leave empty if local root has no password. |
| `DB_NAME` | Database name. Use `betlink` after importing the SQL file. |
| `SESSION_SECRET` | Long random string used to sign sessions and hash email codes. |
| `EMAIL_HOST` | SMTP host. Current code is configured for secure SMTP, for example `smtp.gmail.com`. |
| `EMAIL_PORT` | SMTP port. Current mailer uses `secure: true`, so use `465` with Gmail. |
| `EMAIL_USER` | SMTP username / from address. |
| `EMAIL_APP_PASSWORD` | SMTP password or Gmail App Password. |
| `ADMIN_EMAIL` | Admin login email. This account is not stored in the users table. |
| `ADMIN_PASSWORD_HASH` | bcrypt hash of the admin password. |

Generate a session secret with:

```bat
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

`backend/.env.example` contains placeholders only. Each teammate must create their own `backend/.env`.

Email is required for a complete registration flow. If SMTP is not configured, an account can still be created, but the verification email will fail and the user will need a working mail setup to receive a code.

## Start the backend

From `backend/`:

```bat
npm start
```

For automatic restarts while editing server files:

```bat
npm run dev
```

A successful start prints:

```text
MySQL connection successful!
BetLink running at http://localhost:3000
```

If `PORT` is set to another value, use that port instead.

## Local application URL

Open:

[http://localhost:3000](http://localhost:3000)

Useful local pages:

- Homepage: [http://localhost:3000/index.html](http://localhost:3000/index.html)
- Explore: [http://localhost:3000/explore.html](http://localhost:3000/explore.html)
- Account: [http://localhost:3000/account.html](http://localhost:3000/account.html)
- Health check: [http://localhost:3000/api/health](http://localhost:3000/api/health)

## Common setup errors

**`Server startup failed` / MySQL connection error**  
MySQL is not running, the database name is wrong, or `DB_USER` / `DB_PASSWORD` do not match the local server. Start MySQL, import `database/betlink.sql`, and check `backend/.env`.

**`Unknown database 'betlink'`**  
The schema has not been imported yet. Import `database/betlink.sql`, then restart the backend.

**Port 3000 is already in use**  
Stop the other process, or set a different `PORT` in `backend/.env` and open that port in the browser.

**`Cannot find module`**  
Dependencies are missing. Run `npm install` inside `backend/`.

**Registration succeeds but no verification email arrives**  
Check `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, and `EMAIL_APP_PASSWORD`. The current mailer uses secure SMTP. For Gmail, use an App Password and port `465`.

**Login works, but posting a property is blocked**  
The account email must be verified first.

**Homepage or Explore shows no listings after a fresh import**  
That is expected. The canonical SQL file creates tables only. Publish a listing from a verified account.

**Images from another machine do not appear**  
Listing photos are stored in `backend/uploads` and are not part of the GitHub-ready source tree. A fresh clone starts with an empty uploads folder except `.gitkeep`.

## Team collaboration

- Keep `backend/.env` private. Share only `backend/.env.example`.
- Do not commit uploaded listing images or database dumps that contain real accounts.
- Keep `database/betlink.sql` as the shared schema source.
- Each teammate should run MySQL locally, import the canonical schema, create their own `.env`, and start the backend from `backend/`.
- Use a feature branch for each change, then open a pull request for review.
- Do not commit secrets, App Passwords, or session secrets.
- If the schema changes later, update `database/betlink.sql` in the same pull request as the backend change that needs it.

This README covers local development. Production hosting, remote image storage, and deployment configuration are outside the current local setup.
