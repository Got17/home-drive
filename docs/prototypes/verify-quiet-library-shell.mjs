import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const prototypeUrl = pathToFileURL(
  path.resolve("docs/prototypes/quiet-library-shell-prototype.html"),
).href;

const widths = [320, 375, 414, 768, 1280];
const cases = [
  "?variant=frame&state=shell",
  "?variant=rail&state=shell",
  "?variant=sheet&state=shell",
  "?variant=frame&state=signin",
  "?variant=frame&state=loading",
  "?variant=frame&state=auth-error",
  "?variant=frame&state=unexpected",
];

const executablePath = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find((candidate) => candidate && fs.existsSync(candidate));

const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage();
const failures = [];

page.on("pageerror", (error) => {
  failures.push(`pageerror: ${error.message}`);
});

for (const width of widths) {
  await page.setViewportSize({ width, height: 800 });

  for (const query of cases) {
    await page.goto(`${prototypeUrl}${query}`);
    await page.waitForLoadState("domcontentloaded");

    const result = await page.evaluate(() => ({
      bodyTextLength: document.body.innerText.trim().length,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    if (result.bodyTextLength < 50) {
      failures.push(`${width} ${query}: blank-ish body`);
    }

    if (result.scrollWidth > result.clientWidth + 1) {
      failures.push(
        `${width} ${query}: horizontal overflow ${result.scrollWidth}>${result.clientWidth}`,
      );
    }
  }
}

await browser.close();

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(
  `render checks passed for widths ${widths.join(", ")} across ${cases.length} cases`,
);
