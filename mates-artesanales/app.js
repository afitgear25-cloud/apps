(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

  // Clases que se repiten en el HTML generado: un solo lugar para cambiarlas.
  const CLS = {
    chip: "min-h-11 cursor-pointer rounded-full border-[1.5px] px-4.5 text-sm font-medium",
    chipOn: ["border-green", "bg-green", "text-white"],
    chipOff: ["border-line", "bg-card", "text-ink"],
    card: "flex flex-col overflow-hidden rounded-[20px] border border-line bg-card shadow-soft",
    price: "m-0 text-lg font-bold text-green-deep",
    priceNote: "ml-1 text-sm font-medium text-ink-soft",
    btnSmall: "inline-flex min-h-10 items-center rounded-full bg-green px-4 text-sm font-semibold text-white no-underline hover:bg-green-deep",
    linkSmall: "inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-green underline-offset-4 hover:underline",
    badge: "inline-block rounded-full bg-marigold px-3.5 py-1 text-sm font-semibold text-ink",
    promoTones: ["bg-sky-tint", "bg-rose/30", "bg-marigold/25"],
  };

  // Paletas para ilustrar mates de la planilla que todavía no tienen foto.
  const FALLBACK_STYLES = [
    { body: "#F6E3C6", accent: "#E9836F", pattern: "flores", shape: "calabaza" },
    { body: "#CFE6F2", accent: "#F2B84B", pattern: "dibujos", shape: "ceramica" },
    { body: "#3E5C4A", accent: "#F4B6B0", pattern: "flores", shape: "calabaza" },
    { body: "#F4D9D3", accent: "#3E5C4A", pattern: "flores", shape: "madera" },
  ];

  /* =====================================================================
     Utilidades
     ===================================================================== */

  /**
   * Evita que un texto cargado en la planilla rompa el HTML o inyecte código.
   */
  function escapeHTML(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /**
   * Descarta links peligrosos (javascript:, data:) que alguien pudiera pegar en la planilla.
   */
  function safeUrl(url) {
    const u = String(url ?? "").trim();
    if (!u || /^\s*(javascript|data|vbscript):/i.test(u)) return "";
    return u;
  }

  /**
   * Convierte un link de Google Drive en una imagen que el navegador puede mostrar,
   * porque el link de "compartir" abre una página, no la foto.
   */
  function imageUrl(url) {
    const u = safeUrl(url);
    if (!/drive\.google\.com/.test(u)) return u;
    const m = u.match(/\/d\/([\w-]{10,})/) || u.match(/[?&]id=([\w-]{10,})/);
    return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1200` : u;
  }

  /**
   * Arma el link de WhatsApp con el mensaje ya escrito: todas las consultas llegan por ahí.
   */
  function waLink(message) {
    return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Muestra el precio con formato argentino o invita a consultar si no está cargado.
   */
  function priceText(p) {
    return Number.isFinite(p.price) && p.price > 0 ? money.format(p.price) : "Consultar precio";
  }

  /**
   * Oscurece un color para el borde y la boca del mate, así la ilustración tiene volumen.
   */
  function darken(hex, amount = 0.14) {
    const n = parseInt(hex.replace("#", ""), 16);
    const ch = (shift) => Math.round(((n >> shift) & 255) * (1 - amount));
    return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
  }

  /* =====================================================================
     Planilla de Google
     ===================================================================== */

  /**
   * Lee el CSV que devuelve Google Sheets, respetando comas y saltos dentro de comillas.
   */
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  /**
   * Normaliza los encabezados ("Nota precio", "Foto 2") para que no importen tildes ni mayúsculas.
   */
  function headerKey(h) {
    return h.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  }

  /**
   * Convierte las filas del CSV en objetos usando la primera fila como nombres de columna.
   */
  function rowsToObjects(rows) {
    const [head, ...body] = rows;
    if (!head) return [];
    const keys = head.map(headerKey);
    return body
      .filter((r) => r.some((cell) => cell.trim()))
      .map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
  }

  /**
   * Descarga una pestaña de la planilla publicada; así Amora actualiza todo sin tocar la página.
   */
  async function fetchTab(tab) {
    const custom = SHEET.urls && SHEET.urls[tab];
    const url = custom || `https://docs.google.com/spreadsheets/d/${SHEET.id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET.tabs[tab])}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`No se pudo leer la pestaña ${tab}`);
    return rowsToObjects(parseCSV(await res.text()));
  }

  /**
   * Traduce una fila de la pestaña "productos" al formato que usa la página.
   */
  function mapProduct(r, i) {
    const digits = (r.precio || "").replace(/[^\d]/g, "");
    return {
      name: r.nombre,
      category: r.categoria || "Otros",
      price: digits ? Number(digits) : NaN,
      priceNote: r.notaprecio || "",
      short: r.descripcion || "",
      details: r.detalles || r.descripcion || "",
      images: [r.foto, r.foto2, r.foto3, r.foto4].map(imageUrl).filter(Boolean),
      available: !/^(no|agotado|sin stock)/i.test(r.disponible || ""),
      style: FALLBACK_STYLES[i % FALLBACK_STYLES.length],
    };
  }

  /**
   * Traduce una fila de "promos": las propias van en la franja y las de aliados en su sección.
   */
  function mapPromo(r) {
    return {
      type: /alia|amig|negocio/i.test(r.tipo || "") ? "aliado" : "propia",
      title: r.titulo, text: r.texto || "", button: r.boton || "", link: r.link || "", image: r.imagen || "",
    };
  }

  /**
   * Traduce una fila de "talleres" al formato de las tarjetas de inscripción.
   */
  function mapWorkshop(r) {
    const digits = (r.precio || "").replace(/[^\d]/g, "");
    return {
      title: r.titulo, date: r.fecha || "", time: r.horario || "", place: r.lugar || "",
      price: digits ? Number(digits) : NaN, spots: r.cupos || "", description: r.descripcion || "",
    };
  }

  /**
   * Junta productos, promos y talleres: de la planilla si está configurada, si no los ejemplos.
   * Si una pestaña falla, se usan los ejemplos de esa parte para que la página nunca quede vacía.
   */
  async function loadData() {
    const samples = {
      products: SAMPLE_PRODUCTS.map((p) => ({ ...p, images: p.images.map(imageUrl) })),
      promos: SAMPLE_PROMOS,
      workshops: SAMPLE_WORKSHOPS,
    };
    if (!SHEET.id && !SHEET.urls) return samples;

    const [prod, promo, work] = await Promise.allSettled(["productos", "promos", "talleres"].map(fetchTab));
    return {
      products: prod.status === "fulfilled" ? prod.value.filter((r) => r.nombre).map(mapProduct) : samples.products,
      promos: promo.status === "fulfilled" ? promo.value.filter((r) => r.titulo).map(mapPromo) : samples.promos,
      workshops: work.status === "fulfilled" ? work.value.filter((r) => r.titulo && r.fecha).map(mapWorkshop) : [],
    };
  }

  /* =====================================================================
     Ilustración del mate (vista previa y productos sin foto)
     ===================================================================== */

  const SHAPES = {
    calabaza: { body: "M60 66 C40 120 50 200 120 204 C190 200 200 120 180 66 Z", rimY: 66, rimRx: 60, hw: 50 },
    madera: { body: "M64 66 L78 194 Q120 210 162 194 L176 66 Z", rimY: 66, rimRx: 56, hw: 42 },
    ceramica: { body: "M66 72 L66 190 Q120 208 174 190 L174 72 Z", rimY: 72, rimRx: 54, hw: 42 },
    vidrio: { body: "M80 50 L80 194 Q120 208 160 194 L160 50 Z", rimY: 50, rimRx: 40, hw: 30 },
  };

  /**
   * Dibuja una flor de cinco pétalos: es el motivo más pedido en los mates de Amora.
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
   * Genera el SVG de un mate según forma, colores y diseño, para que la clienta
   * vea una idea de su pedido antes de consultar.
   */
  function drawMate({ shape = "calabaza", body, accent, pattern, text = "" }, label = "Ilustración de un mate") {
    const sh = SHAPES[shape] || SHAPES.calabaza;
    const rim = darken(body);
    const leaf = body.toLowerCase() === "#3e5c4a" ? "#F2B84B" : "#7FA98B";
    const r = sh.hw < 40 ? 7.5 : 9;
    const word = text.trim();
    let deco = "";

    if (pattern === "flores") {
      const spots = [[-0.34, 112], [0.5, 102], [0.22, 150], [-0.56, 160], [0.62, 178], [-0.08, 190]];
      spots
        .filter(([, y]) => !word || y > 118)
        .forEach(([dx, y], i) => {
          const x = Math.round(120 + dx * sh.hw);
          deco += flower(x, y, i % 2 ? accent : "#FFFFFF", r);
          deco += `<path d="M${x} ${y + r + 3} q-4 8 2 15" stroke="${leaf}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
        });
    } else if (pattern === "dibujos") {
      const sun = sh.hw < 40 ? 15 : 20;
      deco += `<circle cx="120" cy="138" r="${sun}" fill="${accent}"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        deco += `<line x1="${(120 + Math.cos(a) * sun * 1.5).toFixed(1)}" y1="${(138 + Math.sin(a) * sun * 1.5).toFixed(1)}" x2="${(120 + Math.cos(a) * sun * 2.05).toFixed(1)}" y2="${(138 + Math.sin(a) * sun * 2.05).toFixed(1)}" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`;
      }
      const seg = Math.round((sh.hw * 1.6) / 4);
      deco += `<path d="M${120 - seg * 2} 186 q${seg / 2} -10 ${seg} 0 t${seg} 0 t${seg} 0 t${seg} 0" stroke="${accent}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    } else if (pattern === "libre") {
      deco += `<circle cx="120" cy="140" r="${Math.round(sh.hw * 0.62)}" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="6 7"/>`;
      deco += `<text x="120" y="154" text-anchor="middle" font-size="40" font-family="Fraunces, Georgia, serif" font-weight="700" fill="${accent}">?</text>`;
    }

    if (word) {
      const big = pattern === "nombre";
      const size = big ? Math.min(78, Math.floor((sh.hw * 1.8) / (word.length * 0.58))) : Math.min(22, Math.floor((sh.hw * 1.8) / (word.length * 0.55)));
      const y = big ? 148 : sh.rimY + 38;
      deco += `<text x="120" y="${y}" text-anchor="middle" font-size="${size}" font-family="Fraunces, Georgia, serif" font-weight="700" fill="${accent}">${escapeHTML(word)}</text>`;
    }

    const top = Math.max(14, sh.rimY - 48);
    return `
      <svg viewBox="0 0 240 240" role="img" aria-label="${escapeHTML(label)}">
        <ellipse cx="120" cy="222" rx="72" ry="9" fill="rgba(46,42,38,.10)"/>
        <path d="M122 ${top} L134 ${sh.rimY - 6}" stroke="#C9B79C" stroke-width="7" stroke-linecap="round"/>
        <circle cx="122" cy="${top - 2}" r="8" fill="#C9B79C"/>
        <path d="${sh.body}" fill="${body}" stroke="${rim}" stroke-width="3"/>
        <ellipse cx="120" cy="${sh.rimY}" rx="${sh.rimRx}" ry="12" fill="${rim}"/>
        ${deco}
      </svg>`;
  }

  /* =====================================================================
     Datos generales del sitio
     ===================================================================== */

  /**
   * Vuelca nombre, lugar, WhatsApp y redes de data.js en toda la página.
   */
  function applySiteData() {
    $$("[data-site='name']").forEach((el) => (el.textContent = SITE.name));
    $$("[data-site='place']").forEach((el) => (el.textContent = SITE.place));
    $$("[data-wa='general']").forEach((el) => (el.href = waLink(`Hola ${SITE.name}! Vi la página y quería hacer una consulta.`)));
    $("#year").textContent = new Date().getFullYear();

    const links = [
      { label: "Escribir por WhatsApp", href: waLink(`Hola ${SITE.name}! Quería hacer una consulta.`), main: true },
      SITE.instagram && { label: `Instagram ${SITE.instagramUser || ""}`.trim(), href: SITE.instagram },
      SITE.facebook && { label: "Facebook", href: SITE.facebook },
    ].filter(Boolean);
    $("#social-links").innerHTML = links
      .map((l) => `<li><a class="${l.main ? "btn-primary" : "btn-outline"} w-full sm:w-auto" href="${escapeHTML(l.href)}" target="_blank" rel="noopener">${escapeHTML(l.label)}</a></li>`)
      .join("");
  }

  /* =====================================================================
     Catálogo
     ===================================================================== */

  let PRODUCTS = [];

  /**
   * Usa la foto real si existe y, si no, la ilustración, para que ninguna tarjeta quede vacía.
   */
  function productMedia(p, index = 0) {
    const src = p.images[index];
    if (src) return `<img class="h-full w-full object-cover" src="${escapeHTML(src)}" alt="${escapeHTML(p.name)}" loading="lazy" referrerpolicy="no-referrer">`;
    return drawMate(p.style, `Ilustración de ${p.name}`);
  }

  /**
   * Crea los filtros a partir de las categorías que haya en la planilla.
   */
  function renderFilters() {
    const cats = ["Todos", ...new Set(PRODUCTS.map((p) => p.category))];
    const wrap = $("#filtros");
    wrap.hidden = cats.length < 3;
    wrap.innerHTML = cats
      .map((c, i) => `<button type="button" class="${CLS.chip} ${(i === 0 ? CLS.chipOn : CLS.chipOff).join(" ")}" data-cat="${escapeHTML(c)}" aria-pressed="${i === 0}">${escapeHTML(c)}</button>`)
      .join("");
    wrap.onclick = (e) => {
      const btn = e.target.closest("button[data-cat]");
      if (!btn) return;
      $$("button[data-cat]", wrap).forEach((b) => {
        const on = b === btn;
        b.setAttribute("aria-pressed", String(on));
        CLS.chipOn.forEach((c) => b.classList.toggle(c, on));
        CLS.chipOff.forEach((c) => b.classList.toggle(c, !on));
      });
      renderProducts(btn.dataset.cat);
    };
  }

  /**
   * Muestra las tarjetas del catálogo según el filtro elegido.
   */
  function renderProducts(cat = "Todos") {
    const list = PRODUCTS.map((p, i) => ({ p, i })).filter(({ p }) => cat === "Todos" || p.category === cat);
    $("#product-grid").innerHTML = list
      .map(({ p, i }) => {
        const custom = /personaliz|a medida/i.test(p.category);
        return `
        <article class="${CLS.card}">
          <button type="button" class="block w-full cursor-pointer text-left focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-marigold" data-index="${i}" aria-label="Ver fotos y detalles de ${escapeHTML(p.name)}">
            <div class="relative grid aspect-square place-items-center overflow-hidden bg-paper-2 ${p.images[0] ? "" : "p-4.5"} ${p.available ? "" : "grayscale-[0.5]"}">
              ${productMedia(p)}
              ${p.images.length > 1 ? `<span class="absolute right-3 bottom-3 rounded-full bg-card/90 px-2.5 py-1 text-xs font-semibold text-ink">${p.images.length} fotos</span>` : ""}
            </div>
            <div class="px-5 pt-4.5 pb-1.5">
              <h3 class="mb-1 text-lg">${escapeHTML(p.name)}</h3>
              <p class="mb-2.5 text-sm text-ink-soft">${escapeHTML(p.short)}</p>
              <p class="${CLS.price}">${p.priceNote ? `<span class="${CLS.priceNote} ml-0 mr-1">${escapeHTML(p.priceNote)}</span>` : ""}${priceText(p)}</p>
            </div>
          </button>
          <div class="mt-auto flex flex-wrap items-center gap-1 px-5 pt-3 pb-5">
            ${p.available
              ? `<a class="${CLS.btnSmall}" target="_blank" rel="noopener" href="${waLink(`Hola ${SITE.name}! Quiero consultar por el mate "${p.name}".`)}">Consultar</a>`
              : `<span class="${CLS.badge}">Agotado</span>`}
            ${custom ? `<a class="${CLS.linkSmall}" href="#arma-tu-mate">Armar el mío</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
  }

  /**
   * Abre la ficha con todas las fotos y el detalle, para decidir sin salir de la página.
   */
  function openProduct(index) {
    const p = PRODUCTS[index];
    if (!p) return;
    const thumbs = p.images.length > 1
      ? `<div class="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Fotos">
          ${p.images.map((src, i) => `<button type="button" class="size-16 cursor-pointer overflow-hidden rounded-xl border-2 ${i === 0 ? "border-green" : "border-transparent"}" data-thumb="${i}" aria-label="Ver foto ${i + 1}"><img class="h-full w-full object-cover" src="${escapeHTML(src)}" alt="" referrerpolicy="no-referrer"></button>`).join("")}
        </div>`
      : "";
    $("#dialog-body").innerHTML = `
      <div class="grid md:grid-cols-2">
        <div class="bg-paper-2 p-6">
          <div class="mx-auto grid aspect-square w-full max-w-[360px] place-items-center overflow-hidden rounded-2xl" id="dialog-main">${productMedia(p)}</div>
          ${thumbs}
        </div>
        <div class="p-7">
          <p class="mb-1 text-sm font-semibold text-green">${escapeHTML(p.category)}</p>
          <h2 class="mb-2 text-2xl" id="dialog-titulo">${escapeHTML(p.name)}</h2>
          <p class="${CLS.price}">${p.priceNote ? `<span class="${CLS.priceNote} ml-0 mr-1">${escapeHTML(p.priceNote)}</span>` : ""}${priceText(p)}</p>
          <p class="my-4 text-ink-soft">${escapeHTML(p.details)}</p>
          <div class="flex flex-wrap gap-3">
            ${p.available
              ? `<a class="btn-primary" target="_blank" rel="noopener" href="${waLink(`Hola ${SITE.name}! Quiero consultar por el mate "${p.name}" (${priceText(p)}).`)}">Consultar por WhatsApp</a>`
              : `<a class="btn-primary" target="_blank" rel="noopener" href="${waLink(`Hola ${SITE.name}! Vi que el mate "${p.name}" está agotado. ¿Se puede encargar uno?`)}">Preguntar si se puede encargar</a>`}
            <a class="btn-outline" href="#arma-tu-mate" data-close>Quiero uno personalizado</a>
          </div>
        </div>
      </div>`;
    const dialog = $("#product-dialog");
    dialog.onclick = (e) => {
      const thumb = e.target.closest("[data-thumb]");
      if (thumb) {
        const i = Number(thumb.dataset.thumb);
        $("#dialog-main").innerHTML = productMedia(p, i);
        $$("[data-thumb]", dialog).forEach((b) => {
          b.classList.toggle("border-green", b === thumb);
          b.classList.toggle("border-transparent", b !== thumb);
        });
      }
      if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
    };
    dialog.showModal();
  }

  /* =====================================================================
     Armá tu mate
     ===================================================================== */

  /**
   * Crea las opciones del armador como botones de radio accesibles con teclado.
   */
  function renderBuilderOptions() {
    const pill = (name, value, label, checked) =>
      `<label><input class="peer sr-only" type="radio" name="${name}" value="${escapeHTML(value)}" ${checked ? "checked" : ""}><span class="opt-pill">${escapeHTML(label)}</span></label>`;
    const swatch = (name, value, label, checked) =>
      `<label title="${escapeHTML(label)}"><input class="peer sr-only" type="radio" name="${name}" value="${escapeHTML(value)}" ${checked ? "checked" : ""}><span class="opt-swatch"><svg class="size-8" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${escapeHTML(value)}" stroke="rgba(46,42,38,.15)"/></svg><span class="sr-only">${escapeHTML(label)}</span></span></label>`;

    $("#opt-tipo").insertAdjacentHTML("beforeend", BUILDER.tipos.map((t, i) => pill("tipo", t.id, t.label, i === 0)).join(""));
    $("#opt-fondo").insertAdjacentHTML("beforeend", BUILDER.fondos.map((c, i) => swatch("fondo", c.color, c.label, i === 1)).join(""));
    $("#opt-diseno").insertAdjacentHTML("beforeend", BUILDER.disenos.map((d, i) => pill("diseno", d.id, d.label, i === 0)).join(""));
    $("#opt-detalle").insertAdjacentHTML("beforeend", BUILDER.detalles.map((c, i) => swatch("detalle", c.color, c.label, i === 0)).join(""));
  }

  /**
   * Lee lo que eligió la clienta y lo traduce a nombres legibles para el mensaje.
   */
  function builderState() {
    const f = new FormData($("#builder"));
    const tipo = BUILDER.tipos.find((t) => t.id === f.get("tipo")) || BUILDER.tipos[0];
    const fondo = BUILDER.fondos.find((c) => c.color === f.get("fondo")) || BUILDER.fondos[0];
    const diseno = BUILDER.disenos.find((d) => d.id === f.get("diseno")) || BUILDER.disenos[0];
    const detalle = BUILDER.detalles.find((c) => c.color === f.get("detalle")) || BUILDER.detalles[0];
    return { tipo, fondo, diseno, detalle, texto: (f.get("texto") || "").trim(), idea: (f.get("idea") || "").trim() };
  }

  /**
   * Redibuja la vista previa y el resumen cada vez que cambia una opción.
   */
  function updateBuilder() {
    const s = builderState();
    $("#builder-preview").innerHTML = drawMate(
      { shape: s.tipo.shape, body: s.fondo.color, accent: s.detalle.color, pattern: s.diseno.id, text: s.texto },
      `Vista previa: mate de ${s.tipo.label.toLowerCase()} color ${s.fondo.label.toLowerCase()}`
    );
    const parts = [`Mate de ${s.tipo.label.toLowerCase()}`, `fondo ${s.fondo.label.toLowerCase()}`, `${s.diseno.label.toLowerCase()} en ${s.detalle.label.toLowerCase()}`];
    if (s.texto) parts.push(`con el texto "${s.texto}"`);
    $("#builder-summary").textContent = parts.join(", ") + ".";
  }

  /**
   * Conecta el armador: vista previa en vivo y envío del diseño por WhatsApp.
   */
  function bindBuilder() {
    const form = $("#builder");
    form.addEventListener("input", updateBuilder);
    form.addEventListener("change", updateBuilder);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const s = builderState();
      const lines = [
        `Hola ${SITE.name}! Quiero consultar por un mate personalizado:`,
        `- Tipo de mate: ${s.tipo.label}`,
        `- Color de fondo: ${s.fondo.label}`,
        `- Diseño: ${s.diseno.label}`,
        `- Color de los detalles: ${s.detalle.label}`,
      ];
      if (s.texto) lines.push(`- Texto: ${s.texto}`);
      if (s.idea) lines.push(`- Mi idea: ${s.idea}`);
      window.open(waLink(lines.join("\n")), "_blank", "noopener");
    });
    updateBuilder();
  }

  /* =====================================================================
     Promos, negocios amigos y talleres
     ===================================================================== */

  /**
   * Arma el link de una promo: el que se cargó en la planilla o, si no hay, un WhatsApp sobre esa promo.
   */
  function promoHref(pr) {
    return safeUrl(pr.link) || waLink(`Hola ${SITE.name}! Quiero consultar por: ${pr.title}`);
  }

  /**
   * Muestra las promos propias en una franja deslizable y las de aliados en "Negocios amigos".
   */
  function renderPromos(promos) {
    const own = promos.filter((p) => p.type === "propia");
    const allies = promos.filter((p) => p.type === "aliado");

    $("#promos").hidden = own.length === 0;
    $("#promo-list").innerHTML = own
      .map((pr, i) => {
        const href = promoHref(pr);
        const external = /^https?:/i.test(href);
        return `
        <a class="flex min-w-[82%] flex-1 snap-start sm:min-w-[260px] items-center justify-between gap-4 rounded-2xl ${CLS.promoTones[i % CLS.promoTones.length]} p-4 text-ink no-underline" href="${escapeHTML(href)}" ${external ? 'target="_blank" rel="noopener"' : ""}>
          <span class="grid gap-0.5">
            <strong class="font-display text-lg text-green-deep">${escapeHTML(pr.title)}</strong>
            <span class="text-sm text-ink-soft">${escapeHTML(pr.text)}</span>
          </span>
          ${pr.button ? `<span class="shrink-0 rounded-full bg-green px-3.5 py-2 text-sm font-semibold text-white">${escapeHTML(pr.button)}</span>` : ""}
        </a>`;
      })
      .join("");

    $("#amigos").hidden = allies.length === 0;
    $("#ally-list").innerHTML = allies
      .map((pr) => {
        const href = safeUrl(pr.link);
        const img = imageUrl(pr.image);
        const logo = img
          ? `<img class="size-14 rounded-full object-cover" src="${escapeHTML(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
          : `<span class="grid size-14 place-items-center rounded-full bg-green-tint font-display text-xl font-bold text-green-deep" aria-hidden="true">${escapeHTML((pr.title || "?").charAt(0))}</span>`;
        const inner = `
          ${logo}
          <span class="grid gap-1">
            <strong class="text-ink">${escapeHTML(pr.title)}</strong>
            <span class="text-sm text-ink-soft">${escapeHTML(pr.text)}</span>
            ${href && pr.button ? `<span class="text-sm font-semibold text-green">${escapeHTML(pr.button)}</span>` : ""}
          </span>`;
        return href
          ? `<a class="flex items-start gap-3 rounded-2xl border border-line bg-card p-4 no-underline hover:border-green" href="${escapeHTML(href)}" target="_blank" rel="noopener">${inner}</a>`
          : `<div class="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">${inner}</div>`;
      })
      .join("");
  }

  /**
   * Muestra los talleres solo si hay alguno cargado, con un botón de inscripción por WhatsApp.
   */
  function renderWorkshops(workshops) {
    $("#talleres").hidden = workshops.length === 0;
    $("#workshop-grid").innerHTML = workshops
      .map((w) => `
      <article class="flex flex-col rounded-[20px] border border-line bg-card p-6 shadow-soft">
        <p class="mb-1.5 text-sm font-semibold text-green">${escapeHTML([w.date, w.time].filter(Boolean).join(", "))}</p>
        <h3 class="text-lg">${escapeHTML(w.title)}</h3>
        <p class="text-sm text-ink-soft">${escapeHTML(w.description)}</p>
        ${w.place ? `<p class="mt-auto text-sm text-ink-soft">${escapeHTML(w.place)}</p>` : ""}
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-3">
          <span class="${CLS.price}">${priceText(w)}${w.spots ? `<span class="${CLS.priceNote}">${escapeHTML(w.spots)} lugares</span>` : ""}</span>
          <a class="${CLS.btnSmall}" target="_blank" rel="noopener" href="${waLink(`Hola ${SITE.name}! Quiero inscribirme al taller "${w.title}" (${w.date}).`)}">Inscribirme</a>
        </div>
      </article>`)
      .join("");
  }

  /* =====================================================================
     Portada, video y formulario de consulta
     ===================================================================== */

  /**
   * Compone los tres mates ilustrados de la portada, uno por cada forma.
   */
  function renderHero() {
    const picks = [
      { body: "#F6E3C6", accent: "#E9836F", pattern: "flores", shape: "calabaza" },
      { body: "#CFE6F2", accent: "#F2B84B", pattern: "dibujos", shape: "ceramica" },
      { body: "#3E5C4A", accent: "#F4B6B0", pattern: "flores", shape: "madera" },
    ];
    const pos = [
      "translate-x-[12%] -translate-y-[4%] -rotate-[7deg] z-10 md:translate-x-[20%]",
      "-translate-y-[20%] scale-[1.12] z-20",
      "-translate-x-[12%] -translate-y-[2%] rotate-[8deg] z-10 md:-translate-x-[20%]",
    ];
    $("#hero-mates").innerHTML = picks.map((s, i) => `<div class="w-[33%] shrink-0 drop-shadow-lg md:w-[40%] ${pos[i]}">${drawMate(s)}</div>`).join("");
    $("#nosotros-mate").innerHTML = drawMate({ body: "#FBF7F0", accent: "#3E5C4A", pattern: "nombre", text: "Amora", shape: "calabaza" });
  }

  /**
   * Muestra el video solo si hay uno cargado y lo carga recién al tocarlo, así la página abre rápido.
   */
  function renderVideo() {
    if (!SITE.videoId) return;
    $("#video-block").hidden = false;
    $("#nosotros-art").hidden = true;
    $("#video-caption").textContent = SITE.videoTitle;
    const frame = $("#video-frame");
    frame.innerHTML = `
      <button type="button" class="absolute inset-0 grid cursor-pointer content-center place-items-center gap-3 bg-green font-semibold text-white focus-visible:outline-3 focus-visible:-outline-offset-6 focus-visible:outline-marigold" aria-label="Reproducir video: ${escapeHTML(SITE.videoTitle)}">
        <span class="grid size-18 place-items-center rounded-full bg-marigold" aria-hidden="true"><svg class="ml-1 size-7 text-ink" viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></span>
        <span>Ver video</span>
      </button>`;
    $("button", frame).addEventListener("click", () => {
      frame.innerHTML = `<iframe class="absolute inset-0 h-full w-full border-0" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(SITE.videoId)}?rel=0&autoplay=1" title="${escapeHTML(SITE.videoTitle)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    });
  }

  /**
   * Llena el selector de la consulta con los mates cargados para que el mensaje llegue con contexto.
   */
  function renderProductSelect() {
    $("#form-consulta select[name='producto']").innerHTML =
      `<option value="">Consulta general</option>` +
      PRODUCTS.map((p, i) => `<option value="${i}">${escapeHTML(p.name)}</option>`).join("") +
      `<option value="personalizado">Un mate personalizado</option>`;
  }

  /**
   * Valida la consulta y abre WhatsApp con el mensaje armado; si falta algo, lo dice claro.
   */
  function bindConsulta() {
    const form = $("#form-consulta");
    const error = $(".form-error", form);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form).entries());
      if (!d.mensaje.trim()) {
        error.textContent = "Escribí tu consulta antes de enviar.";
        error.hidden = false;
        form.querySelector("[name='mensaje']").focus();
        return;
      }
      error.hidden = true;
      const p = PRODUCTS[Number(d.producto)];
      const sobre = d.producto === "personalizado" ? " sobre un mate personalizado" : p && d.producto !== "" ? ` sobre el mate "${p.name}"` : "";
      const quien = d.nombre.trim() ? `Soy ${d.nombre.trim()}. ` : "";
      window.open(waLink(`Hola ${SITE.name}! ${quien}Tengo una consulta${sobre}: ${d.mensaje.trim()}`), "_blank", "noopener");
    });
  }

  /**
   * Conecta las tarjetas del catálogo con la ficha y el botón de cierre.
   */
  function bindCatalog() {
    $("#product-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-index]");
      if (btn) openProduct(Number(btn.dataset.index));
    });
    $("#product-dialog button[aria-label='Cerrar']").addEventListener("click", () => $("#product-dialog").close());
  }

  /* =====================================================================
     Inicio
     ===================================================================== */

  /**
   * Arranca la página: primero lo que no depende de la planilla, después el catálogo.
   */
  async function init() {
    applySiteData();
    renderHero();
    renderVideo();
    renderBuilderOptions();
    bindBuilder();
    bindCatalog();
    bindConsulta();

    const data = await loadData();
    PRODUCTS = data.products;
    const status = $("#catalog-status");
    status.textContent = PRODUCTS.length ? "" : "Pronto vas a ver los mates acá. Mientras tanto, consultanos por WhatsApp.";
    status.hidden = PRODUCTS.length > 0;
    renderFilters();
    renderProducts();
    renderProductSelect();
    renderPromos(data.promos);
    renderWorkshops(data.workshops);
  }

  init();
})();
