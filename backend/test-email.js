
require("dotenv").config();

const { sendEmail } = require("./config/email");

async function testEmail() {
    try {
        await sendEmail(
            process.env.EMAIL_USER,
            "BetLink Email Test",
            "Your BetLink email service is working!",
            "<h2>BetLink Email Test</h2><p>Your email service is working successfully!</p>"
        );

        console.log("Test email sent successfully!");

    } catch (error) {
        console.error("Email sending failed:", error.message);
    }
}

testEmail();
