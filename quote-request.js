/* Prepare a customer enquiry only after a successful calculation.
   No customer details are transmitted until the visitor submits the form. */
(function () {
  "use strict";
  const panel = document.getElementById("quote-request");
  const form = document.getElementById("request-form");
  const toggle = document.getElementById("request-toggle");
  const send = document.getElementById("send-request");
  const status = document.getElementById("request-status");
  const requestPrice = document.getElementById("request-price");
  let reference;
  function setReference() {
    const field = document.getElementById("enquiry-reference");
    if (!field) return;
    if (!reference) {
      const bytes = crypto.getRandomValues(new Uint8Array(6));
      const suffix = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("").toUpperCase();
      reference = "PQ-" + new Date().getFullYear() + "-" + suffix;
    }
    field.value = reference;
    document.getElementById("reference-display").textContent = reference;
  }
  form.addEventListener("reset", () => {
    reference = null;
    setTimeout(setReference, 0);
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && submitted) {
      reference = null;
      submitted = false;
      setReference();
    }
  });
  let submitted = false;
  const startDate = document.getElementById("preferred-start");
  const timeframe = form.elements.namedItem("preferred_start");
  function updateStartDate() {
    if (!startDate) return;
    const specific = timeframe.value === "Specific date";
    document.getElementById("date-choice").hidden = !specific;
    startDate.disabled = !specific;
    startDate.required = specific;
    const now = new Date();
    const pad = number => String(number).padStart(2, "0");
    const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
    startDate.min = today;
    startDate.setCustomValidity(startDate.value && startDate.value < today
      ? "Choose today or a future date, or leave this blank." : "");
  }
  if (startDate) {
    timeframe.addEventListener("change", updateStartDate);
    updateStartDate();
    startDate.addEventListener("input", updateStartDate);
    startDate.addEventListener("focus", updateStartDate);
    form.addEventListener("reset", () => setTimeout(updateStartDate, 0));
  }
  const fields = form.elements;
  const calculator = document.getElementById("calculator");
  const postcodeInput = document.getElementById("postcode");
  const basic = panel.dataset.calculator === "Quick estimate";
  let ready = false;
  let calculatedPostcode = "";
  let open = false;

  // Preserve the customer's entered contact details when an estimate is recalculated.
  function clear() {
    ready = false;
    calculatedPostcode = "";
    panel.hidden = true;
    send.disabled = true;
  }

  function roomDescription() {
    return Array.from(document.querySelectorAll(".room")).map(room => {
      const value = selector => room.querySelector(selector)?.value || "";
      const name = value(".name").trim() || "Room";
      const exterior = room.dataset.exterior === "true";
      const dimensions = exterior
        ? value(".length") + " m long × " + value(".height") + " m high (exterior)"
        : value(".length") + " m × " + value(".width") + " m × " + value(".height") + " m (length × width × height)";
      if (!basic) return name + ": " + dimensions;
      const surfaces = ["wall1", "wall2", "wall3", "wall4", "ceiling"]
        .filter(key => room.querySelector("." + key)?.checked)
        .map(key => key === "ceiling" ? "Ceiling" : "Wall " + key.slice(-1));
      return name + ": " + dimensions + "; " + surfaces.join(", ") +
        "; door deductions: " + value(".doors") + "; window deductions: " + value(".windows");
    }).join("\n");
  }

  function setField(name, value) {
    fields.namedItem(name).value = value;
  }

  function refreshSubmission() {
    const pricing = postcodePricing.lookup(postcodeInput.value);
    if (pricing.error || !ready || !calculatedPostcode || pricing.postcode !== calculatedPostcode) {
      status.textContent = "Enter a project postcode in the calculator and calculate your estimate before sending a quotation request.";
      send.disabled = true;
      return false;
    }
    status.textContent = "";
    send.disabled = false;
    return true;
  }

  function update(regionalInfo) {
    const pricing = postcodePricing.lookup(postcodeInput.value);
    if (pricing.error) { clear(); return; }
    ready = true;
    calculatedPostcode = pricing.postcode || "";
    const price = document.getElementById("price").textContent;
    setField("calculator", panel.dataset.calculator);
    setField("estimated_price", price);
    setField("project_area", document.getElementById(basic ? "totalArea" : "area").textContent);
    setField("regional_pricing", regionalInfo || postcodePricing.description(pricing));
    setField("postcode", calculatedPostcode);
    setField("project_measurements", roomDescription());
    const lines = Array.from(document.querySelectorAll("#breakdown .line"));
    setField("itemised_breakdown", lines.map(line => Array.from(line.children).map(el => el.textContent.trim()).join(" | ")).join("\n"));
    requestPrice.textContent = price;
    panel.hidden = false;
    form.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    refreshSubmission();
  }

  toggle.addEventListener("click", () => {
    open = !open;
    form.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      setReference();
      refreshSubmission();
      if (calculatedPostcode) fields.namedItem("name").focus();
      else status.scrollIntoView({block:"nearest", behavior:"smooth"});
    }
  });

  form.addEventListener("submit", event => {
    updateStartDate();
    if (!refreshSubmission() || !form.checkValidity()) {
      event.preventDefault();
      form.reportValidity();
      return;
    }
    setReference();
    submitted = true;
    // Standard HTTPS form submission: Formspree handles anti-spam and delivery.
    // Never display a success message locally before the provider accepts it.
  });

  window.quoteRequest = { clear, update };
})();

