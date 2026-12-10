"use strict";
// Unverbindlicher Heizkostenvergleich; keine PV-Daten und keine externe Übertragung.
function calculateHeatPump(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {error:"Bitte gültige Rechnerangaben eingeben."};
  const ranges = {
    consumption:[1000,100000,"Bisheriger Energieverbrauch"],
    efficiency:[30,100,"Nutzungsgrad der bisherigen Heizung"],
    jaz:[1,7,"Jahresarbeitszahl"],
    fuelPrice:[0.01,2,"Brennstoffpreis"],
    electricityPrice:[0.01,2,"Strompreis"],
    oldFixed:[0,10000,"Jährliche Fixkosten der bisherigen Heizung"],
    newFixed:[0,10000,"Jährliche Fixkosten der Wärmepumpe"],
    investment:[1000,150000,"Investition"],
    subsidy:[0,150000,"Angenommener Zuschuss"]
  };
  if (!["gas","oil"].includes(input.fuel)) return {error:"Bitte Gas oder Heizöl wählen."};
  const values = {};
  for (const [key,[min,max,label]] of Object.entries(ranges)) {
    const raw = input[key];
    const s = typeof raw === "number" || typeof raw === "string" ? String(raw).trim().replace(",",".") : "";
    const n = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
    if (!Number.isFinite(n) || n < min || n > max) return {error:label+": Bitte einen Wert zwischen "+min+" und "+max+" eingeben."};
    values[key] = n;
  }
  const {consumption,efficiency,jaz,fuelPrice,electricityPrice,oldFixed,newFixed,investment,subsidy}=values;
  if (subsidy>investment) return {error:"Der angenommene Zuschuss darf die Investition nicht übersteigen."};
  const usefulHeat=consumption*efficiency/100;
  const electricity=usefulHeat/jaz;
  const oldCost=consumption*fuelPrice+oldFixed;
  const newCost=electricity*electricityPrice+newFixed;
  const saving=oldCost-newCost;
  const netInvestment=investment-subsidy;
  return {usefulHeat,electricity,oldCost,newCost,saving,netInvestment,payback:saving>0?netInvestment/saving:null};
}
if (typeof module !== "undefined" && module.exports) module.exports = {calculateHeatPump};
if (typeof document !== "undefined") {
  const form=document.getElementById("hpCalculator");
  const result=document.getElementById("hpResult");
  if (form && result) {
    const eur=new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",maximumFractionDigits:0});
    const number=new Intl.NumberFormat("de-DE",{maximumFractionDigits:0});
    function notice(message,error=false) {
      result.setAttribute("role",error?"alert":"status");
      result.textContent=message;
    }
    function render() {
      const fields=["fuel","consumption","efficiency","jaz","fuelPrice","electricityPrice","oldFixed","newFixed","investment","subsidy"];
      const input=Object.fromEntries(fields.map(key=>[key,form.elements.namedItem(key).value]));
      const r=calculateHeatPump(input);
      if(r.error){notice(r.error,true);return;}
      result.setAttribute("role","status");
      const heading=document.createElement("h3");
      heading.textContent="Ihre unverbindliche Modellrechnung";
      const grid=document.createElement("div");
      grid.className="result-grid";
      const metrics=[
        ["Jährlicher Wärmebedarf",number.format(r.usefulHeat)+" kWh"],
        ["Stromverbrauch der Wärmepumpe",number.format(r.electricity)+" kWh/Jahr"],
        ["Bisherige Heizkosten",eur.format(r.oldCost)+"/Jahr"],
        ["Heizkosten Wärmepumpe",eur.format(r.newCost)+"/Jahr"],
        [r.saving<0?"Jährliche Mehrkosten":"Jährliche Ersparnis",eur.format(Math.abs(r.saving))],
        ["Investition nach angenommenem Zuschuss",eur.format(r.netInvestment)],
        ["Einfache rechnerische Amortisation",r.payback===null?"Keine":new Intl.NumberFormat("de-DE",{maximumFractionDigits:1}).format(r.payback)+" Jahre"]
      ];
      for(const [label,value] of metrics){
        const item=document.createElement("div");item.className="metric";
        const title=document.createElement("span");title.textContent=label;
        const strong=document.createElement("strong");strong.textContent=value;
        item.append(title,strong);grid.append(item);
      }
      const note=document.createElement("p");note.className="result-disclaimer";
      note.textContent="Vergleich mit der bestehenden Heizung. Konstante Preise; ohne Finanzierung, Ersatzinvestition, größere Reparaturen und Preissteigerungen. Der Zuschuss ist eine eigene Annahme, keine Förderzusage.";
      result.replaceChildren(heading,grid,note);
    }
    form.addEventListener("submit",event=>{event.preventDefault();render();result.focus();});
    form.addEventListener("input",()=>notice("Eingaben geändert. Bitte erneut berechnen."));
    form.addEventListener("change",()=>notice("Eingaben geändert. Bitte erneut berechnen."));
    form.addEventListener("invalid",event=>notice("Bitte korrigieren Sie das markierte Feld: "+event.target.validationMessage,true),true);
    form.querySelector('button[type="submit"]').disabled=false;
  }
}
