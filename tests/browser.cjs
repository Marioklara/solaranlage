"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");

const server = spawn("python3", ["-m", "http.server", "8765", "--bind", "127.0.0.1"], { stdio: "ignore" });
const origin = "http://127.0.0.1:8765";
let browser;
async function main() {
  for(let attempt=0;attempt<50;attempt++){
    try{const r=await fetch(origin);if(r.ok)break;}catch{}
    await new Promise(r=>setTimeout(r,200));
  }
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on("pageerror",err=>errors.push(String(err)));
  await page.goto(origin+"/", {waitUntil:"load"});
  assert.ok(await page.locator(".nav-toggle").isVisible(),"Mobile toggle must be visible");
  assert.ok(await page.locator(".hero h1").innerText(),"Hero heading visible");
  require("node:fs").mkdirSync("test-artifacts",{recursive:true});
  await page.screenshot({path:"test-artifacts/mobile-home.png",fullPage:true});
  // Mobile menu toggle needs a strong keyboard focus ring on its white background.
  await page.locator(".logo").focus();
  await page.keyboard.press("Tab");
  const menuFocus = await page.locator(".nav-toggle").evaluate(element => ({
    focused: document.activeElement === element,
    visible: element.matches(":focus-visible"),
    width: getComputedStyle(element).outlineWidth,
    color: getComputedStyle(element).outlineColor
  }));
  assert.equal(menuFocus.focused, true, "Tab reaches mobile navigation button");
  assert.equal(menuFocus.visible, true, "Mobile navigation shows keyboard focus");
  assert.equal(menuFocus.width, "3px", "Mobile navigation has a strong focus ring");
  assert.equal(menuFocus.color, "rgb(7, 86, 62)", "Mobile navigation focus is dark green, not pale gold");
  // Regression: the generic pale input:focus outline must not hide the
  // high-contrast keyboard-only focus ring on form controls.
  await page.locator("#roofSize").click();
  await page.keyboard.press("Tab");
  const keyboardFocus = await page.locator("#usage").evaluate(element => ({
    focused: document.activeElement === element,
    visible: element.matches(":focus-visible"),
    width: getComputedStyle(element).outlineWidth,
    color: getComputedStyle(element).outlineColor
  }));
  assert.equal(keyboardFocus.focused, true, "Tab reaches the next calculator input");
  assert.equal(keyboardFocus.visible, true, "Keyboard focus uses :focus-visible");
  assert.equal(keyboardFocus.width, "3px", "Keyboard focus ring is not overridden by pale mouse-focus styling");
  assert.equal(keyboardFocus.color, "rgb(7, 86, 62)", "Keyboard focus ring has the dark green high-contrast color");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),true,"No mobile horizontal overflow");
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Menu starts collapsed");
  await page.locator(".nav-toggle").click();
  assert.equal(await page.locator(".nav-links").isVisible(),true,"Menu opens");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"true","Expanded state is announced");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-label"),"Navigation schließen","Open menu has a close label");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Escape closes mobile menu");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"false","Escape resets expanded state");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-label"),"Navigation öffnen","Closed menu has an open label");
  assert.equal(await page.locator(".nav-toggle").evaluate(e=>document.activeElement===e),true,"Focus returns to menu button");
  await page.locator(".nav-toggle").click();
  await page.locator(".nav-links a").last().focus();
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Tabbing out of mobile links closes the menu");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"false","Keyboard focus exit resets expanded state");
  await page.locator(".nav-toggle").click();
  await page.locator(".hero h1").click();
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Click outside closes mobile navigation");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"false","Outside click resets accessible expanded state");
  await page.locator(".nav-toggle").click();
  await page.locator(".nav-links a").first().focus();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Escape also works from a menu link");
  assert.equal(await page.locator(".nav-toggle").evaluate(e=>document.activeElement===e),true,"Menu link focus returns to toggle");
  // Regression: opening mobile navigation then resizing to desktop and back
  // must not leave an invisible expanded state or unexpectedly reopen the menu.
  await page.locator(".nav-toggle").click();
  await page.setViewportSize({width:1280,height:900});
  // matchMedia change notifications can run after viewport resizing resolves.
  await page.waitForFunction(() => document.querySelector(".nav-toggle")?.getAttribute("aria-expanded") === "false");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"false","Desktop transition resets mobile menu state");
  assert.equal(await page.locator(".nav-links").isVisible(),true,"Desktop navigation remains visible");
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator(".nav-links").isVisible(),false,"Returning to mobile keeps navigation closed");
  assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"),"false","Mobile toggle matches collapsed menu after resize");
  await page.locator(".nav-toggle").click();
  await page.locator(".nav-links a").first().click();
  assert.ok(page.url().includes("/pv-rechner/"),"Mobile menu navigates");
  await page.locator("#roofSize").fill("70");
  await page.locator("#usage").fill("4200");
  await page.locator("#powerPrice").fill("0.25");
  await page.locator("#roofOrientation").selectOption("south");
  await page.locator("#shadeLevel").selectOption("low");
  await page.locator('#pvCalculator button[type="submit"]').click();
  const result=await page.locator("#pvResult").innerText();
  assert.match(result,/Orientierende PV-Größe/);
  assert.match(result,/Anteil Eigenversorgung/);
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"status","Successful calculation is announced as a status");
  assert.equal(await page.locator("#pvResult").evaluate(e => document.activeElement === e),true,"Keyboard focus moves to the updated result after submission");
  assert.equal(await page.locator("#pvResult").getAttribute("tabindex"),"-1","Result can receive focus without adding an extra Tab stop");
  await page.locator(".scenario-compare summary").click();
  assert.equal(await page.locator(".scenario-compare tbody tr").count(),4,"Storage scenarios show four comparative rows");
  assert.equal(await page.locator(".scenario-compare table caption").innerText(), "Unverbindlicher Vergleich der PV-Modellrechnung mit und ohne Stromspeicher", "Scenario comparison has an accessible descriptive caption");
  assert.equal(await page.locator(".scenario-compare thead th[scope=\"col\"]").count(),3,"Scenario columns have explicit accessible header scope");
  assert.equal(await page.locator(".scenario-compare tbody th[scope=\"row\"]").count(),4,"Scenario metrics have explicit row header scope");
  assert.ok(!result.includes("100 %"),"No 100 % autonomy from annual data");
  await page.locator("#roofSize").fill("5");
  assert.equal(await page.locator("#pvResult").innerText(),"Eingaben geändert. Bitte erneut berechnen.","Old PV estimate is hidden when inputs change");
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"status","Recalculation notice is accessible");
  assert.equal(await page.locator("#roofSize").evaluate(e=>e.checkValidity()),false,"Browser validates roof area");
  await page.locator('#pvCalculator button[type="submit"]').click();
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"alert","Native validation also exposes a persistent error");
  assert.match(await page.locator("#pvResult").innerText(),/20/,"Roof error explains the minimum after an actual submit click");
  assert.equal(await page.locator("#roofSize").evaluate(e=>document.activeElement===e),true,"Native validation focuses the invalid input");
  await page.evaluate(() => calculatePv()); // Exercise the JS error path despite native form validation.
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"alert","Invalid calculation announces an error");
  // Number inputs can accept exponent notation; the model must reject it
  // instead of silently interpreting 1e2 as a 100 m² roof.
  await page.locator("#roofSize").fill("1e2");
  await page.evaluate(() => calculatePv());
  assert.match(await page.locator("#pvResult").innerText(),/Dachfläche zwischen/,"Exponent input is rejected");
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"alert","Rejected exponent is announced");
  await page.locator("#roofSize").fill("70");
  await page.locator('#pvCalculator button[type="submit"]').click();
  assert.equal(await page.locator("#pvResult").getAttribute("role"),"status","Corrected calculation returns to polite status");

  await page.goto(origin+"/stromspeicher/");
  assert.ok(await page.locator("#storageResult tr").count()>=2);
  assert.equal(await page.locator("table:has(#storageResult) caption").innerText(), "Unverbindlicher Speichervergleich nach PV-Leistung und Jahresverbrauch", "Storage comparison table has an accessible descriptive caption");
  assert.equal(await page.locator("table:has(#storageResult) thead th[scope=\"col\"]").count(),4,"Storage table columns have explicit accessible header scope");
  assert.equal(await page.locator("#storageResult th[scope=\"row\"]").count(),await page.locator("#storageResult tr").count(),"Every storage option has an accessible row header");
  const initial=await page.locator("#storageResult").innerText();
  assert.equal(await page.locator("#storageFeedback").getAttribute("role"),"status","Valid storage result has a polite announcement");
  assert.match(await page.locator("#storageFeedback").innerText(),/4\.200 kWh/,"Initial storage usage is announced");
  await page.locator("#storageUsage").fill("9000");
  assert.notEqual(await page.locator("#storageResult").innerText(),initial,"Consumption affects storage recommendations");
  assert.match(await page.locator("#storageFeedback").innerText(),/9\.000 kWh/,"Updated usage is announced");
  await page.locator("#storageUsage").fill("0");
  assert.equal(await page.locator("#storageFeedback").getAttribute("role"),"alert","Invalid storage input is announced as an error");
  assert.match(await page.locator("#storageFeedback").innerText(),/zwischen 1\.000 und 100\.000/);
  assert.equal(await page.locator("#storageResult tr").count(),1,"Invalid input does not retain old storage recommendations");
  await page.locator("#storageUsage").fill("5000");
  assert.equal(await page.locator("#storageFeedback").getAttribute("role"),"status","Corrected storage input returns to status");
  assert.ok(await page.locator("#storageResult tr").count()>=2,"Corrected input restores recommendations");

  await page.goto(origin+"/");
  // The lead form is now an email-only notification signup. The calculator does not transfer data to it.
  assert.equal(await page.locator("#solarLeadForm input[name='email']").count(),1,"Signup has an email field");
  assert.equal(await page.locator("#solarLeadForm input").evaluateAll(els=>els.filter(e=>e.type!=="hidden"&&e.name!=="_honey").length),2,"Signup collects only email plus consent");
  assert.equal(await page.locator("#solarLeadForm").evaluate(f=>f.checkValidity()),false,"Consent and email are required");
  assert.equal(await page.locator("#fragen details").count(),4,"Visible FAQ must be available");
  // Do not submit form: external FormSubmit delivery and privacy cannot be tested synthetically.
  // Desktop navigation, no-storage scenario and all 12 published pages.
  await page.setViewportSize({width:1280,height:900});
  await page.goto(origin+"/");
  assert.equal(await page.locator(".nav-toggle").isVisible(),false,"Desktop menu toggle stays hidden");
  assert.equal(await page.locator(".nav-links").isVisible(),true,"Desktop links are visible");
  assert.ok(await page.locator('link[rel="canonical"]').count()===1,"Canonical URL present");
  await page.screenshot({path:"test-artifacts/desktop-home.png",fullPage:true});
  await page.locator("#storageWanted").selectOption("no");
  await page.locator('#pvCalculator button[type="submit"]').click();
  assert.match(await page.locator("#pvResult").innerText(),/kein Speicher/i);
  for (const route of ["/","/pv-rechner/","/stromspeicher/","/solaranlage-kosten/","/photovoltaik-vergleich/","/waermepumpe/","/solar-foerderung/","/ratgeber/","/solaranlage-heidelberg/","/photovoltaik-mannheim/","/solaranlage-schwetzingen/","/pv-anlage-karlsruhe/"]) {
    const response = await page.goto(origin+route,{waitUntil:"load"});
    assert.equal(response.status(),200,"Missing page: "+route);
    assert.ok(await page.locator(".nav-links a").count()>0,"No navigation links: "+route);
  }
  // Independent heat pump calculator; no real form submission or PV data sharing.
  for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
    await page.setViewportSize(viewport);
    await page.goto(origin+"/waermepumpe/");
    assert.equal(await page.locator("#pvCalculator").count(),0);
    await page.locator('#hpCalculator button[type="submit"]').click();
    assert.match(await page.locator("#hpResult").innerText(),/6\.000 kWh\/Jahr/);
    assert.match(await page.locator("#hpResult").innerText(),/Jährliche Ersparnis/);
    assert.equal(await page.locator("#hpResult").getAttribute("role"),"status");
    await page.locator("#hp-electricityPrice").fill("1");
    assert.match(await page.locator("#hpResult").innerText(),/erneut berechnen/);
    await page.locator('#hpCalculator button[type="submit"]').click();
    assert.match(await page.locator("#hpResult").innerText(),/Jährliche Mehrkosten/);
    assert.match(await page.locator("#hpResult").innerText(),/Keine/);
    await page.locator("#hp-jaz").fill("0");
    await page.locator('#hpCalculator button[type="submit"]').click();
    assert.equal(await page.locator("#hpResult").getAttribute("role"),"alert");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,"Heat pump page must fit viewport");
    await page.screenshot({path:"test-artifacts/heat-pump-"+viewport.width+".png",fullPage:true});
  }
  assert.deepEqual(errors,[],"No JavaScript runtime errors");
  console.log("Browser-Checks OK: mobile menu, page navigation, PV inputs, calculation, storage and lead handoff.");
}
main().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
  if(browser)await browser.close();
  server.kill();
});
