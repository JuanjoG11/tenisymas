// Comprime imágenes locales pesadas sin cambiar nombres ni extensiones
// Mantiene calidad visual alta (80-85) pero reduce tamaño de archivo drásticamente
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const imagesDir = path.join(__dirname, '..', 'images');

// Solo comprimir estas - las que están causando lentitud
// El video .mov se salta (no es imagen)
const targets = [
    // Max Sport collage - los más pesados
    { file: 'max_future_violeta.webp', quality: 80 },
    { file: 'max_chuva_negro.webp',    quality: 80 },
    { file: 'max_chuva_plateado.webp', quality: 80 },
    { file: 'max_future_aqua.webp',    quality: 80 },
    { file: 'max_chancla_court.webp',  quality: 80 },
    // Petos
    { file: 'petos2_negro_verde.webp',       quality: 82 },
    { file: 'petos2_comparacion.webp',       quality: 82 },
    { file: 'collecionpeto1.2.webp',         quality: 82 },
    { file: 'petos2_blanco_azul_atras.webp', quality: 82 },
    { file: 'petos2_blanco_azul_frente.webp',quality: 82 },
    { file: 'petos2_portada.webp',           quality: 82 },
    { file: 'collecionpeto1.1.webp',         quality: 82 },
    // Camisetas
    { file: 'camisetas_foto3.webp',    quality: 82 },
    { file: 'camisetas_foto4.webp',    quality: 82 },
    { file: 'camisetas_foto1.webp',    quality: 82 },
    { file: 'camisetas_portada.webp',  quality: 82 },
    { file: 'camisetas_foto2.webp',    quality: 82 },
    // Saprix
    { file: 'saprix-2.jpeg', quality: 82 },
    { file: 'saprix-3.jpeg', quality: 82 },
    // Busos
    { file: 'buso11.jpeg', quality: 82 },
    { file: 'buso5.jpeg',  quality: 82 },
    { file: 'buso6.jpeg',  quality: 82 },
    { file: 'buso1.jpeg',  quality: 82 },
    { file: 'buso3.jpeg',  quality: 82 },
    // Envios
    { file: 'envio1.webp', quality: 82 },
    { file: 'envio2.webp', quality: 82 },
    { file: 'envio3.webp', quality: 82 },
    // Misc
    { file: 'banner-mundial.png.webp', quality: 82 },
    { file: 'guia-tallas-oficial.jpg', quality: 82 },
];

async function compress() {
    let totalBefore = 0;
    let totalAfter  = 0;

    for (const { file, quality } of targets) {
        const filePath = path.join(imagesDir, file);
        if (!fs.existsSync(filePath)) {
            console.log(`  SKIP (no existe): ${file}`);
            continue;
        }

        const before = fs.statSync(filePath).size;
        const tmpPath = filePath + '.tmp';
        const ext = path.extname(file).toLowerCase();

        try {
            const img = sharp(filePath);

            if (ext === '.webp') {
                await img.webp({ quality }).toFile(tmpPath);
            } else if (ext === '.jpg' || ext === '.jpeg') {
                await img.jpeg({ quality, mozjpeg: true }).toFile(tmpPath);
            } else if (ext === '.png') {
                await img.png({ quality }).toFile(tmpPath);
            } else {
                console.log(`  SKIP (formato no soportado): ${file}`);
                continue;
            }

            const after = fs.statSync(tmpPath).size;

            // Solo reemplazar si realmente bajó de tamaño
            if (after < before) {
                fs.renameSync(tmpPath, filePath);
                const savedKB = Math.round((before - after) / 1024);
                const beforeKB = Math.round(before / 1024);
                const afterKB  = Math.round(after / 1024);
                console.log(`  ✅ ${file}: ${beforeKB}KB → ${afterKB}KB (−${savedKB}KB)`);
                totalBefore += before;
                totalAfter  += after;
            } else {
                fs.unlinkSync(tmpPath);
                console.log(`  — ${file}: ya estaba optimizado`);
                totalBefore += before;
                totalAfter  += before;
            }
        } catch (err) {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
            console.error(`  ❌ Error en ${file}:`, err.message);
        }
    }

    const savedTotal = Math.round((totalBefore - totalAfter) / 1024);
    const beforeMB   = (totalBefore / 1024 / 1024).toFixed(1);
    const afterMB    = (totalAfter  / 1024 / 1024).toFixed(1);
    console.log(`\n📊 TOTAL: ${beforeMB}MB → ${afterMB}MB  (−${savedTotal}KB ahorrados)`);
}

compress().catch(console.error);
