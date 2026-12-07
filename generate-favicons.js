import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

async function generate() {
  const svgPath = path.join(process.cwd(), 'public', 'favicon.svg');
  const outputDir = path.join(process.cwd(), 'public');

  if (!fs.existsSync(svgPath)) {
    console.error('Error: favicon.svg not found in public directory!');
    process.exit(1);
  }

  const sizes = [
    { name: 'favicon-16x16.png', size: 16 },
    { name: 'favicon-32x32.png', size: 32 },
    { name: 'favicon-48x48.png', size: 48 },
    { name: 'apple-touch-icon.png', size: 180 },
    { name: 'pwa-192x192.png', size: 192 },
    { name: 'pwa-512x512.png', size: 512 },
    { name: 'logo-512.png', size: 512 },
    { name: 'favicon.ico', size: 48 } // Chrome/Firefox fallbacks
  ];

  console.log('Generating PNG favicons and PWA icons from SVG...');

  for (const item of sizes) {
    const outputPath = path.join(outputDir, item.name);
    await sharp(svgPath)
      .resize(item.size, item.size)
      .png()
      .toFile(outputPath);
    console.log(`- Created ${item.name} (${item.size}x${item.size})`);
  }

  // Generate maskable 512x512 icon with 14% safe-zone padding on a full-bleed white background
  const innerSize = 368;
  const padding = Math.round((512 - innerSize) / 2);
  const innerPng = await sharp(svgPath)
    .resize(innerSize, innerSize)
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 }
    }
  })
    .composite([{ input: innerPng, top: padding, left: padding }])
    .png()
    .toFile(path.join(outputDir, 'pwa-maskable-512x512.png'));

  console.log('- Created pwa-maskable-512x512.png (512x512 with safe-zone padding)');
  console.log('All favicons and PWA icons generated successfully!');
}

generate().catch(err => {
  console.error('Error generating favicons:', err);
  process.exit(1);
});
