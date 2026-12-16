/* Foundry adapter only. Original scientific core and source data remain unchanged. */
if (new URLSearchParams(location.search).has('foundry')) {
  document.documentElement.classList.add('foundry-chart-fields');
  const embeddedStyle = document.createElement('link');
  embeddedStyle.rel = 'stylesheet';
  embeddedStyle.href = 'foundry-embedded.css';
  document.head.append(embeddedStyle);
  const opticsSection = document.querySelector(".optics-editor");
  const opticsDisclosure = document.createElement("details");
  opticsDisclosure.className = "embedded-optics";
  const opticsTitle = document.createElement("summary");
  opticsTitle.textContent = opticsSection.querySelector("h2").textContent;
  opticsSection.before(opticsDisclosure);
  opticsDisclosure.append(opticsTitle, opticsSection);
  const instrument = document.createElement("details");
  instrument.className = "embedded-instrument";
  const instrumentSummary = document.createElement("summary");
  instrumentSummary.append("Instrument", document.getElementById("instrument-name"));
  const instrumentFields = opticsSection.querySelector(".add-row");
  instrumentFields.before(instrument);
  instrument.append(instrumentSummary, instrumentFields);
  opticsSection.querySelector(".section-bar").hidden = true;
  document.getElementById("load-instrument").textContent = "Load";
  document.getElementById("reset-instrument").textContent = "Reset optics";
  for (const tab of opticsSection.querySelectorAll("[data-optics]")) {
    tab.setAttribute("aria-label", tab.textContent);
    tab.textContent = tab.textContent.replace(" filters", "");
  }

  const opticsContent = document.getElementById("optics-content");
  const renderOriginalOptics = renderOptics;
  let openingNewOptic = false;
  opticsContent.addEventListener("click", event => {
    openingNewOptic = !!event.target.closest("[data-add-optics]");
  }, true);
  renderOptics = function () {
    const openId = opticsContent.querySelector("details[open]")?.dataset.optic;
    renderOriginalOptics();
    const settings = opticsContent.querySelectorAll(".selected-row");
    for (const [index, row] of settings.entries()) {
      const optic = state[optics][index];
      const details = document.createElement("details");
      details.className = "embedded-optic";
      details.name = "optic-settings";
      details.dataset.optic = optic.id;
      details.open = openingNewOptic ? index === settings.length - 1 : optic.id === openId;

      const summary = document.createElement("summary");
      const name = document.createElement("span");
      name.textContent = optic.custom || optic.name;
      const reading = document.createElement("span");
      reading.className = "optic-reading";
      const band = optic.bandwidth === "LP" ? " LP" : optic.bandwidth ? " / " + optic.bandwidth + " nm" : "";
      const wavelength = optic.wavelength ? optic.wavelength + (band || " nm") : "";
      reading.textContent = [wavelength, optic.visible ? "" : "Hidden", optic.active ? "Normalized" : ""].filter(Boolean).join(" · ");
      summary.append(name, reading);
      row.before(details);
      const controls = row.querySelector(".row-main");
      const actions = document.createElement("div");
      actions.className = "optic-row-actions";
      actions.append(...controls.querySelectorAll(":scope > .check, :scope > [data-remove-optics]"));
      row.append(actions);
      details.append(summary, row);
    }
    openingNewOptic = false;
    const clear = opticsContent.querySelector("#clear-active");
    if (clear) clear.hidden = !state.lasers.some(laser => laser.active);
  };
  renderOptics();
  const bulkControls = document.querySelector(".global-dye-controls");
  const bulkHeading = document.createElement("h3");
  bulkHeading.textContent = "All fluorophores";
  document.getElementById("display-settings").append(bulkHeading, bulkControls);

  const measureEditor = () => {
    const modal = !!document.querySelector("dialog[open]");
    parent.postMessage({type: "foundry-chart-height", modal, height: Math.ceil(document.querySelector("main").getBoundingClientRect().height)}, location.origin);
  };
  new ResizeObserver(measureEditor).observe(document.querySelector("main"));
  const dialogs = new MutationObserver(measureEditor);
  document.querySelectorAll("dialog").forEach(dialog => dialogs.observe(dialog, {attributes: true, attributeFilter: ["open"]}));
  const chartStyle = document.createElement("style"); document.head.append(chartStyle);
  const originalWavelengthColor = C.wavelengthColor;
  let currentAppearance = null;
  const normalizeDashedTraces = svg => {
    for (const trace of svg?.querySelectorAll("[stroke-dasharray]") ?? []) {
      trace.setAttribute("stroke-dasharray", "4 3");
      trace.setAttribute("stroke-width", "1.4");
      trace.setAttribute("stroke-linecap", "round");
      trace.setAttribute("stroke-linejoin", "round");
      trace.setAttribute("vector-effect", "non-scaling-stroke");
    }
  };
  const originalRenderPlot = renderPlot;
  renderPlot = function (...args) {
    const result = originalRenderPlot(...args);
    normalizeDashedTraces(document.getElementById((args[1] || "plot") + "-svg"));
    return result;
  };
  const originalExportSVG = exportSVG;
  exportSVG = function () {
    const markup = originalExportSVG();
    if (!markup || !currentAppearance) return markup;
    const document = new DOMParser().parseFromString(markup, 'image/svg+xml');
    for (const svg of document.querySelectorAll('svg')) {
      normalizeDashedTraces(svg);
      const background = [...svg.children].find(node => node.localName === 'rect');
      if (background) background.setAttribute('fill', currentAppearance.background);
      svg.style.background = currentAppearance.background;
    }
    for (const text of document.querySelectorAll('text')) text.setAttribute('fill', currentAppearance.foreground);
    return new XMLSerializer().serializeToString(document.documentElement);
  };
  let receiving = false;
  const originalPersist = persist;
  persist = function () {
    originalPersist();
    if (!receiving) parent.postMessage({type:'foundry-chart-change',state:structuredClone(state)},location.origin);
  };
  addEventListener('message', e => {
    if(e.origin!==location.origin || e.source!==parent || e.data?.type!=='foundry-chart-load') return;
    try {
      const incoming = C.validateState(structuredClone(e.data.state),byUID);
      const appearance=e.data.appearance;
      if(appearance && [appearance.background,appearance.foreground,appearance.muted].every(value=>/^#[0-9a-f]{6}$/i.test(value))) {
        const plot = e.data.plot ?? appearance;
        currentAppearance=plot;
        const root = document.documentElement;
        const surfaceTokens = {
          canvas: appearance.background, surface: appearance.background, ink: appearance.foreground,
          secondary: appearance.muted, muted: appearance.muted, blue: appearance.foreground,
          'filter-fill': appearance.filterFill, 'filter-ink': appearance.filterInk, border: appearance.grid, divider: appearance.divider, 'border-strong': appearance.border,
          subtle: 'color-mix(in srgb, var(--fdy-ink) 8%, var(--fdy-surface))',
        };
        for (const [name, value] of Object.entries(surfaceTokens)) root.style.setProperty('--fdy-' + name, value);
        root.style.colorScheme = appearance.foreground.toLowerCase() === '#ffffff' ? 'dark' : 'light';
        chartStyle.textContent='.plot-svg{background:'+plot.background+'}.plot-svg>rect:first-of-type{fill:'+plot.background+'}.plot-svg text{fill:'+plot.foreground+'}.plot-svg>line{stroke:'+plot.grid+'}';
        C.wavelengthColor=(w)=>plot.colorsByWavelength?.[Math.round(w)-300] ?? originalWavelengthColor(w);
      }
      receiving=true; state=incoming; renderAll(); receiving=false;
    } catch { receiving=false; }
  });
  parent.postMessage({type:'foundry-chart-ready'},location.origin);
}
