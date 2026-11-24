import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const protectedAdminRoutes = [
  "/admin",
  "/admin/employees",
  "/admin/payroll/employees",
  "/admin/payroll/weeks",
  "/admin/payroll/parameters",
  "/admin/reports",
  "/admin/audit",
] as const;

test.describe("authenticated Admin smoke", () => {
  test.skip(
    !ADMIN_EMAIL || !ADMIN_PASSWORD,
    "ADMIN_EMAIL and ADMIN_PASSWORD are required for authenticated smoke tests.",
  );

  test("logs in and opens every Admin-only operational surface", async ({ page }) => {
    test.setTimeout(120_000);

    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));

    await page.goto("/login");
    await page.getByLabel("Correo").fill(ADMIN_EMAIL!);
    await page.getByLabel("Contraseña").fill(ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/admin(?:\/|$)/, { timeout: 20_000 });

    for (const route of protectedAdminRoutes) {
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response, `No hubo respuesta HTTP para ${route}`).not.toBeNull();
      expect(response!.status(), `${route} devolvió un error HTTP`).toBeLessThan(400);
      await expect(
        page.getByText("Application error", { exact: false }),
        `${route} mostró un error de aplicación`,
      ).toHaveCount(0);
    }

    expect(browserErrors, "La navegación registró errores de navegador").toEqual([]);
  });
});
