// Mock dependencies
jest.mock("stripe");
jest.mock("../../models/Destination");
jest.mock("mongoose", () => {
  const actual = jest.requireActual("mongoose");
  return {
    ...actual,
    Types: {
      ObjectId: {
        isValid: jest.fn(),
      },
    },
  };
});

const stripe = require("stripe");
const mongoose = require("mongoose");
const Destination = require("../../models/Destination");
const controller = require("../paymentController");

function mockReqRes() {
  const req = { body: {}, user: { id: "user123" } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return { req, res };
}

describe("checkout() — Price Verification", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = "sk_test_mock123456789";
  });

  afterEach(() => {
    // Ensure spies are always cleaned up
    jest.restoreAllMocks();
  });

  // ── Input validation ─────────────────────────────────────────────

  test("returns 400 when items is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { totalAmount: 100 };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "No items provided for checkout",
    });
  });

  test("returns 400 when items is an empty array", async () => {
    const { req, res } = mockReqRes();
    req.body = { items: [], totalAmount: 100 };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "No items provided for checkout",
    });
  });

  test("returns 400 when totalAmount is missing", async () => {
    const { req, res } = mockReqRes();
    req.body = { items: [{ name: "Test" }] };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid total amount",
    });
  });

  test("returns 400 when totalAmount is zero", async () => {
    const { req, res } = mockReqRes();
    req.body = { items: [{ name: "Test" }], totalAmount: 0 };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid total amount",
    });
  });

  test("returns 400 when totalAmount is negative", async () => {
    const { req, res } = mockReqRes();
    req.body = { items: [{ name: "Test" }], totalAmount: -50 };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid total amount",
    });
  });

  // ── Destination ID validation ─────────────────────────────────────

  test("returns 400 when destinationId is an invalid ObjectId format", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(false);

    const { req, res } = mockReqRes();
    req.body = {
      items: [{ name: "Marrakech", price: 4500, quantity: 1 }],
      totalAmount: 4500,
      destinationId: "not-a-valid-id",
    };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid destination ID",
    });
    // Should NOT query the database with invalid ID
    expect(Destination.findById).not.toHaveBeenCalled();
  });

  test("returns 404 when destination is not found in the database", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(true);
    Destination.findById.mockResolvedValue(null);

    const { req, res } = mockReqRes();
    req.body = {
      items: [{ name: "Unknown", price: 100, quantity: 1 }],
      totalAmount: 100,
      destinationId: "507f1f77bcf86cd799439011",
    };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      message: "Destination not found",
    });
    expect(Destination.findById).toHaveBeenCalledWith(
      "507f1f77bcf86cd799439011"
    );
  });

  // ── Price manipulation prevention ─────────────────────────────────

  test("returns 400 when totalAmount does not match the destination price", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(true);
    Destination.findById.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      name: "Marrakech",
      price: 4500, // Actual database price
    });

    const { req, res } = mockReqRes();
    req.body = {
      items: [{ name: "Marrakech", price: 1, quantity: 1 }],
      totalAmount: 1, // ← Attacker changed from $4500 to $1
      destinationId: "507f1f77bcf86cd799439011",
    };

    await controller.checkout(req, res);

    // Should reject the manipulated price
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Price verification failed. Please refresh and try again.",
    });
    // The Stripe payment intent should NOT be created
    expect(stripe().paymentIntents.create).not.toHaveBeenCalled();
  });

  test("returns 400 when totalAmount is slightly lower than destination price", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(true);
    Destination.findById.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      name: "Paris",
      price: 1299,
    });

    const { req, res } = mockReqRes();
    req.body = {
      items: [{ name: "Paris", price: 1299, quantity: 2 }],
      totalAmount: 2597, // Should be 2598 (1299 * 2) — off by $1
      destinationId: "507f1f77bcf86cd799439011",
    };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: "Price verification failed. Please refresh and try again.",
    });
    expect(stripe().paymentIntents.create).not.toHaveBeenCalled();
  });

  test("accepts totalAmount that matches destination price for multiple persons", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(true);
    Destination.findById.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      name: "Marrakech",
      price: 4500,
    });

    // Mock successful Stripe payment intent creation
    stripe.mockReturnValue({
      paymentIntents: {
        create: jest.fn().mockResolvedValue({
          id: "pi_mock123",
          client_secret: "pi_mock123_secret_abc",
          clientSecret: "pi_mock123_secret_abc",
          amount: 900000, // $9000 in cents
          currency: "usd",
        }),
      },
    });

    const { req, res } = mockReqRes();
    req.body = {
      items: [
        { name: "Marrakech", price: 4500, quantity: 2 },
      ],
      totalAmount: 9000, // 4500 * 2 — correctly calculated
      currency: "USD",
      destinationId: "507f1f77bcf86cd799439011",
    };

    await controller.checkout(req, res);

    // Stripe should be called with the correct amount
    expect(stripe().paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 900000, // $9000 in cents
        currency: "usd",
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        clientSecret: "pi_mock123_secret_abc",
        amount: 9000,
      })
    );
  });

  test("accepts totalAmount with exact match for single person", async () => {
    mongoose.Types.ObjectId.isValid.mockReturnValue(true);
    Destination.findById.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      name: "Chefchaouen",
      price: 3200,
    });

    stripe.mockReturnValue({
      paymentIntents: {
        create: jest.fn().mockResolvedValue({
          id: "pi_mock456",
          client_secret: "pi_mock456_secret_def",
          clientSecret: "pi_mock456_secret_def",
          amount: 320000,
          currency: "usd",
        }),
      },
    });

    const { req, res } = mockReqRes();
    req.body = {
      items: [{ name: "Chefchaouen", price: 3200, quantity: 1 }],
      totalAmount: 3200, // Exact match — should pass
      currency: "USD",
      destinationId: "507f1f77bcf86cd799439011",
    };

    await controller.checkout(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(stripe().paymentIntents.create).toHaveBeenCalled();
  });

  // ── No destinationId (LocalMarketplace) should proceed without price check ──

  test("proceeds without price verification when no destinationId", async () => {
    stripe.mockReturnValue({
      paymentIntents: {
        create: jest.fn().mockResolvedValue({
          id: "pi_marketplace",
          client_secret: "pi_marketplace_secret",
          clientSecret: "pi_marketplace_secret",
          amount: 5000,
          currency: "usd",
        }),
      },
    });

    const { req, res } = mockReqRes();
    req.body = {
      items: [
        { name: "Espresso", price: 15, quantity: 2 },
        { name: "Croissant", price: 8, quantity: 1 },
      ],
      totalAmount: 38,
      currency: "USD",
      // No destinationId — LocalMarketplace flow
    };

    await controller.checkout(req, res);

    // Should create the payment intent without destination lookup
    expect(Destination.findById).not.toHaveBeenCalled();
    expect(stripe().paymentIntents.create).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
