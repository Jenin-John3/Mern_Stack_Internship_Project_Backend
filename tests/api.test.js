process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/pulseworks_test";
process.env.JWT_SECRET = "test-secret";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";

const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../src/models/User");
jest.mock("../src/models/Task");
jest.mock("../src/models/Activity");

const User = require("../src/models/User");
const Task = require("../src/models/Task");
const Activity = require("../src/models/Activity");
const app = require("../src/app");

function fakeQuery(data) {
  const query = {
    select: jest.fn(() => Promise.resolve(data)),
    sort: jest.fn(() => query),
    limit: jest.fn(() => query),
    populate: jest.fn(() => Promise.resolve(data)),
    then: (resolve, reject) => Promise.resolve(data).then(resolve, reject),
  };
  return query;
}

const adminId = "507f1f77bcf86cd799439011";
const memberId = "507f1f77bcf86cd799439022";

function createCookie(id, role) {
  const token = jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "1d" });
  return [`token=${token}`];
}

describe("PulseWorks API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Register API", () => {
    test("registers a new user with valid data", async () => {
      User.findOne.mockResolvedValue(null);
      User.countDocuments.mockResolvedValue(0);
      User.create.mockResolvedValue({
        _id: adminId,
        name: "Alice",
        email: "alice@example.com",
        role: "admin",
        title: "",
        isActive: true,
      });

      const res = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "Password123",
      });

      expect(res.status).toBe(201);
      expect(res.body.user.email).toBe("alice@example.com");
      expect(res.headers["set-cookie"]).toBeDefined();
    });

    test("fails when email is already registered", async () => {
      User.findOne.mockResolvedValue({ _id: adminId, email: "alice@example.com" });

      const res = await request(app).post("/api/auth/register").send({
        name: "Alice",
        email: "alice@example.com",
        password: "Password123",
      });

      expect(res.status).toBe(409);
    });

    test("fails when email or password is invalid", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "A",
        email: "bad-email",
        password: "123",
      });

      expect(res.status).toBe(400);
    });
  });

  describe("Login API", () => {
    test("logs in with valid email and password", async () => {
      const user = {
        _id: memberId,
        name: "Bob",
        email: "bob@example.com",
        role: "member",
        isActive: true,
        checkPassword: jest.fn().mockResolvedValue(true),
        save: jest.fn().mockResolvedValue(true),
      };
      User.findOne.mockReturnValue(fakeQuery(user));

      const res = await request(app).post("/api/auth/login").send({
        email: "bob@example.com",
        password: "Password123",
      });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe("bob@example.com");
      expect(res.headers["set-cookie"]).toBeDefined();
    });

    test("fails when password is wrong", async () => {
      const user = {
        _id: memberId,
        email: "bob@example.com",
        isActive: true,
        checkPassword: jest.fn().mockResolvedValue(false),
      };
      User.findOne.mockReturnValue(fakeQuery(user));

      const res = await request(app).post("/api/auth/login").send({
        email: "bob@example.com",
        password: "WrongPassword1",
      });

      expect(res.status).toBe(401);
    });

    test("fails when email is missing or invalid", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "not-valid",
        password: "",
      });

      expect(res.status).toBe(400);
    });
  });

  describe("Dashboard API", () => {
    test("gets logged-in user info", async () => {
      User.findById.mockResolvedValue({
        _id: memberId,
        name: "Bob",
        email: "bob@example.com",
        role: "member",
        isActive: true,
      });

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", createCookie(memberId, "member"));

      expect(res.status).toBe(200);
      expect(res.body.user.name).toBe("Bob");
    });

    test("gets dashboard task stats for a member", async () => {
      User.findById.mockResolvedValue({
        _id: memberId,
        name: "Bob",
        role: "member",
        isActive: true,
      });
      Task.aggregate.mockResolvedValue([
        { _id: "Pending", count: 2 },
        { _id: "Completed", count: 3 },
      ]);
      Task.countDocuments.mockResolvedValue(1);
      Task.find
        .mockReturnValueOnce(fakeQuery([{ _id: "t1", title: "Task 1" }]))
        .mockReturnValueOnce(fakeQuery([{ _id: "t2", title: "Task 2" }]));

      const res = await request(app)
        .get("/api/tasks/stats")
        .set("Cookie", createCookie(memberId, "member"));

      expect(res.status).toBe(200);
      expect(res.body.scope).toBe("personal");
      expect(res.body.counts.total).toBe(5);
      expect(res.body.overdue).toBe(1);
    });

    test("fails when user is not logged in", async () => {
      const res = await request(app).get("/api/tasks/stats");

      expect(res.status).toBe(401);
    });
  });

  describe("Analytics API", () => {
    test("gets workspace analytics for admin", async () => {
      User.findById.mockResolvedValue({
        _id: adminId,
        name: "Alice",
        role: "admin",
        isActive: true,
      });
      Task.aggregate
        .mockResolvedValueOnce([{ _id: "Pending", count: 4 }])
        .mockResolvedValueOnce([{ _id: memberId, name: "Bob", open: 2 }]);
      Task.countDocuments.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
      User.countDocuments.mockResolvedValueOnce(3).mockResolvedValueOnce(3);
      Task.find.mockReturnValueOnce(fakeQuery([])).mockReturnValueOnce(fakeQuery([]));

      const res = await request(app)
        .get("/api/tasks/stats")
        .set("Cookie", createCookie(adminId, "admin"));

      expect(res.status).toBe(200);
      expect(res.body.scope).toBe("workspace");
      expect(res.body.workspace.totalUsers).toBe(3);
    });

    test("gets user workload analytics for admin", async () => {
      User.findById.mockResolvedValue({
        _id: adminId,
        name: "Alice",
        role: "admin",
        isActive: true,
      });
      User.find.mockReturnValue(
        fakeQuery([{ _id: memberId, name: "Bob", email: "bob@example.com", role: "member", isActive: true }])
      );
      Task.aggregate.mockResolvedValue([{ _id: memberId, total: 5, open: 2 }]);

      const res = await request(app)
        .get("/api/users")
        .set("Cookie", createCookie(adminId, "admin"));

      expect(res.status).toBe(200);
      expect(res.body.users[0].taskCount).toBe(5);
      expect(res.body.users[0].openCount).toBe(2);
    });

    test("fails when a normal member tries to access admin analytics", async () => {
      User.findById.mockResolvedValue({
        _id: memberId,
        name: "Bob",
        role: "member",
        isActive: true,
      });

      const res = await request(app)
        .get("/api/users")
        .set("Cookie", createCookie(memberId, "member"));

      expect(res.status).toBe(403);
    });

    test("fails when task id is invalid", async () => {
      User.findById.mockResolvedValue({
        _id: adminId,
        name: "Alice",
        role: "admin",
        isActive: true,
      });

      const res = await request(app)
        .get("/api/tasks/bad-id")
        .set("Cookie", createCookie(adminId, "admin"));

      expect(res.status).toBe(400);
    });
  });
});
