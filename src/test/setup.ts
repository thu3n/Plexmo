import "@testing-library/jest-dom";
import { vi } from "vitest";

// next/font is a compile-time transform; under vitest it is just a class name.
vi.mock("next/font/google", () => ({
    Big_Shoulders: () => ({ className: "font-story", variable: "font-story-var", style: { fontFamily: "story" } }),
}));
