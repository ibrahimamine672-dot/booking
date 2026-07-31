const router = require("express").Router();
const controller = require("../controllers/destinationController");
const { protect, adminOnly } = require("../middleware/authMiddleware");

// CREATE — admin only (prevents privilege escalation)
router.post("/", protect, adminOnly, controller.createDestination);

// GET ALL — public browsing
router.get("/", controller.getDestinations);

// GET ONE — public browsing
router.get("/:id", controller.getDestination);

// DELETE — admin only (prevents privilege escalation)
router.delete("/:id", protect, adminOnly, controller.deleteDestination);

module.exports = router;