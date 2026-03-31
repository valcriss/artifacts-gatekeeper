import { createHash } from "node:crypto";

export const hashPassword = (value: string) =>
  createHash("sha256").update(value).digest("hex");

