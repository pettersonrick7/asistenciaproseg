import { describe, expect, it } from "vitest";

import {
  homePathForRole,
  isAdminRole,
  isAppRole,
  navigationForRole,
} from "@/lib/auth/permissions";

describe("permissions", () => {
  it("recognizes roles", () => {
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("rh")).toBe(false);
    expect(isAppRole("supervisor")).toBe(true);
    expect(isAppRole("owner")).toBe(false);
    expect(isAppRole(null)).toBe(false);
  });
});

describe("homePathForRole", () => {
  it("sends each role to its landing page", () => {
    expect(homePathForRole("admin")).toBe("/admin");
    expect(homePathForRole("rh")).toBe("/admin");
    expect(homePathForRole("supervisor")).toBe("/supervisor/team");
    expect(homePathForRole("employee")).toBe("/clock");
  });
});

describe("navigationForRole", () => {
  it("never exposes admin links to a supervisor", () => {
    const hrefs = navigationForRole("supervisor")
      .flatMap((group) => group.items)
      .map((item) => item.href);

    expect(hrefs).toContain("/supervisor/team");
    expect(hrefs).toContain("/supervisor/incidents");
    expect(hrefs).not.toContain("/admin");
    expect(hrefs).not.toContain("/admin/employees");
  });

  it("shows shared configuration routes to admin and RH", () => {
    const rhHrefs = navigationForRole("rh")
      .flatMap((group) => group.items)
      .map((item) => item.href);
    const adminHrefs = navigationForRole("admin")
      .flatMap((group) => group.items)
      .map((item) => item.href);

    expect(rhHrefs).toContain("/admin");
    expect(rhHrefs).toContain("/admin/assignments");
    expect(rhHrefs).toContain("/admin/sites");
    expect(rhHrefs).toContain("/admin/schedules");
    expect(rhHrefs).not.toContain("/admin/employees");
    expect(adminHrefs).toContain("/admin/employees");
  });

  it("shows employee navigation only to employees", () => {
    const hrefs = navigationForRole("employee")
      .flatMap((group) => group.items)
      .map((item) => item.href);

    expect(hrefs).toEqual(["/clock", "/history", "/incidents"]);
  });
});
