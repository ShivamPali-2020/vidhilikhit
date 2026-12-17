import { describe, expect, it } from "vitest";
import { memberColumns } from "./team-data";

describe("the Team page's changes", () => {
  it("writes only what changed, as admin_emails columns", () => {
    expect(memberColumns({ name: "  Priya " })).toEqual({ name: "Priya" });
    expect(memberColumns({ notify: false })).toEqual({ notify: false });
    expect(memberColumns({ urgentPush: false })).toEqual({ urgent_push: false });
    expect(memberColumns({ weeklyEmail: true, weeklyLocale: "mr" })).toEqual({ weekly_email: true, weekly_locale: "mr" });
    expect(memberColumns({})).toEqual({});
  });
});
