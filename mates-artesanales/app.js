(function () {
  "use strict";

  const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Clases reutilizables (un solo lugar para cada patrón)
  const CLS = {
    chipOn: "border-green bg-green text-white",
    chipOff: "border-line bg-card text-ink",
    card: "flex flex-col overflow-hidden rounded-[20px] border border-line bg-card shadow-soft",
    media: "grid aspect-square place-items-center bg-paper-2 p-4.5",
    price: "m-0 text-lg font-bold text-green-deep",
    priceNote: "ml-1 text-sm font-medium text-ink-soft",
    btnPrimary: "inline-flex items-center justify-center rounded-full bg-green px-6 py-3.5 font-semibold text-white no-underline hover:bg-green-deep",
    btnSmall: "inline-flex items-center rounded-full bg-green px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-green-deep",
    badge: "inline-block rounded-full bg-marigold px-3.5 py-1 text-sm font-semibold text-ink",
  };

  // ---------- Ilustración SVG de un mate (se usa si no hay foto) ----------
  /**
   * Dibuja una flor simple de cinco pétalos; es el motivo base de las ilustraciones.
   */
  function flower(x, y, petal, r) {
    let s = "";
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      s += `<circle cx="${(x + Math.cos(a) * r * 1.05).toFixed(1)}" cy="${(y + Math.sin(a) * r * 1.05).toFixed(1)}" r="${(r * 0.6).toFixed(1)}" fill="${petal}"/>`;
    }
    return s + `<circle cx="${x}" cy="${y}" r="${(r * 0.42).toFixed(1)}" fill="#F2B84B"/>`;
  }

  /**

   * Genera una ilustración del mate para mostrar algo lindo mientras no haya foto real.

   */

  function mateSVG(p) {
    const st = p.style;
    let deco = "";
    if (st.pattern === "flores") {
      const spots = [[104, 112], [146, 98], [132, 150], [92, 158], [158, 178], [120, 190]];
      spots.forEach(([x, y], i) => {
        deco += flower(x, y, i % 2 ? st.accent : "#FFFFFF", 9);
        deco += `<path d="M${x} ${y + 12} q-4 10 2 18" stroke="${st.leaf}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      });
    } else if (st.pattern === "dibujos") {
      deco += `<circle cx="120" cy="120" r="20" fill="${st.accent}"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        deco += `<line x1="${120 + Math.cos(a) * 30}" y1="${120 + Math.sin(a) * 30}" x2="${120 + Math.cos(a) * 42}" y2="${120 + Math.sin(a) * 42}" stroke="${st.accent}" stroke-width="4" stroke-linecap="round"/>`;
      }
      deco += `<path d="M76 178 q11 -12 22 0 t22 0 t22 0 t22 0" stroke="${st.accent}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    } else {
      deco += `<text x="120" y="150" text-anchor="middle" font-size="84" font-family="Fraunces, Georgia, serif" font-weight="700" fill="${st.accent}">${escapeHTML(st.initial || "•")}</text>`;
    }
    return `
      <svg viewBox="0 0 240 240" role="img" aria-label="Ilustración de ${escapeHTML(p.name)}">
        <ellipse cx="120" cy="222" rx="72" ry="9" fill="rgba(46,42,38,.10)"/>
        <path d="M122 14 L134 58" stroke="#C9B79C" stroke-width="7" stroke-linecap="round"/>
        <circle cx="122" cy="12" r="8" fill="#C9B79C"/>
        <path d="M60 66 C40 120 50 200 120 204 C190 200 200 120 180 66 Z" fill="${st.body}" stroke="${st.rim}" stroke-width="3"/>
        <ellipse cx="120" cy="66" rx="60" ry="12" fill="${st.rim}"/>
        ${deco}
      </svg>`;
  }

  /**

   * Evita que textos cargados en data.js rompan el HTML o inyecten código.

   */

  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /**

   * Arma el link de WhatsApp con el mensaje escrito, porque todas las consultas llegan por ahí.

   */

  function waLink(message) {
    return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
  }

  // ---------- Datos del sitio ----------
  /**
   * Vuelca nombre, WhatsApp y redes de data.js en la página para editar todo en un solo lugar.
   */
  function applySiteData() {
    $$("[data-site='name']").forEach((el) => (el.textContent = SITE.name));
    $$("[data-wa='general']").forEach((el) => (el.href = waLink(`Hola! Vi tu sitio de ${SITE.name} y quería hacer una consulta.`)));
    $("#year").textContent = new Date().getFullYear();
    document.title = `${SITE.name}: mates pintados a mano`;

    const links = [
      { label: "WhatsApp", href: waLink("Hola! Quiero hacer una consulta."), external: true },
      { label: "Instagram", href: SITE.instagram, external: true },
      { label: "Facebook", href: SITE.facebook, external: true },
      { label: "Email", href: `mailto:${SITE.email}`, external: false },
    ];
    $("#social-links").innerHTML = links
      .map((l) => `<li><a class="inline-block rounded-full bg-green-tint px-4 py-2 text-sm font-semibold text-green-deep no-underline hover:bg-green hover:text-white" href="${l.href}" ${l.external ? 'target="_blank" rel="noopener"' : ""}>${l.label}</a></li>`)
      .join("");
  }

  // ---------- Productos ----------
  const CATEGORIES = [
    { id: "todos", label: "Todos" },
    { id: "flores", label: "Flores" },
    { id: "dibujos", label: "Dibujos" },
    { id: "personalizados", label: "A medida" },
  ];

  /**

   * Permite filtrar el catálogo por estilo para encontrar rápido el tipo de mate buscado.

   */

  function renderFilters() {
    const wrap = $("#filtros");
    const chipBase = "rounded-full border-[1.5px] px-4.5 py-2.5 text-sm font-medium cursor-pointer";
    wrap.innerHTML = CATEGORIES.map(
      (c, i) => `<button type="button" class="${chipBase} ${i === 0 ? CLS.chipOn : CLS.chipOff}" data-cat="${c.id}" aria-pressed="${i === 0}">${c.label}</button>`
    ).join("");
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-cat]");
      if (!btn) return;
      $$("button[data-cat]", wrap).forEach((b) => {
        const on = b === btn;
        b.setAttribute("aria-pressed", String(on));
        b.classList.toggle("bg-green", on);
        b.classList.toggle("border-green", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("bg-card", !on);
        b.classList.toggle("border-line", !on);
        b.classList.toggle("text-ink", !on);
      });
      renderProducts(btn.dataset.cat);
    });
  }

  /**

   * Usa la foto real si existe y, si no, la ilustración, para que ninguna tarjeta quede vacía.

   */

  function productMedia(p) {
    if (p.image) {
      return `<img class="h-full w-full object-cover" src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}" loading="lazy">`;
    }
    return `<div class="h-full w-full">${mateSVG(p)}</div>`;
  }

  /**

   * Muestra el catálogo según el filtro elegido, con precio y botón de consulta.

   */

  function renderProducts(cat = "todos") {
    const list = PRODUCTS.filter((p) => cat === "todos" || p.category === cat);
    $("#product-grid").innerHTML = list
      .map(
        (p) => `
        <article class="${CLS.card}${p.available ? "" : " opacity-80"}">
          <button type="button" class="block w-full cursor-pointer text-left focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-marigold" data-id="${p.id}" aria-label="Ver detalles de ${escapeHTML(p.name)}">
            <div class="${CLS.media}${p.available ? "" : " grayscale-[0.6]"}">${productMedia(p)}</div>
            <div class="px-5 pt-4.5 pb-1.5">
              <h3 class="mb-1">${escapeHTML(p.name)}</h3>
              <p class="mb-2.5 text-sm text-ink-soft">${escapeHTML(p.short)}</p>
              <p class="${CLS.price}">${fmt.format(p.price)} <span class="${CLS.priceNote}">${escapeHTML(p.priceNote)}</span></p>
            </div>
          </button>
          <div class="mt-auto px-5 pt-3 pb-5">
            ${p.available
              ? `<a class="${CLS.btnSmall}" target="_blank" rel="noopener" href="${waLink(`Hola! Quiero consultar por el mate "${p.name}".`)}">Consultar</a>`
              : `<span class="${CLS.badge}">Próximamente</span>`}
          </div>
        </article>`
      )
      .join("");
    $("#product-empty").hidden = list.length > 0;
  }

  // ---------- Diálogo de producto ----------
  /**
   * Abre la ficha con más detalle para decidir la compra sin salir de la página.
   */
  function openProduct(id) {
    const p = PRODUCTS.find((x) => x.id === id);
    if (!p) return;
    const dialog = $("#product-dialog");
    $("#dialog-body").innerHTML = `
      <div class="grid md:grid-cols-2">
        <div class="grid place-items-center bg-paper-2 p-7">
          <div class="w-[min(100%,320px)]">${productMedia(p)}</div>
        </div>
        <div class="p-7">
          <h2 class="mb-2 text-2xl" id="dialog-titulo">${escapeHTML(p.name)}</h2>
          <p class="${CLS.price}">${fmt.format(p.price)} <span class="${CLS.priceNote}">${escapeHTML(p.priceNote)}</span></p>
          <p class="my-4 text-ink-soft">${escapeHTML(p.details)}</p>
          ${p.available
            ? `<a class="${CLS.btnPrimary}" target="_blank" rel="noopener" href="${waLink(`Hola! Quiero consultar por el mate "${p.name}" (${fmt.format(p.price)}).`)}">Consultar por WhatsApp</a>`
            : `<p class="${CLS.badge}">Próximamente. Dejá tu WhatsApp y te avisamos.</p>`}
        </div>
      </div>`;
    dialog.showModal();
  }

  // ---------- Talleres ----------
  /**
   * Lista los talleres y llena el selector de inscripción con las mismas fechas.
   */
  function renderWorkshops() {
    $("#workshop-grid").innerHTML = WORKSHOPS.map(
      (w) => `
      <article class="flex flex-col rounded-[20px] border border-line bg-card p-6 shadow-soft">
        <p class="mb-1.5 text-sm font-semibold text-green">${escapeHTML(w.date)} · ${escapeHTML(w.time)}</p>
        <h3>${escapeHTML(w.title)}</h3>
        <p class="text-sm text-ink-soft">${escapeHTML(w.description)}</p>
        <p class="mt-auto text-sm text-ink-soft">${escapeHTML(w.place)}</p>
        <p class="mt-3 flex items-center justify-between border-t border-dashed border-line pt-3">
          <span class="${CLS.price}">${fmt.format(w.price)}</span>
          <span class="text-sm text-ink-soft">${w.spots} lugares</span>
        </p>
      </article>`
    ).join("");

    $("#form-inscripcion select[name='taller']").innerHTML = WORKSHOPS.map(
      (w) => `<option value="${w.id}">${escapeHTML(w.title)} (${escapeHTML(w.date)})</option>`
    ).join("");
  }

  // ---------- Select de consultas ----------
  /**
   * Deja elegir el mate en la consulta para que el mensaje llegue con contexto.
   */
  function renderProductSelect() {
    $("#form-consulta select[name='producto']").innerHTML =
      `<option value="">Todavía no lo sé</option>` +
      PRODUCTS.map((p) => `<option value="${p.id}">${escapeHTML(p.name)}</option>`).join("") +
      `<option value="otro">Otra cosa</option>`;
  }

  // ---------- Formularios que abren WhatsApp ----------
  /**
   * Muestra qué falta completar en el formulario, en vez de fallar en silencio.
   */
  function setError(form, msg) {
    const el = $(".form-error", form);
    el.textContent = msg;
    el.hidden = !msg;
  }

  /**

   * Valida el formulario y, si está completo, abre WhatsApp con el mensaje armado.

   */

  function bindForm(form, rules) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      const problem = rules.validate(data);
      if (problem) {
        setError(form, problem);
        const field = form.querySelector(`[name='${rules.focus(data)}']`);
        if (field) field.focus();
        return;
      }
      setError(form, "");
      window.open(waLink(rules.message(data)), "_blank", "noopener");
    });
  }

  bindForm($("#form-inscripcion"), {
    validate: (d) => {
      if (!d.nombre?.trim()) return "Escribí tu nombre para inscribirte.";
      if (!d.telefono?.trim()) return "Dejanos un teléfono o WhatsApp para confirmarte.";
      return "";
    },
    focus: (d) => (!d.nombre?.trim() ? "nombre" : "telefono"),
    message: (d) => {
      const w = WORKSHOPS.find((x) => x.id === d.taller);
      return `Hola! Quiero inscribirme al taller "${w ? w.title : ""}" (${w ? w.date : ""}). Nombre: ${d.nombre}. Teléfono: ${d.telefono}. Lugares: ${d.cupos}.`;
    },
  });

  bindForm($("#form-consulta"), {
    validate: (d) => (!d.mensaje?.trim() ? "Escribí tu consulta antes de enviar." : ""),
    focus: () => "mensaje",
    message: (d) => {
      const p = PRODUCTS.find((x) => x.id === d.producto);
      const sobre = p ? ` sobre el mate "${p.name}"` : "";
      return `Hola! Soy ${d.nombre || "una persona"}. Tengo una consulta${sobre}: ${d.mensaje}`;
    },
  });

  // ---------- Anuncios laterales ----------
  /**
   * Pinta los espacios publicitarios laterales a partir de la lista de data.js.
   */
  function renderAds() {
    const html = ADS.map(
      (ad) => `
      <a class="grid gap-2 rounded-[20px] border border-line border-t-6 bg-card p-5 text-ink no-underline shadow-soft" style="border-top-color:${escapeHTML(ad.color)}" href="${escapeHTML(ad.href)}">
        <span class="text-xs text-ink-soft">Publicidad</span>
        <strong class="font-display text-lg leading-tight text-green-deep">${escapeHTML(ad.title)}</strong>
        <span class="text-sm text-ink-soft">${escapeHTML(ad.text)}</span>
        <span class="mt-1 font-semibold text-green">${escapeHTML(ad.cta)}</span>
      </a>`
    ).join("");
    $$(".rail").forEach((rail) => (rail.innerHTML = html));
  }

  // ---------- Hero ----------
  /**
   * Arma la composición de tres mates de la portada con los primeros productos.
   */
  function renderHero() {
    const picks = [PRODUCTS[0], PRODUCTS[1], PRODUCTS[2]];
    const pos = [
      "-translate-x-[40%] -translate-y-[4%] -rotate-[7deg] z-10",
      "-translate-y-[20%] scale-[1.12] z-20",
      "translate-x-[40%] -translate-y-[2%] rotate-[8deg] z-10",
    ];
    $("#hero-mates").innerHTML = picks
      .map((p, i) => `<div class="w-[36%] drop-shadow-lg ${pos[i]}">${mateSVG(p)}</div>`)
      .join("");
  }

  // ---------- Video (carga bajo demanda) ----------
  /**
   * Carga el video recién al tocarlo, así la página abre rápido y sin cookies de YouTube.
   */
  function renderVideo() {
    if (!SITE.videoId) return;
    const frame = $("#video-frame");
    frame.innerHTML = `
      <button type="button" class="absolute inset-0 grid content-center place-items-center gap-3 bg-green/70 font-semibold text-white focus-visible:outline-3 focus-visible:-outline-offset-6 focus-visible:outline-marigold" aria-label="Reproducir video: ${escapeHTML(SITE.videoTitle)}">
        <span class="relative mx-auto size-18 rounded-full bg-marigold" aria-hidden="true"></span>
        <span>Reproducir video</span>
      </button>`;
    $("button", frame).addEventListener("click", () => {
      frame.innerHTML = `<iframe class="absolute inset-0 h-full w-full border-0" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(SITE.videoId)}?rel=0" title="${escapeHTML(SITE.videoTitle)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
    });
  }

  // ---------- Diálogo: abrir y cerrar ----------
  /**
   * Conecta la apertura y el cierre de la ficha de producto, incluido el clic afuera.
   */
  function bindDialog() {
    const dialog = $("#product-dialog");
    $("#product-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-id]");
      if (btn) openProduct(btn.dataset.id);
    });
    $("button[aria-label='Cerrar']", dialog).addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close(); // clic fuera del contenido
    });
  }

  // ---------- Inicio ----------
  applySiteData();
  renderFilters();
  renderProducts();
  renderWorkshops();
  renderProductSelect();
  renderAds();
  renderHero();
  renderVideo();
  bindDialog();
})();
