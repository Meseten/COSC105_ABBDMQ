import { describe, expect, it } from "vitest";
import { photoProblem } from "../photos";

function fakeFile(type: string, size: number): File {
  return { type, size } as File;
}

describe("photoProblem", () => {
  it("accepts JPG, PNG and WebP below the limit", () => {
    expect(photoProblem(fakeFile("image/jpeg", 1_000))).toBeNull();
    expect(photoProblem(fakeFile("image/png", 8_000_000))).toBeNull();
    expect(photoProblem(fakeFile("image/webp", 2_000))).toBeNull();
  });

  it("rejects GIFs now that every upload is re-encoded", () => {
    expect(photoProblem(fakeFile("image/gif", 1_000))).toMatch(/JPG, PNG or WebP/);
  });

  it("rejects other file types and oversized photos", () => {
    expect(photoProblem(fakeFile("image/svg+xml", 1_000))).toMatch(/JPG, PNG or WebP/);
    expect(photoProblem(fakeFile("image/jpeg", 8_000_001))).toMatch(/8MB/);
  });
});
