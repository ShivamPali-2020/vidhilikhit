import { describe, expect, it } from "vitest";
import { cleanHandle, profileUrl } from "./social";

describe("a reviewer's social account", () => {
  it("takes a handle as typed: with or without @, spaces around", () => {
    expect(cleanHandle("instagram", "  @asha.patil ")).toBe("asha.patil");
    expect(cleanHandle("x", "asha_p")).toBe("asha_p");
    expect(cleanHandle("instagram", "")).toBeNull();
  });

  it("takes the handle out of a pasted profile link, for each network", () => {
    expect(cleanHandle("instagram", "https://www.instagram.com/asha.patil/?igsh=abc")).toBe("asha.patil");
    expect(cleanHandle("facebook", "https://facebook.com/asha.patil.9")).toBe("asha.patil.9");
    expect(cleanHandle("facebook", "https://www.facebook.com/profile.php?id=100012345")).toBe("100012345");
    expect(cleanHandle("youtube", "https://www.youtube.com/@AshaSings")).toBe("AshaSings");
    expect(cleanHandle("x", "https://twitter.com/asha_p")).toBe("asha_p");
    expect(cleanHandle("x", "https://x.com/asha_p/status/1")).toBe("asha_p");
    expect(cleanHandle("linkedin", "https://www.linkedin.com/in/asha-patil-123/")).toBe("asha-patil-123");
  });

  it("refuses what isn't a handle", () => {
    expect(cleanHandle("instagram", "asha patil")).toBeNull();
    expect(cleanHandle("instagram", "<script>")).toBeNull();
    expect(cleanHandle("instagram", "a".repeat(61))).toBeNull();
  });

  it("links to the profile", () => {
    expect(profileUrl("instagram", "asha.patil")).toBe("https://www.instagram.com/asha.patil/");
    expect(profileUrl("youtube", "AshaSings")).toBe("https://www.youtube.com/@AshaSings");
    expect(profileUrl("linkedin", "asha-patil-123")).toBe("https://www.linkedin.com/in/asha-patil-123");
    expect(profileUrl("x", "asha_p")).toBe("https://x.com/asha_p");
    expect(profileUrl("facebook", "asha.patil.9")).toBe("https://www.facebook.com/asha.patil.9");
  });
});
