/* PlasterQuote UK: approximate pricing zones based on UK postcode districts.
   These are estimate multipliers, not a postcode address validation service. */
(function () {
  "use strict";
  const zones = {
    central: { label: "Central London", percent: 25 },
    london: { label: "Greater London", percent: 15 },
    home: { label: "Surrey / Berkshire / Hertfordshire pricing zone", percent: 10 },
    southeast: { label: "South East", percent: 5 },
    standard: { label: "Standard UK pricing", percent: 0 },
    north: { label: "North of England", percent: -10 },
    wales: { label: "Wales", percent: -10 },
    scotland: { label: "Scotland", percent: 0 },
    ni: { label: "Northern Ireland", percent: -10 }
  };
  const inAreas = (area, areas) => areas.split(" ").includes(area);
  const between = (number, first, last) => number >= first && number <= last;

  function lookup(raw) {
    const input = String(raw || "").trim().toUpperCase();
    const compact = input.replace(/\s+/g, "");
    const standard = (description, postcode = "") => ({
      postcode, label: description, percent: 0, multiplier: 1
    });
    if (!compact) return standard("Standard UK pricing (no postcode supplied)");
    // Accept a full UK postcode or its outward district, e.g. TW15.
    const match = compact.match(/^([A-Z]{1,2})(\d{1,2})([A-Z]?)(?:\d[ABD-HJLNP-UW-Z]{2})?$/);
    if (!match || match[1] === "BF") {
      return { error: "Enter a UK postcode or postcode district (e.g. TW15 or TW15 1AA)." };
    }
    const [, area, digits, suffix] = match;
    const number = Number(digits);
    const district = area + digits + suffix;
    const postcode = compact.length > district.length
      ? district + " " + compact.slice(district.length) : district;

    let key = "standard";
    if (inAreas(area, "EC WC") ||
        (area === "W" && number === 1) ||
        (area === "SW" && number === 1) ||
        (area === "SE" && number === 1)) key = "central";
    else if (inAreas(area, "E N NW SE SW W HA UB IG RM BR SM") ||
      (area === "TW" && between(number, 1, 14)) ||
      (area === "KT" && (between(number, 1, 6) || number === 9)) ||
      (area === "CR" && [0,2,4,7,8,9].includes(number)) ||
      (area === "EN" && between(number, 1, 5)) ||
      (area === "DA" && [5,6,7,8,14,15,16,17,18].includes(number))) key = "london";
    else if (inAreas(area, "AL WD SL") ||
      (area === "TW" && between(number, 15, 20)) ||
      area === "KT" ||
      (area === "CR" && [3,5,6].includes(number)) ||
      (area === "EN" && between(number, 6, 8)) ||
      (area === "HP" && (between(number, 1, 4) || number === 23)) ||
      (area === "SG" && between(number, 1, 14)) ||
      (area === "GU" && (between(number, 1, 12) || between(number, 15, 27) || [46,47].includes(number))) ||
      (area === "RG" && !between(number, 21, 29)) ||
      (area === "RH" && between(number, 1, 9))) key = "home";
    else if (inAreas(area, "BN CT DA GU HP ME OX PO RG RH SO TN") ||
      (area === "EN" && number === 9)) key = "southeast";
    else if (inAreas(area, "BT")) key = "ni";
    else if (inAreas(area, "CF LD LL NP SA") ||
      (area === "CH" && between(number, 5, 8)) ||
      (area === "SY" && (between(number, 15, 20) || between(number, 22, 25)))) key = "wales";
    else if (inAreas(area, "BB BD BL CA CH CW DH DL DN FY HD HG HU HX L LA LS M NE OL PR S SK SR TS WA WF WN YO")) key = "north";
    else if (inAreas(area, "AB DD DG EH FK G HS IV KA KW KY ML PA PH TD ZE")) key = "scotland";
    else if (inAreas(area, "B CV DE DY LE NG NN ST TF WR WS WV")) {
      return standard("Midlands (standard UK pricing)", postcode);
    }
    const zone = zones[key];
    return { postcode, label: zone.label, percent: zone.percent, multiplier: (100 + zone.percent) / 100 };
  }

  function description(pricing) {
    const adjustment = pricing.percent > 0 ? "+" + pricing.percent + "%"
      : pricing.percent < 0 ? pricing.percent + "%" : "standard rates";
    return (pricing.postcode ? pricing.postcode + " · " : "") + pricing.label + " (" + adjustment + ")";
  }

  function skimming(pricing) {
    if (!pricing.postcode || pricing.error) return pricing;
    const percent = pricing.label === zones.central.label ? 10 : -10;
    return { ...pricing, percent, multiplier: (100 + percent) / 100 };
  }
  window.postcodePricing = { lookup, description, skimming };
})();
