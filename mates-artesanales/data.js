/*
  CONTENIDO EDITABLE
  Cambiá estos datos para tu emprendimiento. No hace falta tocar nada más
  para actualizar productos, talleres, anuncios, redes y WhatsApp.
*/

const SITE = {
  name: "Mates Pintados",
  // Número de WhatsApp con código de país, sin +, espacios ni guiones.
  // Ejemplo Argentina: 5491112345678
  whatsapp: "5490000000000",
  instagram: "https://instagram.com/tu_usuario",
  facebook: "https://facebook.com/tu_pagina",
  email: "hola@tudominio.com",
  // ID del video de YouTube (lo que va después de ?v=). Dejalo vacío si no hay video.
  videoId: "",
  videoTitle: "Proceso de pintado de un mate",
};

/*
  PRODUCTOS
  category: "flores" | "dibujos" | "personalizados"
  pattern:  "flores" | "dibujos" | "letra"  (solo define la ilustración de ejemplo)
  image:    ruta a una foto real, por ejemplo "img/mate-jardin.jpg". Si la dejás vacía,
            se muestra la ilustración.
*/
const PRODUCTS = [
  {
    id: "jardin",
    name: "Jardín de primavera",
    category: "flores",
    price: 18000,
    priceNote: "Precio por unidad",
    short: "Margaritas, rosas y hojas verdes sobre fondo crema.",
    details: "Pintado a mano con pinturas aptas para contacto con mate. Incluye sellado para cuidar la pintura. Tamaño estándar, boca ancha.",
    available: true,
    image: "",
    style: { body: "#F6E3C6", rim: "#E8CFA8", accent: "#E9836F", leaf: "#7FA98B", pattern: "flores" },
  },
  {
    id: "sol",
    name: "Garabatos del sol",
    category: "dibujos",
    price: 15000,
    priceNote: "Precio por unidad",
    short: "Un sol sonriente con líneas y puntos, en tonos suaves.",
    details: "Dibujo original en líneas finas. Ideal para regalar. Se puede hacer con otro color de fondo.",
    available: true,
    image: "",
    style: { body: "#CFE6F2", rim: "#B2D5E6", accent: "#F2B84B", leaf: "#F2B84B", pattern: "dibujos" },
  },
  {
    id: "amapolas",
    name: "Amapolas",
    category: "flores",
    price: 18000,
    priceNote: "Precio por unidad",
    short: "Amapolas rojas con centro oscuro sobre verde yerba.",
    details: "Diseño con contraste fuerte. Las flores van rodeando la superficie del mate para que se vean desde cualquier ángulo.",
    available: true,
    image: "",
    style: { body: "#3E5C4A", rim: "#2F4A3A", accent: "#F4B6B0", leaf: "#F2B84B", pattern: "flores" },
  },
  {
    id: "personalizado",
    name: "Mate personalizado",
    category: "personalizados",
    price: 22000,
    priceNote: "Desde, según diseño",
    short: "Con nombre, inicial o dibujo que me pidas.",
    details: "Mandame la idea, la foto de referencia o el nombre. Te paso un boceto antes de pintarlo. Plazo: entre 7 y 15 días hábiles.",
    available: true,
    image: "",
    style: { body: "#FBF7F0", rim: "#E7DED0", accent: "#3E5C4A", leaf: "#F4B6B0", pattern: "letra", initial: "M" },
  },
  {
    id: "set",
    name: "Set mate + bombilla",
    category: "flores",
    price: 26000,
    priceNote: "Precio del set",
    short: "Mate pintado con bombilla de acero a tono.",
    details: "Incluye mate pintado, bombilla de acero inoxidable y un cepillo de limpieza. Caja de regalo sin costo.",
    available: false,
    image: "",
    style: { body: "#F4D9D3", rim: "#E6C0B8", accent: "#3E5C4A", leaf: "#7FA98B", pattern: "flores" },
  },
];

/*
  TALLERES
  spots: cupos totales. El formulario muestra las fechas que cargues acá.
*/
const WORKSHOPS = [
  {
    id: "taller-1",
    title: "Pintá tu primer mate",
    date: "Sábado 12 de diciembre",
    time: "15:00 a 17:30 hs",
    place: "Taller en casa (se confirma por WhatsApp)",
    price: 35000,
    spots: 6,
    description: "Pintamos un mate desde cero con pinceles y pinturas. Incluye materiales, mate para llevarte y un café o mate con amigos.",
  },
  {
    id: "taller-2",
    title: "Flores en el mate",
    date: "Sábado 9 de enero",
    time: "10:00 a 13:00 hs",
    place: "Taller en casa (se confirma por WhatsApp)",
    price: 42000,
    spots: 4,
    description: "Aprendé a pintar flores simples con trazos seguros: margaritas, amapolas y hojas. Nivel para principiantes.",
  },
];

/*
  ANUNCIOS LATERALES
  Espacios publicitarios en los costados de la página (en pantallas grandes).
  Podés poner marcas aliadas, promos o tus propios banners.
*/
const ADS = [
  {
    title: "Tu marca acá",
    text: "Espacio para publicidad de un negocio amigo o de una colaboración.",
    cta: "Quiero anunciar",
    href: "mailto:hola@tudominio.com?subject=Publicidad",
    color: "#F2B84B",
  },
  {
    title: "Regalo listo",
    text: "Mates pintados en caja de regalo. Ideales para fechas especiales.",
    cta: "Ver regalos",
    href: "#productos",
    color: "#F4B6B0",
  },
];
