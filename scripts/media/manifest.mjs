/**
 * Qué archivo de `_raw/` se usa y con qué nombre queda en el sitio.
 * Para cambiar una foto: deja la nueva en `_raw/`, cambia `src` aquí y corre `npm run media`.
 * `width` es el ancho del archivo maestro. Astro genera los demás tamaños en el build.
 */
export const photos = [
  // Cereal
  { name: 'cereal-macro', src: 'FOTOGRAFIAS/ZOOMCEREAL_2.JPG', width: 2000 },
  { name: 'cuchara-leche', src: 'FOTOGRAFIAS/ZOOM-CUCHARA_2.jpg', width: 1400 },
  { name: 'bowl-manos', src: 'FOTOGRAFIAS/BOWL-EN-FONDO-CAFÉ.jpg', width: 2200 },
  { name: 'bowl-banano', src: 'FOTOGRAFIAS/EMPAQUECONBOWLCEREAL_1.JPG', width: 1400 },

  // En casa / Contigo
  { name: 'contigo', src: 'FOTOGRAFIAS/SACANDOMINIDELBOLSO_2.JPG', width: 1600 },

  // Aleja
  { name: 'aleja-bolsas', src: 'FOTOGRAFIAS/ALEJA&THEQUINNCO.JPG', width: 2000 },
  { name: 'aleja-sorpresa', src: 'FOTOGRAFIAS/ALEJA&THEQUINNCO_10.JPG', width: 1600 },
  { name: 'aleja-bowl', src: 'FOTOGRAFIAS/ALEJACOMIENDOBOWL.JPG', width: 1600 },
  { name: 'aleja-mini', src: 'FOTOGRAFIAS/ALEJA&THEQUINNCO_13.JPG', width: 1600 },

  // Producto
  { name: 'familiar-manos', src: 'FOTOGRAFIAS/SOSTENIENDOGRANDES.JPG', width: 1800 },
  { name: 'familiar-sirviendo', src: 'FOTOGRAFIAS/FOTOPRODUCTOVERTICAL_7.JPG', width: 1600 },
  { name: 'familiar-frasco', src: 'PR_BOX_SCOOP/9O4A8214.jpg', width: 1600 },
  { name: 'minis-manos', src: 'FOTOGRAFIAS/SOSTENIENDOMINIS_1.JPG', width: 1800 },
  { name: 'combo-mesa', src: 'FOTOGRAFIAS/FOTOPRODUCTOVERTICAL_5.JPG', width: 1600 },
  { name: 'combo-cenital', src: 'FOTOGRAFIAS/EMPAQUECONBOWLCEREAL_3.JPG', width: 1600 },
  { name: 'scoop-bowl', src: 'PR_BOX_SCOOP/9O4A8218.jpg', width: 1600 },
  { name: 'scoop-solo', src: 'PR_BOX_SCOOP/9O4A8222.jpg', width: 1600 },
  { name: 'mini-scoop', src: 'PR_BOX_SCOOP/9O4A8227.jpg', width: 1600 },

  // Cierre y redes
  { name: 'cierre-horizontal', src: 'FOTOGRAFIAS/FOTOPRODUCTOHORIZONTAL.JPG', width: 2400 },
  { name: 'cierre-vertical', src: 'FOTOGRAFIAS/FOTOPRODUCTOVERTICAL.JPG', width: 1600 },

  // Comunidad
  { name: 'besties-mesa', src: 'EVENTO_BESTIES/9O4A4276.JPG', width: 1400 },
  { name: 'besties-charla', src: 'EVENTO_BESTIES/9O4A4294.JPG', width: 1400 },
  { name: 'besties-sirviendo', src: 'EVENTO_BESTIES/9O4A4343.JPG', width: 1400 },
  { name: 'besties-manos', src: 'EVENTO_BESTIES/9O4A4346.JPG', width: 1400 },
  { name: 'besties-vasitos', src: 'EVENTO_BESTIES/9O4A4383.JPG', width: 1400 },
  { name: 'besties-aleja', src: 'EVENTO_BESTIES/9O4A4398.JPG', width: 1400 },
];

/** Videos: 720p H.264. `cuts` son tramos en segundos. Los loops van sin audio. */
export const videos = [
  {
    name: 'mini-loop',
    src: 'VIDEOS COMBOS Y MINIS/QUINNCO MINI.mp4',
    cuts: [[0, 8]],
    audio: false,
    maxMB: 2.5,
    posterAt: 1,
  },
  {
    name: 'combo',
    src: 'VIDEOS COMBOS Y MINIS/COMBO MINI Y GRANDE.mp4',
    cuts: [[0, 29.1]],
    audio: true,
    maxMB: 8,
    posterAt: 1.2,
  },
  {
    name: 'scoop',
    src: 'VIDEOS PR BOX Y ROSARIOS/VIDEO 3.mp4',
    // Se corta antes de que aparezca el precio en pantalla.
    cuts: [[0, 22]],
    audio: true,
    maxMB: 8,
    posterAt: 1,
  },
  {
    name: 'besties-loop',
    src: 'VIDEOS BESTIES/RECAP BESTIES.mp4',
    // Solo los tramos sin primeros planos de asistentes ni el logo del evento: bolsas, el aviso,
    // el salón de lejos, vasitos y manos sirviendo.
    cuts: [
      [1.42, 4.38],
      [12.4, 13.88],
      [17.15, 18.28],
      [23.72, 25.64],
      [28.25, 29.22],
      [43.62, 44.58],
    ],
    audio: false,
    maxMB: 2.5,
    posterAt: 0.6,
  },
];
