const jwt = require("jsonwebtoken");

// We require the middleware but mock jwt.verify before each test
let protect, adminOnly;

beforeAll(() => {
  // Set a test JWT secret before requiring the middleware
  process.env.JWT_SECRET = "test-jwt-secret-for-unit-tests";
  const authMiddleware = require("../authMiddleware");
  protect = authMiddleware;
  adminOnly = authMiddleware.adminOnly;
});

afterAll(() => {
  delete process.env.JWT_SECRET;
});

// ======================================================================
// protect() middleware
// ======================================================================

describe("protect middleware", () => {
  let req, res, next;

  beforeEach(() => {
    req = {
      headers: {},
      user: undefined,
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
  });

  // ── Missing Authorization header ──────────────────────────────────

  test("returns 401 when no Authorization header is present", () => {
    protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "No token provided" });
    expect(next).not.toHaveBeenCalled();
  });

  // ── Missing Bearer prefix ─────────────────────────────────────────

  test("returns 401 when Authorization header does not start with Bearer", () => {
    req.headers.authorization = "Token abc123";

    protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: "No token provided",
    });
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 401 when Authorization header is just 'Bearer' with no token", () => {
    req.headers.authorization = "Bearer ";

    protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid token",
    });
    expect(next).not.toHaveBeenCalled();
  });

  // ── Invalid token ─────────────────────────────────────────────────

  test("returns 401 when token is invalid", () => {
    req.headers.authorization = "Bearer this-is-not-a-valid-jwt";

    protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Invalid token" });
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 401 when token is expired", () => {
    // Sign a token that expired 1 hour ago
    const expiredToken = jwt.sign(
      { id: "user123", role: "user" },
      process.env.JWT_SECRET,
      { expiresIn: "0s" }
    );
    req.headers.authorization = `Bearer ${expiredToken}`;

    protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Invalid token" });
    expect(next).not.toHaveBeenCalled();
  });

  // ── Valid token ───────────────────────────────────────────────────

  test("calls next() and sets req.user when token is valid", () => {
    const payload = { id: "user123", role: "user" };
    const validToken = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });
    req.headers.authorization = `Bearer ${validToken}`;

    protect(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeDefined();
    expect(req.user.id).toBe("user123");
    expect(req.user.role).toBe("user");
  });

  test("preserves the user role from JWT payload", () => {
    const payload = { id: "admin99", role: "admin" };
    const validToken = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });
    req.headers.authorization = `Bearer ${validToken}`;

    protect(req, res, next);

    expect(req.user.role).toBe("admin");
  });
});

// ======================================================================
// adminOnly() middleware
// ======================================================================

describe("adminOnly middleware", () => {
  let req, res, next;

  beforeEach(() => {
    req = { user: null };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    next = jest.fn();
  });

  // ── No user object ────────────────────────────────────────────────

  test("returns 403 when req.user is not set", () => {
    req.user = undefined;

    adminOnly(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: "Admin access required",
    });
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 403 when req.user is null", () => {
    req.user = null;

    adminOnly(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: "Admin access required",
    });
    expect(next).not.toHaveBeenCalled();
  });

  // ── Non-admin user ────────────────────────────────────────────────

  test("returns 403 when user role is 'user'", () => {
    req.user = { id: "abc", role: "user" };

    adminOnly(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 403 when user role is undefined", () => {
    req.user = { id: "abc" }; // no role field

    adminOnly(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test("returns 403 when user role is an empty string", () => {
    req.user = { id: "abc", role: "" };

    adminOnly(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  // ── Admin user ────────────────────────────────────────────────────

  test("calls next() when user role is 'admin'", () => {
    req.user = { id: "admin99", role: "admin" };

    adminOnly(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test("calls next() for admin users regardless of ID", () => {
    req.user = { id: "anything", role: "admin" };

    adminOnly(req, res, next);

    expect(next).toHaveBeenCalled();
  });
});
