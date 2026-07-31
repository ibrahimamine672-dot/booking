const router = require("express").Router();

// ================= NODEMAILER SMTP (via local Postfix → Brevo relay) =================
// Sends email through the local mail server which relays via Brevo for delivery.
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "mail.bookingg.buzz",
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: false,
  auth: {
    user: process.env.SMTP_USER || "contact",
    pass: process.env.SMTP_PASS,
  },
});

const SMTP_FROM = process.env.SMTP_FROM || "contact@bookingg.buzz";
const FAQ_RECIPIENT = process.env.FAQ_RECIPIENT || process.env.EMAIL_USER || "mounadifibrahim1@gmail.com";

const { sanitizeString, escapeHtml } = require("../utils/helpers");

// ================= POST /api/faq/ask =================
router.post("/ask", async (req, res) => {
  try {
    const name = sanitizeString(req.body.name);
    const email = sanitizeString(req.body.email);
    const message = sanitizeString(req.body.message);

    // Validate required fields
    if (!name || !email || !message) {
      return res.status(400).json({ message: "Name, email, and message are required." });
    }

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Please provide a valid email address." });
    }

    // 🔒 Sanitize user input before interpolating into HTML email to prevent XSS
    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeMessage = escapeHtml(message);

    const info = await transporter.sendMail({
      from: `"TravelBook Support" <${SMTP_FROM}>`,
      to: FAQ_RECIPIENT,
      replyTo: email,
      subject: `New FAQ / Support Question from ${safeName}`,
      html: `
        <div style="max-width:560px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;color:#333;">
          <div style="background:#1e3a5f;padding:24px 24px 16px;border-radius:8px 8px 0 0;">
            <h1 style="color:#fff;margin:0;font-size:20px;">TravelBook — New Support Request</h1>
          </div>
          <div style="border:1px solid #e0e0e0;border-top:0;padding:32px 24px;border-radius:0 0 8px 8px;">
            <table style="width:100%;border-collapse:collapse;">
              <tr>
                <td style="padding:8px 0;font-size:13px;color:#888;width:80px;vertical-align:top;">Name</td>
                <td style="padding:8px 0;font-size:14px;font-weight:600;color:#333;">${safeName}</td>
              </tr>
              <tr>
                <td style="padding:8px 0;font-size:13px;color:#888;width:80px;vertical-align:top;">Email</td>
                <td style="padding:8px 0;font-size:14px;color:#1e3a5f;">
                  <a href="mailto:${email}" style="color:#1e3a5f;text-decoration:underline;">${safeEmail}</a>
                </td>
              </tr>
              <tr>
                <td style="padding:8px 0 4px;font-size:13px;color:#888;width:80px;vertical-align:top;">Message</td>
                <td style="padding:8px 0 4px;font-size:14px;color:#333;line-height:1.6;white-space:pre-wrap;">${safeMessage}</td>
              </tr>
            </table>
            <hr style="margin:24px 0;border:none;border-top:1px solid #eee;" />
            <p style="margin:0;font-size:12px;color:#aaa;">
              Sent via the TravelBook FAQ / Contact form &middot; Reply directly to the visitor at <a href="mailto:${email}" style="color:#aaa;">${email}</a>
            </p>
          </div>
        </div>
      `,
    });

    if (!info.messageId) {
      console.error("❌ FAQ email send failed: no messageId");
    } else {
      console.log("✅ FAQ email sent via SMTP:", info.messageId);
    }

    res.json({ message: "Thank you! Your question has been submitted. We'll get back to you soon." });
  } catch (err) {
    console.error("❌ FAQ contact error:", err.message);
    res.status(500).json({ message: "Failed to send your question. Please try again later." });
  }
});

module.exports = router;
