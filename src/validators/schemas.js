// Zod schemas describe what valid request data looks like.
const { z } = require("zod");

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "must be a valid id");
const password = z.string().min(8, "must be at least 8 characters").max(72, "is too long");

const registerSchema = z.object({
  name: z.string().trim().min(2, "must be at least 2 characters").max(60),
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: password.regex(/[A-Za-z]/, "must contain a letter").regex(/\d/, "must contain a number"),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: z.string().min(1, "is required").max(72),
});

const PRIORITIES = ["Low", "Medium", "High"];
const STATUSES = ["Pending", "In Progress", "Completed"];

// Due date comes as "YYYY-MM-DD" from the date input, or empty to clear it.
const dueDate = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date"), z.literal(""), z.null()])
  .optional();

const createTaskSchema = z.object({
  title: z.string().trim().min(3, "must be 3-120 characters").max(120, "must be 3-120 characters"),
  description: z.string().trim().max(4000).optional().default(""),
  priority: z.enum(PRIORITIES).optional().default("Medium"),
  status: z.enum(STATUSES).optional().default("Pending"),
  dueDate,
  assignedTo: z.union([objectId, z.literal(""), z.null()]).optional(),
});

const updateTaskSchema = createTaskSchema.partial().extend({
  description: z.string().trim().max(4000).optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(STATUSES).optional(),
});

const assignSchema = z.object({
  assignedTo: z.union([objectId, z.null()]),
});

const updateUserSchema = z
  .object({
    role: z.enum(["admin", "member"]).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.role !== undefined || data.isActive !== undefined, "Nothing to update");

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "must be at least 2 characters").max(60),
  title: z.string().trim().max(60).optional().default(""),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "is required"),
  newPassword: password.regex(/[A-Za-z]/, "must contain a letter").regex(/\d/, "must contain a number"),
});

module.exports = {
  objectId,
  registerSchema,
  loginSchema,
  createTaskSchema,
  updateTaskSchema,
  assignSchema,
  updateUserSchema,
  updateProfileSchema,
  changePasswordSchema,
};
