import { describe, expect, it } from "vitest";
import { joinWords, meetingLink, meetingPlatform } from "./meet";

describe("meetingLink", () => {
  it("keeps Google Meet links in their plain form", () => {
    expect(meetingLink(" meet.google.com/ABC-DEFG-HIJ?authuser=1 ")).toBe("https://meet.google.com/abc-defg-hij");
  });

  it("takes any https link, adding https:// when it's missing", () => {
    expect(meetingLink("https://us02web.zoom.us/j/8123456789?pwd=abc")).toBe("https://us02web.zoom.us/j/8123456789?pwd=abc");
    expect(meetingLink("zoom.us/j/8123456789")).toBe("https://zoom.us/j/8123456789");
    expect(meetingLink("https://teams.microsoft.com/l/meetup-join/19%3ameeting")).toBe("https://teams.microsoft.com/l/meetup-join/19%3ameeting");
  });

  it("refuses anything that isn't a plain https web address", () => {
    for (const input of [
      "",
      "   ",
      "http://zoom.us/j/1",
      "javascript:alert(1)",
      "mailto:a@b.com",
      "ftp://example.com/x",
      "https://localhost/meet",
      "https://user:pass@zoom.us/j/1",
      "zoom us/j/1",
      `https://example.com/${"a".repeat(300)}`,
    ]) {
      expect(meetingLink(input)).toBeNull();
    }
  });
});

describe("meetingPlatform and joinWords", () => {
  const labels = { meet: "Join Google Meet", on: "Join {platform}", link: "Join the meeting" };

  it("names the platform a link opens", () => {
    expect(meetingPlatform("https://meet.google.com/abc-defg-hij")).toBe("meet");
    expect(meetingPlatform("https://us02web.zoom.us/j/1")).toBe("zoom");
    expect(meetingPlatform("https://teams.microsoft.com/l/x")).toBe("teams");
    expect(meetingPlatform("https://notzoom.us.example.com/j/1")).toBe("other");
    expect(meetingPlatform("not a link")).toBe("other");
  });

  it("says Join on the right platform", () => {
    expect(joinWords("https://meet.google.com/abc-defg-hij", labels)).toBe("Join Google Meet");
    expect(joinWords("https://zoom.us/j/1", labels)).toBe("Join Zoom");
    expect(joinWords("https://teams.live.com/meet/1", labels)).toBe("Join Microsoft Teams");
    expect(joinWords("https://whereby.com/siddhesh", labels)).toBe("Join the meeting");
  });
});
