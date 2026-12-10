"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {calculatePvEstimate: estimate,calculateStorageOptions: storage,readNumber} = require("../assets/js/main.js");
const root=path.resolve(__dirname,"..");
const pages=["index.html","pv-rechner/index.html","stromspeicher/index.html","solaranlage-kosten/index.html","photovoltaik-vergleich/index.html","waermepumpe/index.html","solar-foerderung/index.html","ratgeber/index.html","solaranlage-heidelberg/index.html","photovoltaik-mannheim/index.html","solaranlage-schwetzingen/index.html","pv-anlage-karlsruhe/index.html"];
const calc=(over={})=>estimate({roof:70,usage:4200,people:4,price:0.25,tariff:0.077,storage:true,houseType:"single",orientation:"south",shading:"low",zip:"68723",...over});
test("explicitly empty roof selections are rejected rather than replaced with defaults", () => {
  for (const key of ["houseType", "orientation", "shading"]) {
    assert.ok(calc({[key]: ""}).error, key + " must not silently use a default");
    assert.ok(calc({[key]: null}).error, key + " must reject null");
  }
  assert.ok(!calc({houseType: undefined, orientation: undefined, shading: undefined}).error,
    "Omitted optional values retain backwards-compatible defaults");
});
test("malformed calculator payload returns an error instead of throwing", () => {
  for (const payload of [null, undefined, "", 0, [], true]) {
    assert.doesNotThrow(() => estimate(payload));
    assert.match(estimate(payload).error, /Rechnerangaben/);
  }
});
test("German decimal input",()=>{assert.equal(readNumber("0,25"),0.25);assert.ok(Number.isNaN(readNumber("")))});
test("reject ambiguous numeric notation instead of silently changing estimates",()=>{
  for(const bad of ["0x46","0b1000110","1e3","70px","1,2,3"," ",[],null,Infinity]) {
    assert.ok(Number.isNaN(readNumber(bad)), "Must reject: "+String(bad));
  }
  assert.equal(readNumber(" 70 "),70);
  assert.equal(readNumber(",25"),0.25);
  assert.ok(calc({roof:"0x46"}).error,"Hexadecimal roof size must not be accepted");
  assert.ok(calc({usage:"4.2e3"}).error,"Scientific notation must not be accepted");
  assert.ok(storage("0x8","4200").error,"Storage comparison uses the same strict parser");
});
test("sample household: energy balance, plausible autarky, nonnegative financials",()=>{
  const r=calc();
  assert.equal(r.error,undefined);
  assert.ok(r.pvKwp>0&&r.pvKwp<=r.roofMaxKwp);
  assert.ok(r.autonomyPercent<=70&&r.directOrStored<=4200);
  assert.ok(Math.abs(r.annualGeneration-r.directOrStored-r.feedInKwh-r.storageLoss)<0.001);
  assert.ok(r.investment>0&&r.paybackYears>0&&r.yearlyNetBenefit<r.savedGridCost+r.feedInRevenue);
});
test("available roof never exceeded",()=>{for(const roof of [20,25,50,70,100,500]){const r=calc({roof});assert.ok(r.pvKwp<=r.roofMaxKwp)}});
test("shading and orientation decrease production",()=>{assert.ok(calc({shading:"high"}).annualGeneration<calc().annualGeneration);assert.ok(calc({orientation:"north"}).annualGeneration<calc().annualGeneration)});
test("battery increases self-supply without 100% independence",()=>{
  const no=calc({storage:false}),yes=calc();
  assert.equal(no.batteryKwh,0);assert.ok(no.autonomyPercent<=35);
  assert.ok(yes.autonomyPercent>no.autonomyPercent);
});
test("invalid inputs rejected",()=>{for(const bad of [{roof:0},{roof:-5},{roof:Infinity},{roof:1001},{usage:""},{usage:-100},{people:0},{people:1.5},{price:"abc"},{tariff:0.8},{orientation:"unknown"},{shading:"evil"},{houseType:"bad"},{zip:"<script>"},{zip:"123"},{storage:"maybe"},{storage:""},{storage:1},{storage:null}]){assert.ok(calc(bad).error,JSON.stringify(bad))}});
test("valid battery choices retain their intended meaning",()=>{
  assert.equal(calc({storage:true}).storage,true);
  assert.equal(calc({storage:"yes"}).storage,true);
  assert.equal(calc({storage:false}).storage,false);
  assert.equal(calc({storage:"no"}).storage,false);
  assert.match(calc({storage:"maybe"}).error,/Stromspeicher/);
});
test("storage sizing depends on consumption and PV capacity",()=>{
  const a=storage(8,3000),b=storage(8,8000);
  assert.ok(a.options.length>=2&&b.options[1].capacity>a.options[1].capacity);
  assert.ok(storage(0,3000).error&&storage(8,0).error);
});
test("all 12 pages have a mobile navigation control and main script",()=>{
  for(const file of pages){const h=fs.readFileSync(path.join(root,file),"utf8");
    assert.ok(h.includes('class="nav-toggle"'),file);
    assert.ok(h.includes('aria-expanded="false"'),file);
    assert.ok(h.includes('class="nav-links" id="nav-main"'),file);
    assert.ok(h.includes("assets/js/main.js"),file);
  }
});
test("internal links, CSS and JavaScript paths exist",()=>{
  for(const file of pages){const h=fs.readFileSync(path.join(root,file),"utf8"),base=path.dirname(path.join(root,file));
    for(const m of h.matchAll(/(?:href|src)="([^"]+)"/g)){
      const url=m[1]; if(/^(https?:|mailto:|tel:|#|data:)/.test(url))continue;
      const relative=url.split("#")[0].split("?")[0];if(!relative)continue;
      const abs=path.resolve(base,relative);
      assert.ok(abs.startsWith(root)&&fs.existsSync(abs),file+": missing "+url);
    }
  }
});
test("calculator results and lead form are linked and protected against basic spam",()=>{
  const h=fs.readFileSync(path.join(root,"index.html"),"utf8");
  for(const id of ["pvCalculator","roofOrientation","shadeLevel","feedInTariff","pvResult","solarLeadForm"])assert.ok(h.includes('id="'+id+'"'),id);
  for(const frag of ['name="_captcha" value="true"','name="_honey"','name="einwilligung_benachrichtigung"','name="_next"'])assert.ok(h.includes(frag),frag);
});
test("every public HTML page declares its own canonical URL",()=>{
  for(const file of pages){
    const h=fs.readFileSync(path.join(root,file),"utf8");
    const expected="https://pv-angebote24.de/"+(file==="index.html"?"":file.slice(0,-"index.html".length));
    assert.ok(h.includes('rel="canonical" href="'+expected+'"'),"Canonical missing or wrong: "+file);
  }
});
test("notification signup is email-only, consent is required and no private address is exposed",()=>{
  const h=fs.readFileSync(path.join(root,"index.html"),"utf8");
  assert.ok(h.includes('id="email"'),"Missing email field");
  assert.ok(h.includes('required name="einwilligung_benachrichtigung"'),"Consent must be required");
  assert.ok(!h.includes("gmail.com"),"Private address must not be in the page source");
  assert.ok(h.includes("formsubmit.co/kontakt@pv-angebote24.de"),"Form target must be the domain address");
  assert.ok(!h.includes('name="plz"')||h.includes('id="zip"'),"No contact ZIP field in signup");
  assert.ok(h.includes('id="fragen"'),"Visible FAQs required");
});
test("storage and calculator subpages have necessary fields",()=>{
  const a=fs.readFileSync(path.join(root,"pv-rechner/index.html"),"utf8");
  const b=fs.readFileSync(path.join(root,"stromspeicher/index.html"),"utf8");
  for(const id of ["roofOrientation","shadeLevel","feedInTariff"])assert.ok(a.includes('id="'+id+'"'));
  for(const id of ["storagePvSize","storageUsage","storageResult"])assert.ok(b.includes('id="'+id+'"'));
});


test("homepage does not publish unverified Organization structured data",()=>{
  const h=fs.readFileSync(path.join(root,"index.html"),"utf8");
  for(const [,raw] of h.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    const data=JSON.parse(raw);
    const nodes=Array.isArray(data)?data:[data];
    for(const node of nodes){
      const entries=Array.isArray(node["@graph"])?node["@graph"]:[node];
      for(const entry of entries){
        const types=Array.isArray(entry["@type"])?entry["@type"]:[entry["@type"]];
        assert.ok(!types.includes("Organization"),"Unverified Organization markup must not be published");
      }
    }
  }
});

test("sitemap matches all public canonical pages without duplicates", () => {
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const canonicals = pages.map(file => {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const match = html.match(/rel="canonical" href="([^"]+)"/);
    assert.ok(match, "Missing canonical: " + file);
    return match[1];
  });
  canonicals.push("https://pv-angebote24.de/impressum.html", "https://pv-angebote24.de/datenschutz.html");
  assert.equal(new Set(urls).size, urls.length, "Sitemap must not contain duplicate URLs");
  assert.deepEqual(urls.slice().sort(), canonicals.slice().sort(),
    "Sitemap must contain exactly the canonical URLs of all public pages");
  const robots = fs.readFileSync(path.join(root, "robots.txt"), "utf8");
  assert.match(robots, /^Sitemap:\s*https:\/\/pv-angebote24\.de\/sitemap\.xml\s*$/m,
    "robots.txt must advertise the deployed sitemap");
});

test("PV and storage input boundaries remain finite and reject out-of-range values", () => {
  for (const [key, low, high] of [
    ["roof", 20, 1000], ["usage", 1000, 100000],
    ["people", 1, 12], ["price", 0.1, 2], ["tariff", 0, 0.3]
  ]) {
    for (const value of [low, high]) {
      const result = calc({ [key]: value });
      assert.equal(result.error, undefined, key + " boundary " + value);
      for (const field of ["pvKwp", "annualGeneration", "investment", "yearlyNetBenefit"]) {
        assert.ok(Number.isFinite(result[field]), key + " boundary produces nonfinite " + field);
      }
    }
    assert.ok(calc({ [key]: low - 0.01 }).error, key + " below minimum");
    assert.ok(calc({ [key]: high + 0.01 }).error, key + " above maximum");
  }
  for (const [pv, usage] of [[3, 1000], [30, 100000]]) {
    const result = storage(pv, usage);
    assert.equal(result.error, undefined);
    assert.ok(result.options.every(option => Number.isFinite(option.estimatedCost) && option.capacity > 0));
  }
});


test("canonical and sitemap URLs stay on the published HTTPS origin without tracking parameters", () => {
  const expectedOrigin = "https://pv-angebote24.de";
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  for (const file of pages) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const match = html.match(/rel="canonical" href="([^"]+)"/);
    assert.ok(match, "Missing canonical: " + file);
    urls.push(match[1]);
  }
  for (const value of urls) {
    const url = new URL(value);
    assert.equal(url.origin, expectedOrigin, "Unexpected canonical/sitemap origin: " + value);
    assert.equal(url.search, "", "Tracking/query parameters must not be indexed: " + value);
    assert.equal(url.hash, "", "Fragments must not be indexed: " + value);
    assert.equal(url.username, "", "Credentials must not appear in URLs");
    assert.equal(url.password, "", "Credentials must not appear in URLs");
  }
});


test("all public pages use unique HTML ids for reliable labels and anchors", () => {
  for (const file of pages) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, file + ": duplicate HTML id");
  }
});


test("explicit label targets resolve to an input on every public page", () => {
  for (const file of pages) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
    for (const [, target] of html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)) {
      assert.ok(ids.has(target), file + ": label points to missing id " + target);
    }
  }
});


test("calculator postcode field support browser postal-code autofill", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const id of ["zip"]) {
    const input = html.match(new RegExp(String.raw`<input\b[^>]*\bid="${id}"[^>]*>`));
    assert.ok(input, `Missing postcode input: ${id}`);
    assert.match(input[0], /\bautocomplete="postal-code"/, `${id} must offer postal-code autofill`);
  }
});


test("storage comparison updates are announced accessibly", () => {
  const html = fs.readFileSync(path.join(root, "stromspeicher/index.html"), "utf8");
  assert.match(html, /<tbody\b[^>]*\bid="storageResult"[^>]*\baria-live="polite"[^>]*>/,
    "Updated storage comparison rows should be announced without interrupting screen readers");
});





test("storage option labels always describe their own capacities", () => {
  for (const pv of [3, 8, 30]) for (const usage of [1000, 4200, 100000]) {
    const result = storage(pv, usage);
    assert.equal(result.error, undefined);
    const capacities = result.options.map(option => option.capacity);
    assert.equal(new Set(capacities).size, capacities.length);
    assert.deepEqual(result.options.map(option => option.title), ["Kompakt", "Orientierung", "Groß"]);
    assert.ok(capacities[0] < capacities[1] && capacities[1] < capacities[2]);
    for (const option of result.options) assert.equal(option.estimatedCost, option.capacity * 850 + 600);
  }
});

test("Aroundhome placement keeps its original sponsored tracking link and consistent copy", () => {
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const costs = read("solaranlage-kosten/index.html");
  assert.match(costs, /id="angebote"/);
  assert.match(costs, /Werbelink: Der Partner kann uns eine Provision zahlen\. Für Sie entstehen keine Mehrkosten\./);
  assert.match(costs, /href="https:\/\/www\.awin1\.com\/cread\.php\?awinmid=68536&amp;awinaffid=3179054&amp;clickref=pv24-kosten" rel="sponsored nofollow noopener"/);
  assert.match(read("index.html"), /href="solaranlage-kosten\/#angebote"/);
  assert.match(read("datenschutz.html"), /über das Partnernetzwerk Awin zu Aroundhome weitergeleitet/);
  assert.match(read("danke.html"), /Ihre Anmeldung ist keine Angebotsanfrage/);
  for (const file of ["index.html", "datenschutz.html", "photovoltaik-vergleich/index.html", "danke.html"]) {
    assert.doesNotMatch(read(file), /keine bezahlten Partner|keine Partnerlinks|Falls Partner-Tracking|vermittelt [^<.]{0,40}keine Anfragen/i);
  }
});
