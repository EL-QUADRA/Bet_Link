
const nodemailer = require("nodemailer");
require("dotenv").config();

// Configure Gmail SMTP
const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT),
    secure: true,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD
    }
});

// Reusable function for sending emails
async function sendEmail(to, subject, text, html) {
    const mailOptions = {
        from: `"BetLink" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: subject,
        text: text,
        html: html
    };

    return await transporter.sendMail(mailOptions);
}

module.exports = {
    transporter,
    sendEmail
};
