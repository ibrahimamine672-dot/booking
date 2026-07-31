const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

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

const { sanitizeString } = require("../utils/helpers");

exports.register = async (req, res) => {
  try {
    const name = sanitizeString(req.body.name);
    const email = sanitizeString(req.body.email);
    const password = sanitizeString(req.body.password);

    if (!name || name.trim().length < 1) {
      return res.status(400).json({ message: "Name is required" });
    }

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    if (!password) {
      return res.status(400).json({ message: "Password is required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    if (name.trim().length > 100) {
      return res.status(400).json({ message: "Name is too long" });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    // hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email,
      password: hashedPassword
    });

    const { password: pwd, ...userWithoutPassword } = user.toObject();
    res.status(201).json({
      message: "User created",
      user: userWithoutPassword
    });

  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Registration failed" });
  }
};

// ================= FORGOT PASSWORD =================
exports.forgotPassword = async (req, res) => {
  try {
    const email = sanitizeString(req.body.email);

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    const user = await User.findOne({ email });

    // 🔒 Always return the same generic message regardless of whether the email exists.
    // This prevents user enumeration attacks where an attacker could determine which
    // email addresses are registered by checking the response message or status code.
    if (!user) {
      return res.json({
        message:
          "If an account with that email address exists, a password reset link has been sent. Please check your inbox (and spam folder).",
      });
    }

    // Generate a secure random token
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Hash the token before saving (security best practice)
    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 hour from now
    await user.save();

    // Construct reset URL — frontend handles the form
    // 🔒 Use the exact same message text as the "user not found" case to prevent
    // user enumeration. An attacker must not be able to distinguish between
    // "email doesn't exist" and "email sent successfully."
    const GENERIC_RESET_MESSAGE =
      "If an account with that email address exists, a password reset link has been sent. Please check your inbox (and spam folder).";

    const resetUrl = `${process.env.CLIENT_URL || "https://booking-behm.vercel.app"}/reset-password/${resetToken}`;

    const info = await transporter.sendMail({
      from: `"TravelBook" <${SMTP_FROM}>`,
      to: user.email,
      subject: "Your Password Reset Request — TravelBook",
      html: `
        <div style="max-width:480px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;color:#333;">
          <div style="background:#1e3a5f;padding:24px 24px 16px;border-radius:8px 8px 0 0;">
            <h1 style="color:#fff;margin:0;font-size:20px;">TravelBook</h1>
          </div>
          <div style="border:1px solid #e0e0e0;border-top:0;padding:32px 24px;border-radius:0 0 8px 8px;">
            <h2 style="margin:0 0 16px;font-size:18px;">Password Reset Request</h2>
            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#555;">
              You recently requested to reset your password. Click the button below to set a new one.
              This link is valid for <strong>1 hour</strong>.
            </p>
            <a href="${resetUrl}"
               style="display:inline-block;background:#1e3a5f;color:#fff;text-decoration:none;padding:12px 28px;border-radius:6px;font-size:14px;font-weight:600;">
              Reset Password
            </a>
            <p style="margin:24px 0 0;font-size:13px;color:#888;">
              If you didn't request this, please ignore this email. No changes have been made to your account.
            </p>
            <hr style="margin:24px 0;border:none;border-top:1px solid #eee;" />
            <p style="margin:0;font-size:12px;color:#aaa;">
              TravelBook Support &middot; Your AI-Powered Travel Companion
            </p>
          </div>
        </div>
      `,
    });

    // ⚠️ If email sending fails, log but still return the generic message.
    // We don't want to reveal that the email existed by returning a different status.
    if (!info.messageId) {
      console.error("❌ Password reset email failed to send (no messageId):", user.email);
    } else {
      console.log("✅ Password reset email sent via SMTP:", info.messageId);
    }

    res.json({ message: GENERIC_RESET_MESSAGE });
  } catch (err) {
    console.error("❌ Forgot password error:", err.message);
    console.error("   Stack:", err.stack);
    res.status(500).json({ message: "Failed to send reset email. Please try again later." });
  }
};

// ================= RESET PASSWORD =================
exports.resetPassword = async (req, res) => {
  try {
    const token = sanitizeString(req.body.token);
    const password = sanitizeString(req.body.password);

    if (!token || !password) {
      return res.status(400).json({ message: "Token and new password are required" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    // Hash the incoming token to match what's stored
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired reset token" });
    }

    // Hash the new password and update
    const hashedPassword = await bcrypt.hash(password, 10);

    user.password = hashedPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ message: "Password has been reset successfully. You can now sign in with your new password." });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ message: "Failed to reset password. Please try again." });
  }
};

// ================= LOGIN =================
exports.login = async (req, res) => {
  try {
    const email = sanitizeString(req.body.email);
    const password = sanitizeString(req.body.password);

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    if (!password) {
      return res.status(400).json({ message: "Password is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // create JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    const { password: pwd, ...userWithoutPassword } = user.toObject();
    res.json({
      message: "Login successful",
      token,
      user: userWithoutPassword
    });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
};

// ================= GOOGLE OAUTH CALLBACK =================
exports.googleCallback = async (req, res) => {
  try {
    // passport.authenticate puts the user on req.user
    if (!req.user) {
      return res.redirect(
        `${process.env.CLIENT_URL || "https://booking-behm.vercel.app"}/login?error=google_auth_failed`
      );
    }

    const user = req.user;

    // Generate JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    // 🔒 Store user data in the JWT token payload instead of passing via URL query params.
    // The token is already signed, so it cannot be tampered with.
    const encodedUser = encodeURIComponent(JSON.stringify({
      _id: user._id,
      name: user.name,
      avatar: user.avatar,
    }));

    // The frontend reads only the token; it can decode user info from the JWT payload.
    // We still pass minimal non-sensitive data (name + avatar for UI) in the URL for UX,
    // but NOT the email or role which could be intercepted via referrer headers or logs.
    const redirectUrl = `${
      process.env.CLIENT_URL || "https://booking-behm.vercel.app"
    }/oauth-redirect?token=${token}&user=${encodedUser}`;

    res.redirect(redirectUrl);
  } catch (err) {
    console.error("❌ Google callback error:", err.message);
    res.redirect(
      `${
        process.env.CLIENT_URL || "https://booking-behm.vercel.app"
      }/login?error=google_auth_failed`
    );
  }
};