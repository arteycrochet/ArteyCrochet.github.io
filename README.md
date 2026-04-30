# ArteyCrochet — Página inicial

Página básica para vender arte y crochet (amigurumis, cuadros, accesorios). Colores llamativos sin rosa ni morado.

Archivos creados:
- `index.html` — Página principal
- `css/styles.css` — Estilos responsivos
- `js/firebase.js` — Esqueleto para conectar a Firebase

Configurar Firebase:
1. Crea un proyecto en https://console.firebase.google.com/
2. Añade Firestore (colección `productos`) y Storage (si subes imágenes).
3. Rellena los campos en `js/firebase.js` dentro de `firebaseConfig`.
4. Abre `index.html` en un servidor local (o despliega en Firebase Hosting).

Probar localmente (desde la carpeta del proyecto):

```powershell
python -m http.server 8000
# o, si usas Node.js y http-server:
npx http-server -p 8000
```

Generar manifest recursivo de la carpeta `Catalogo`:

```powershell
# instalar dependencias (si no tienes Node):
# https://nodejs.org/
npm run generate-catalog-manifest
# o, si no usas npm, ejecutar directamente:
node scripts/generate-catalog-manifest.js
```

Esto crea `Catalogo/manifest.json` con la lista de archivos y subcarpetas. El admin usa ese manifest para listar imágenes y archivos del catálogo.
