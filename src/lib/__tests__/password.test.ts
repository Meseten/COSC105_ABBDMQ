import { describe, expect, it } from "vitest";
import { PASSWORD_HINT, friendlyPasswordError, passwordProblem } from "../password";

describe("passwordProblem", () => {
  it("accepts a password that meets the hosted policy", () => {
    expect(passwordProblem("Plums-in-the-basket1!")).toBeNull();
  });

  it("asks for length first", () => {
    expect(passwordProblem("Aa1!")).toBe("Use at least 8 characters.");
  });

  it("names the missing character class", () => {
    expect(passwordProblem("plums-in-the-basket1!")).toBe("Add an uppercase letter.");
    expect(passwordProblem("PLUMS-IN-THE-BASKET1!")).toBe("Add a lowercase letter.");
    expect(passwordProblem("Plums-in-the-basket!!")).toBe("Add a number.");
    expect(passwordProblem("Plumsinthebasket1")).toBe("Add a symbol, like ! or #.");
  });
});

describe("friendlyPasswordError", () => {
  it("replaces the server's long policy text", () => {
    expect(
      friendlyPasswordError(
        "Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789",
      ),
    ).toBe(PASSWORD_HINT);
  });

  it("leaves unrelated errors alone", () => {
    expect(friendlyPasswordError("Invalid login credentials")).toBeNull();
  });
});
