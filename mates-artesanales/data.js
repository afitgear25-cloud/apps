/*
  CONFIGURACIÓN DE AMORA MATE
  Lo único que hay que tocar acá: WhatsApp, Instagram y el ID de la planilla.
  Los mates, precios, fotos, promos y talleres se cargan desde la planilla de Google
  (ver LEEME.md). Si la planilla no está configurada, se muestran los ejemplos de abajo.
*/

const SITE = {
  name: "Amora Mate",
  place: "Monte Grande, Esteban Echeverría",
  // WhatsApp con código de país, sin +, espacios ni guiones. Ej: 5491123456789
  whatsapp: "5491100000000",
  instagram: "https://instagram.com/amoramate",
  instagramUser: "@amoramate",
  facebook: "",
  // ID de un video de YouTube (lo que va después de ?v=). Vacío = no se muestra.
  videoId: "",
  videoTitle: "Así pintamos un mate",
};

/*
  PLANILLA DE GOOGLE
  id: el código largo que aparece en el link de la planilla, entre /d/ y /edit.
  La planilla tiene que estar compartida como "Cualquier persona con el enlace: Lector".
  Pestañas: productos, promos, talleres (los nombres tienen que coincidir).
*/
const SHEET = {
  id: "",
  tabs: { productos: "productos", promos: "promos", talleres: "talleres" },
};

/*
  OPCIONES DE "ARMÁ TU MATE"
  Podés agregar, sacar o renombrar opciones. Los colores son solo para la vista previa.
*/
const BUILDER = {
  tipos: [
    { id: "calabaza", label: "Calabaza", shape: "calabaza" },
    { id: "madera", label: "Madera", shape: "madera" },
    { id: "ceramica", label: "Cerámica", shape: "ceramica" },
    { id: "vidrio", label: "Vidrio forrado", shape: "vidrio" },
  ],
  fondos: [
    { label: "Crema", color: "#F6E3C6" },
    { label: "Rosa", color: "#F4D9D3" },
    { label: "Celeste", color: "#CFE6F2" },
    { label: "Lila", color: "#DCD3EE" },
    { label: "Mostaza", color: "#F2C56B" },
    { label: "Verde yerba", color: "#3E5C4A" },
    { label: "Blanco", color: "#FBF7F0" },
    { label: "Negro", color: "#2E2A26" },
  ],
  disenos: [
    { id: "flores", label: "Flores" },
    { id: "dibujos", label: "Dibujos" },
    { id: "nombre", label: "Nombre o inicial" },
    { id: "libre", label: "Mi propia idea" },
  ],
  detalles: [
    { label: "Coral", color: "#E9836F" },
    { label: "Rosa", color: "#F4B6B0" },
    { label: "Mostaza", color: "#F2B84B" },
    { label: "Blanco", color: "#FFFFFF" },
    { label: "Verde", color: "#3E5C4A" },
    { label: "Celeste", color: "#7FB3D5" },
    { label: "Lila", color: "#A48CCB" },
  ],
};

/* ---------- EJEMPLOS (se usan solo si no hay planilla) ---------- */

const SAMPLE_PRODUCTS = [
  {
    name: "Jardín de primavera", category: "Flores", price: 18000, priceNote: "",
    short: "Margaritas, rosas y hojas verdes sobre fondo crema.",
    details: "Pintado a mano y sellado para que la pintura dure. Mate de calabaza, boca ancha.",
    images: [], available: true,
    style: { body: "#F6E3C6", accent: "#E9836F", pattern: "flores", shape: "calabaza" },
  },
  {
    name: "Garabatos del sol", category: "Dibujos", price: 15000, priceNote: "",
    short: "Un sol con líneas y puntos, en tonos suaves.",
    details: "Dibujo original en líneas finas. Se puede pedir en otro color de fondo.",
    images: [], available: true,
    style: { body: "#CFE6F2", accent: "#F2B84B", pattern: "dibujos", shape: "ceramica" },
  },
  {
    name: "Amapolas", category: "Flores", price: 18000, priceNote: "",
    short: "Flores rosas y blancas sobre verde yerba.",
    details: "Las flores rodean todo el mate para que se vean desde cualquier lado.",
    images: [], available: true,
    style: { body: "#3E5C4A", accent: "#F4B6B0", pattern: "flores", shape: "calabaza" },
  },
  {
    name: "Mate con tu nombre", category: "Personalizados", price: 22000, priceNote: "Desde",
    short: "Con nombre, inicial o el dibujo que quieras.",
    details: "Contanos la idea y te pasamos un boceto antes de pintarlo. Plazo: 7 a 15 días hábiles.",
    images: [], available: true,
    style: { body: "#FBF7F0", accent: "#3E5C4A", pattern: "nombre", text: "Lu", shape: "madera" },
  },
  {
    name: "Set mate + bombilla", category: "Flores", price: 26000, priceNote: "Set",
    short: "Mate pintado con bombilla de acero a tono.",
    details: "Incluye mate pintado, bombilla de acero inoxidable y cepillo. Caja de regalo sin costo.",
    images: [], available: false,
    style: { body: "#F4D9D3", accent: "#3E5C4A", pattern: "flores", shape: "vidrio" },
  },
];

const SAMPLE_PROMOS = [
  { type: "propia", title: "Envío gratis en Monte Grande", text: "Comprando dos mates o más, te lo llevamos sin costo.", button: "Consultar", link: "" },
  { type: "propia", title: "Mes de la madre", text: "Mates personalizados con nombre y flores. Pedilo con tiempo.", button: "Armar el mío", link: "#arma-tu-mate" },
  { type: "aliado", title: "Tu negocio acá", text: "Espacio para negocios amigos de la zona.", button: "Quiero aparecer", link: "", image: "" },
  { type: "aliado", title: "Yerbas de la zona", text: "Ejemplo de negocio aliado: yerbas y bombillas.", button: "Ver", link: "https://instagram.com", image: "" },
];

const SAMPLE_WORKSHOPS = [];
