const jwt = require("jsonwebtoken");

const protect = (req, res, next) => {
  try {
    // ناخدو header
    const authHeader = req.headers.authorization;

    // خاص يكون Bearer TOKEN
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "No token provided"
      });
    }

    // نحيدو Bearer
    const token = authHeader.split(" ")[1];

    // نتحققو من token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // نخزنو user info
    req.user = decoded;

    // نكملو للcontroller
    next();

  } catch (error) {
    res.status(401).json({
      message: "Invalid token"
    });
  }
};

/**
 * Middleware that restricts access to admin users only.
 * Must be used AFTER the `protect` middleware so that `req.user` is populated.
 */
const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
};

module.exports = protect;
module.exports.adminOnly = adminOnly;