import { expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { QaScenario } from "../catalog.ts";

export const capturing = process.env.QA_CAPTURE === "1";

async function reachableInPopover(page: Page, selector: string) {
  return page.evaluate((target) => {
    const element = document.querySelector(target);

    if (!element?.closest(":popover-open")) return false;
    const { left, top, width, height } = element.getBoundingClientRect();
    return [-11, 0, 11].every((x) =>
      [-11, 0, 11].every((y) =>
        element.contains(document.elementFromPoint(left + width / 2 + x, top + height / 2 + y))
      )
    );
  }, selector);
}

// Implements: REQ-QA-04, REQ-QA-06, REQ-QA-07, REQ-QA-09, REQ-QA-13
export async function checkpoint(page: Page, scenario: QaScenario, id: string, info: TestInfo) {
  const name = `${scenario.id}--${id}`;
  await page.evaluate(() => document.fonts.ready);

  if (scenario.state !== "loading" && id !== "loading")
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

  if (process.env.QA_SCREENSHOTS === "1") {
    const path = info.outputPath(`${name}.png`);
    const viewport = page.viewportSize();

    if (capturing)
      await page.addStyleTag({ content: "* { content-visibility: visible !important; }" });
    const { height, overlay } = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      overlay: [...document.querySelectorAll(":modal, :popover-open, [role='dialog']")].some(
        (element) => element.checkVisibility()
      ),
    }));
    const resize = capturing && viewport && !overlay && height > viewport.height;
    const shoot = () =>
      page.screenshot({ path, fullPage: !capturing || !overlay, animations: "disabled" });

    if (resize) await page.setViewportSize({ width: viewport.width, height });
    let image = await shoot();

    for (let attempt = 0; capturing && attempt < 5; attempt++) {
      const next = await shoot();

      if (next.equals(image)) break;
      image = next;
    }

    if (resize) await page.setViewportSize(viewport);
    await info.attach(`${name}.png`, { path, contentType: "image/png" });
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const targetSize = results.violations.find(({ id: rule }) => rule === "target-size");

  if (targetSize) {
    const reachable = await Promise.all(
      targetSize.nodes.map(({ target }) => reachableInPopover(page, String(target[0])))
    );
    targetSize.nodes = targetSize.nodes.filter((_, index) => !reachable[index]);
    results.violations = results.violations.filter(({ nodes }) => nodes.length);
  }
  await info.attach(`${name}-accessibility`, {
    body: JSON.stringify(
      { violations: results.violations, incomplete: results.incomplete },
      null,
      2
    ),
    contentType: "application/json",
  });

  if (capturing) {
    for (const violation of results.violations)
      info.annotations.push({ type: "accessibility", description: `${id}: ${violation.help}` });
  } else expect.soft(results.violations, `${name}: automated accessibility violations`).toEqual([]);
  await info.attach(`checkpoint:${scenario.id}:${id}`, {
    body: JSON.stringify({
      scenario: scenario.id,
      checkpoint: id,
      role: scenario.role,
      state: scenario.state,
      viewport: page.viewportSize(),
      controlledFailure: scenario.controlledFailure ?? false,
      controlledResponse: scenario.controlledResponse ?? false,
    }),
    contentType: "application/json",
  });
}
