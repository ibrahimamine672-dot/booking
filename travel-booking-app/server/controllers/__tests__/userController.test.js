// Mock dependencies
// IMPORTANT: jest.mock is hoisted to the top of the file (before any require).
// The nodemailer mock factory ensures that when userController.js loads
// and calls createTransport(), it immediately gets a working transporter mock.
jest.mock("nodemailer", () => ({
  createTransport: jest.fn(() => ({
    sendMail: jest.fn().mockResolvedValue({ messageId: "mock-message-id" }),
  })),
}));

jest.mock("../../models/User");
jest.mock("bcryptjs");
jest.mock("jsonwebtoken");
jest.mock("crypto");

const User = require("../../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const crypto = require("crypto");

const controller = require("../userController");

// Helper to create mock req/res
function mockReqRes() {
  const req = { body: {} };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return { req, res };
}

beforeEach(() => {
  jest.clearAllMocks();
  // Restore crypto mocks after clearMocks
  crypto.randomBytes.mockReturnValue({
    toString: jest.fn().mockReturnValue("mock-reset-token-hex-32bytes"),
  });
  crypto.createHash.mockReturnValue({
    update: jest.fn().mockReturnThis(),
    digest: jest.fn().mockReturnValue("hashed-token"),
  });
});

// ======================================================================
// register()
// ======================================================================

describe("register() — Input Validation & NoSQL Injection", () => {
  test("returns 400 when name is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com", password: "password123" };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Name is required" });
  });

  test("returns 400 when email is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { name: "Test User", password: "password123" };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Email is required" });
  });

  test("returns 400 when password is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { name: "Test User", email: "test@test.com" };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Password is required" });
  });

  test("returns 400 when email format is invalid", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "not-an-email",
      password: "password123",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Please provide a valid email address",
    });
  });

  test("returns 400 when email is missing @ symbol", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "userexample.com",
      password: "password123",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Please provide a valid email address",
    });
  });

  // Empty password is caught by the "Password is required" check (falsy check)
  // before reaching the length check
  test("returns 400 when password is empty", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "test@test.com",
      password: "",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Password is required" });
  });

  test("returns 400 when password is too short (< 6 chars)", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "test@test.com",
      password: "12345",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Password must be at least 6 characters",
    });
  });

  test("returns 400 when name is too long (> 100 chars)", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "A".repeat(101),
      email: "test@test.com",
      password: "password123",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Name is too long" });
  });

  // ── NoSQL Injection: non-string values ────────────────────────────

  test("returns 400 when email is an object (NoSQL $ne injection)", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: { $ne: "" },
      password: "password123",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Email is required" });
  });

  test("returns 400 when password is an object (NoSQL injection)", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "test@test.com",
      password: { $exists: true },
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Password is required" });
  });

  test("returns 400 when name is a number", async () => {
    const { req, res } = mockReqRes();
    req.body = {
      name: 12345,
      email: "test@test.com",
      password: "password123",
    };

    await controller.register(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Name is required" });
  });

  test("calls User.create when all fields are valid", async () => {
    User.findOne.mockResolvedValue(null);
    bcrypt.hash.mockResolvedValue("hashed-password-abc");
    User.create.mockResolvedValue({
      toObject: () => ({
        _id: "new-id",
        name: "Test User",
        email: "test@test.com",
        password: "hashed-password-abc",
        role: "user",
      }),
    });

    const { req, res } = mockReqRes();
    req.body = {
      name: "Test User",
      email: "test@test.com",
      password: "password123",
    };

    await controller.register(req, res);

    expect(bcrypt.hash).toHaveBeenCalledWith("password123", 10);
    expect(User.create).toHaveBeenCalledWith({
      name: "Test User",
      email: "test@test.com",
      password: "hashed-password-abc",
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      message: "User created",
      user: expect.objectContaining({
        _id: "new-id",
        name: "Test User",
        email: "test@test.com",
      }),
    });
    // Password should NOT be in the response
    expect(res.json.mock.calls[0][0].user.password).toBeUndefined();
  });
});

// ======================================================================
// login()
// ======================================================================

describe("login() — NoSQL Injection & Error Messages", () => {
  test("returns 400 when email is an object (NoSQL $ne injection)", async () => {
    const { req, res } = mockReqRes();
    req.body = { email: { $ne: "" }, password: "anything" };

    await controller.login(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Email is required" });
    expect(User.findOne).not.toHaveBeenCalled();
  });

  test("returns 400 when password is a number (non-string)", async () => {
    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com", password: 12345 };

    await controller.login(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Password is required" });
    expect(User.findOne).not.toHaveBeenCalled();
  });

  test("returns 401 with generic message when user not found", async () => {
    User.findOne.mockResolvedValue(null);

    const { req, res } = mockReqRes();
    req.body = { email: "nonexistent@test.com", password: "password123" };

    await controller.login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid email or password",
    });
  });

  test("returns 401 with generic message when password is wrong", async () => {
    User.findOne.mockResolvedValue({
      _id: "user123",
      email: "test@test.com",
      password: "hashed-password",
      role: "user",
      toObject: () => ({
        _id: "user123",
        email: "test@test.com",
        password: "hashed-password",
        role: "user",
      }),
    });
    bcrypt.compare.mockResolvedValue(false);

    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com", password: "wrongpassword" };

    await controller.login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid email or password",
    });
  });

  test("returns token and user data on successful login", async () => {
    const mockUser = {
      _id: "user123",
      name: "Test User",
      email: "test@test.com",
      password: "hashed-password",
      role: "user",
      toObject: function () {
        return {
          _id: this._id,
          name: this.name,
          email: this.email,
          password: this.password,
          role: this.role,
        };
      },
    };
    User.findOne.mockResolvedValue(mockUser);
    bcrypt.compare.mockResolvedValue(true);
    jwt.sign.mockReturnValue("mock-jwt-token");

    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com", password: "correctpassword" };

    await controller.login(req, res);

    expect(jwt.sign).toHaveBeenCalledWith(
      { id: "user123", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );
    expect(res.json).toHaveBeenCalledWith({
      message: "Login successful",
      token: "mock-jwt-token",
      user: expect.objectContaining({
        _id: "user123",
        name: "Test User",
        email: "test@test.com",
      }),
    });
  });
});

// ======================================================================
// forgotPassword()
// ======================================================================

describe("forgotPassword() — User Enumeration Prevention", () => {
  test("returns 400 when email is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = {};

    await controller.forgotPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Email is required" });
  });

  test("returns 400 when email format is invalid", async () => {
    const { req, res } = mockReqRes();
    req.body = { email: "not-an-email" };

    await controller.forgotPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Please provide a valid email address",
    });
  });

  test("returns 400 when email is an object (NoSQL injection)", async () => {
    const { req, res } = mockReqRes();
    req.body = { email: { $ne: "" } };

    await controller.forgotPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Email is required" });
    expect(User.findOne).not.toHaveBeenCalled();
  });

  test("returns 200 with generic message when email does NOT exist", async () => {
    User.findOne.mockResolvedValue(null);

    const { req, res } = mockReqRes();
    req.body = { email: "nonexistent@test.com" };

    await controller.forgotPassword(req, res);

    // The controller calls res.json() directly (without explicit res.status())
    // Express defaults to 200 when no status was set
    expect(res.json).toHaveBeenCalledWith({
      message:
        "If an account with that email address exists, a password reset link has been sent. Please check your inbox (and spam folder).",
    });
    expect(nodemailer.createTransport().sendMail).not.toHaveBeenCalled();
  });

  test("returns 200 with the SAME generic message when email DOES exist", async () => {
    User.findOne.mockResolvedValue({
      _id: "user123",
      email: "test@test.com",
      name: "Test User",
      password: "hashed",
      save: jest.fn().mockResolvedValue(true),
    });

    // nodemailer is already set up by the jest.mock factory to return
    // sendMail that resolves with messageId. No need to reconfigure.

    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com" };

    await controller.forgotPassword(req, res);

    // Same status AND same message as the non-existent case
    expect(res.json).toHaveBeenCalledWith({
      message:
        "If an account with that email address exists, a password reset link has been sent. Please check your inbox (and spam folder).",
    });
  });

  test("returns 200 even when email sending fails (swallows error)", async () => {
    User.findOne.mockResolvedValue({
      _id: "user123",
      email: "test@test.com",
      save: jest.fn().mockResolvedValue(true),
    });

    // Override the default mock to return no messageId (simulates send failure)
    nodemailer.createTransport().sendMail.mockResolvedValue({
      messageId: null,
    });

    const { req, res } = mockReqRes();
    req.body = { email: "test@test.com" };

    await controller.forgotPassword(req, res);

    // Should still return 200 with generic message (not 500)
    expect(res.json).toHaveBeenCalledWith({
      message:
        "If an account with that email address exists, a password reset link has been sent. Please check your inbox (and spam folder).",
    });
  });
});

// ======================================================================
// resetPassword()
// ======================================================================

describe("resetPassword() — Input Validation & NoSQL Injection", () => {
  test("returns 400 when token is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { password: "newpassword123" };

    await controller.resetPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Token and new password are required",
    });
  });

  test("returns 400 when password is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { token: "some-token" };

    await controller.resetPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Token and new password are required",
    });
  });

  test("returns 400 when password is too short", async () => {
    const { req, res } = mockReqRes();
    req.body = { token: "some-token", password: "12345" };

    await controller.resetPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Password must be at least 6 characters",
    });
  });

  test("returns 400 when token is an object (NoSQL injection)", async () => {
    const { req, res } = mockReqRes();
    req.body = { token: { $regex: ".*" }, password: "newpassword123" };

    await controller.resetPassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Token and new password are required",
    });
    expect(User.findOne).not.toHaveBeenCalled();
  });
});
